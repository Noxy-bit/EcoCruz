import { GoogleGenAI, Type } from '@google/genai';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EcoCruzModule,
  ExtinguishingAgent,
  FireClass,
  FireLoadLevel,
  IncidentCategory,
  IncidentSeverity,
} from '@prisma/client';
import {
  VisionAnalysisInput,
  VisionAnalysisOutput,
  VisionProvider,
} from '../vision-provider.interface';

const VALID_MODULES = new Set<string>(Object.values(EcoCruzModule));
const VALID_CATEGORIES = new Set<string>(Object.values(IncidentCategory));
const VALID_SEVERITIES = new Set<string>(Object.values(IncidentSeverity));
const VALID_FIRE_CLASSES = new Set<string>(Object.values(FireClass));
const VALID_AGENTS = new Set<string>(Object.values(ExtinguishingAgent));
const VALID_FIRE_LOADS = new Set<string>(Object.values(FireLoadLevel));

@Injectable()
export class GeminiVisionProvider implements VisionProvider {
  readonly name = 'gemini';
  private readonly modelName: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('GEMINI_API_KEY');
    this.modelName = this.configService.get<string>('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
    const timeout = Number(this.configService.get<string>('GEMINI_TIMEOUT_MS'));
    this.timeoutMs = Number.isSafeInteger(timeout) && timeout >= 1000 && timeout <= 60_000
      ? timeout
      : 15_000;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && !this.apiKey.includes('YOUR_'));
  }

  async analyze(input: VisionAnalysisInput): Promise<VisionAnalysisOutput> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('GEMINI_API_KEY is not configured');
    }

    const start = Date.now();
    const ai = new GoogleGenAI({
      apiKey: this.apiKey,
      httpOptions: { timeout: this.timeoutMs, retryOptions: { attempts: 1 } },
    });

    const regulationsList = input.availableRegulations
      .map((r) => `- ${r.code} (${r.lawName}, ${r.articleRef}, category=${r.category}): ${r.summary}`)
      .join('\n');

    const prompt = [
      'You are the EcoCruz Principal Process Safety, Fire Engineering (SIPPCI, NFPA 10/72/950/1225/1710/1720, ISO 22320/22322/45001) & Environmental Compliance Vision Agent for Santa Cruz de la Sierra, Bolivia.',
      `Institution: ${input.organizationName} (type: ${input.organizationType})`,
      `Monitored Zone: ${input.zoneName} (zone_type: ${input.zoneType})`,
      input.preferredModule ? `Target vertical hint: ${input.preferredModule}` : '',
      input.userDescription ? `Reporter context: ${input.userDescription}` : '',
      '',
      'Bolivian Legal Frameworks & International Standards:',
      regulationsList || '- LEY-449-DS2995 (SIPPCI), LEY-602, NB-58000, LEY-755, LEY-1333-RASIM, DL-16998, GAMSC-ORD-045',
      '',
      'Classify the image into one of the 3 EcoCruz verticals (`ecocruz_module`):',
      '1. `eco_incendios`: structural/industrial/electrical/interface fires, smoke, fuel/cooking oil hazards, missing PPE, blocked evacuation routes, chemical spills.',
      '2. `eco_basura`: solid waste accumulation, recycling/segregation issues, hazardous waste dumping, urban sanitation.',
      '3. `eco_alcantarillado`: storm drain obstructions, sewer overflows, water leaks, damaged/obstructed fire hydrants.',
      '',
      'Return STRICT JSON matching the schema:',
      '- category: structural_fire | electrical_fire | industrial_fire | interface_fire | hazardous_waste | critical_accumulation | chemical_spill | route_obstruction | missing_ppe | operational_failure | recycling_segregation | urban_sanitation | sewer_overflow | water_leak | drain_obstruction | hydrant_failure | other',
      '- severity: low | medium | high | critical',
      '- fire_class: A | B | C | D | K | mixed | none (mandatory NFPA 10 / SIPPCI Ley 449 classification whenever fire, smoke, electrical panel, fuel, oil, chemical spill, or warehouse fire load is present: A=solids/wood/paper/trash/grass, B=flammable liquids/gases, C=energized electrical equipment, D=combustible metals, K=cooking oils/greases; otherwise "none").',
      '- recommended_extinguishing_agent: water_fog | afff_foam | co2 | dry_chemical_pqs | wet_chemical_k | class_d_powder | containment_only',
      '- prohibited_agents: JSON array (e.g., ["water_jet"] for Class C electrical, Class B flammable liquids, or Class K cooking/vegetable oils to prevent boilover/electrocution/spread).',
      '- smoke_color_indicator: e.g., "Blanco/gris (celulosa Clase A)", "Negro denso (hidrocarburos/plásticos Clase B)", "Amarillento/tóxico (químicos)", or null if no smoke.',
      '- hazard_scenarios: subset of ["incendio", "explosion", "nube_toxica", "derrame", "colapso_estructural"].',
      '- decision_tree_rationale: step-by-step technical rationale (Caso -> Árbol de decisión -> Matriz de selección -> Decisión técnica normativa SIPPCI/NFPA).',
      '- estimated_fire_load_level: bajo | medio | alto (SIPPCI Art. 19 DS 2995).',
      '- is_valid_report: false ONLY if image is black/blank, blurry beyond recognition, meme, or irrelevant spam; true otherwise.',
      '- Write textual explanations in clear technical Spanish.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model: this.modelName,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.buffer.toString('base64'),
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.1,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ecocruz_module: { type: Type.STRING },
            title: { type: Type.STRING },
            detected_items: { type: Type.ARRAY, items: { type: Type.STRING } },
            category: { type: Type.STRING },
            severity: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            is_valid_report: { type: Type.BOOLEAN },
            matched_regulation: { type: Type.STRING },
            recommended_action: { type: Type.STRING },
            estimated_risk_impact: { type: Type.STRING },
            fire_class: { type: Type.STRING },
            recommended_extinguishing_agent: { type: Type.STRING },
            prohibited_agents: { type: Type.ARRAY, items: { type: Type.STRING } },
            smoke_color_indicator: { type: Type.STRING },
            hazard_scenarios: { type: Type.ARRAY, items: { type: Type.STRING } },
            decision_tree_rationale: { type: Type.STRING },
            estimated_fire_load_level: { type: Type.STRING },
          },
          required: [
            'ecocruz_module',
            'title',
            'detected_items',
            'category',
            'severity',
            'confidence',
            'is_valid_report',
            'matched_regulation',
            'recommended_action',
            'estimated_risk_impact',
            'fire_class',
            'recommended_extinguishing_agent',
            'prohibited_agents',
            'hazard_scenarios',
            'decision_tree_rationale',
            'estimated_fire_load_level',
          ],
        },
      },
    }).catch(() => {
      throw new ServiceUnavailableException('No se pudo completar el análisis de Gemini');
    });

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(response.text?.trim() ?? '');
      if (!parsed || typeof parsed.title !== 'string' || !parsed.title.trim() ||
          typeof parsed.is_valid_report !== 'boolean' ||
          typeof parsed.confidence !== 'number' || !Number.isFinite(parsed.confidence)) {
        throw new Error('Incomplete analysis');
      }
    } catch {
      throw new ServiceUnavailableException('Gemini no devolvió un análisis válido');
    }

    const ecocruzModule = VALID_MODULES.has(parsed.ecocruz_module)
      ? (parsed.ecocruz_module as EcoCruzModule)
      : (input.preferredModule ?? EcoCruzModule.eco_incendios);

    const category = VALID_CATEGORIES.has(parsed.category)
      ? (parsed.category as IncidentCategory)
      : IncidentCategory.other;

    const severity = VALID_SEVERITIES.has(parsed.severity)
      ? (parsed.severity as IncidentSeverity)
      : IncidentSeverity.medium;

    const fireClass = VALID_FIRE_CLASSES.has(parsed.fire_class)
      ? (parsed.fire_class as FireClass)
      : FireClass.none;

    const agent = VALID_AGENTS.has(parsed.recommended_extinguishing_agent)
      ? (parsed.recommended_extinguishing_agent as ExtinguishingAgent)
      : ExtinguishingAgent.containment_only;

    const fireLoad = VALID_FIRE_LOADS.has(parsed.estimated_fire_load_level)
      ? (parsed.estimated_fire_load_level as FireLoadLevel)
      : FireLoadLevel.medio;

    return {
      provider: this.name,
      modelName: this.modelName,
      ecocruz_module: ecocruzModule,
      title: String(parsed.title || `Hallazgo en ${input.zoneName}`),
      detected_items: Array.isArray(parsed.detected_items)
        ? parsed.detected_items.map(String)
        : [],
      category,
      severity,
      confidence: Math.min(Math.max(Number(parsed.confidence ?? 0.88), 0), 1),
      is_valid_report: Boolean(parsed.is_valid_report),
      matched_regulation: String(parsed.matched_regulation || 'LEY-449-DS2995'),
      recommended_action: String(
        parsed.recommended_action || 'Inspeccionar zona y activar protocolo SIPPCI / HSE.',
      ),
      estimated_risk_impact: String(
        parsed.estimated_risk_impact || 'Riesgo operativo y normativo moderado.',
      ),
      fire_class: fireClass,
      recommended_extinguishing_agent: agent,
      prohibited_agents: Array.isArray(parsed.prohibited_agents)
        ? parsed.prohibited_agents.map(String)
        : [],
      smoke_color_indicator: parsed.smoke_color_indicator ? String(parsed.smoke_color_indicator) : null,
      hazard_scenarios: Array.isArray(parsed.hazard_scenarios)
        ? parsed.hazard_scenarios.map(String)
        : [],
      decision_tree_rationale: String(
        parsed.decision_tree_rationale ||
          'Caso evaluado por agente multimodal EcoCruz bajo matriz SIPPCI / NFPA.',
      ),
      estimated_fire_load_level: fireLoad,
      raw_response: parsed,
      latency_ms: Date.now() - start,
    };
  }
}
