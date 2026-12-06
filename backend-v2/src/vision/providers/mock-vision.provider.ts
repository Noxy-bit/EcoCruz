import { Injectable } from '@nestjs/common';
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

@Injectable()
export class MockVisionProvider implements VisionProvider {
  readonly name = 'mock';

  async analyze(input: VisionAnalysisInput): Promise<VisionAnalysisOutput> {
    const start = Date.now();
    const text = `${input.demoScenario ?? ''} ${input.originalName ?? ''} ${input.userDescription ?? ''} ${input.zoneName} ${input.zoneType}`.toLowerCase();

    // Anti-spam check
    if (text.includes('spam') || text.includes('invalid') || text.includes('falso')) {
      return {
        provider: this.name,
        modelName: 'ecocruz-mock-vision-v2',
        ecocruz_module: input.preferredModule ?? EcoCruzModule.eco_basura,
        title: 'Imagen sin hallazgo verificable (descartada)',
        detected_items: ['sin_incidencia_relevante'],
        category: IncidentCategory.other,
        severity: IncidentSeverity.low,
        confidence: 0.92,
        is_valid_report: false,
        matched_regulation: 'N/A - Filtro Anti-Spam EcoCruz',
        recommended_action: 'Solicitar nueva captura nítida del incidente.',
        estimated_risk_impact: 'Nulo (reporte inválido; no acredita incentivos).',
        fire_class: FireClass.none,
        recommended_extinguishing_agent: ExtinguishingAgent.containment_only,
        prohibited_agents: [],
        smoke_color_indicator: null,
        hazard_scenarios: [],
        decision_tree_rationale: 'Imagen rechazada por el filtro de calidad y anti-spam.',
        estimated_fire_load_level: FireLoadLevel.bajo,
        raw_response: { mode: 'mock', scenario: 'anti_spam' },
        latency_ms: Math.max(Date.now() - start, 15),
      };
    }

    // Scenario 1: Industrial/Commercial mixed Oil + Electrical Fire (China Cruz pattern)
    if (
      input.demoScenario === 'fire_industrial_oil' ||
      text.includes('fire_industrial_oil') ||
      text.includes('aceite') ||
      text.includes('china') ||
      text.includes('cocina') ||
      text.includes('tablero') ||
      text.includes('incendio')
    ) {
      const isElectricalOnly = text.includes('tablero') && !text.includes('aceite') && !text.includes('cocina');
      return {
        provider: this.name,
        modelName: 'ecocruz-mock-vision-v2',
        ecocruz_module: EcoCruzModule.eco_incendios,
        title: isElectricalOnly
          ? `Foco ígneo en tablero eléctrico energizado — ${input.zoneName}`
          : `Incendio mixto aceite vegetal / tablero eléctrico (Patrón Importadora) — ${input.zoneName}`,
        detected_items: isElectricalOnly
          ? ['arco_electrico_tablero', 'humo_gris_blanco', 'cables_alta_carga']
          : ['fuego_aceite_girasol_clase_k', 'tablero_electrico_proximo_clase_c', 'humo_negro_denso'],
        category: isElectricalOnly ? IncidentCategory.electrical_fire : IncidentCategory.industrial_fire,
        severity: IncidentSeverity.critical,
        confidence: 0.96,
        is_valid_report: true,
        matched_regulation: 'LEY-449-DS2995 - SIPPCI Art. 19 / NFPA 10 & 1710',
        recommended_action: isElectricalOnly
          ? 'Cortar seccionador principal, atacar con CO2 o PQS y verificar hidrantes de respaldo.'
          : 'Desenergizar tablero, aplicar agente químico húmedo (Clase K) / espuma AFFF sin chorro directo de agua y despachar Bomberos con pluma de viento verificada.',
        estimated_risk_impact:
          'Riesgo crítico de propagación rápida, explosión por contacto agua-aceite (boilover) y pérdida estructural severa.',
        fire_class: isElectricalOnly ? FireClass.C : FireClass.K,
        recommended_extinguishing_agent: isElectricalOnly
          ? ExtinguishingAgent.co2
          : ExtinguishingAgent.wet_chemical_k,
        prohibited_agents: ['water_jet'],
        smoke_color_indicator: isElectricalOnly
          ? 'Gris/blanco con olor acre (aislamiento eléctrico)'
          : 'Negro denso (aceites vegetales, plásticos y empaques mixtos)',
        hazard_scenarios: ['incendio', 'explosion', 'nube_toxica'],
        decision_tree_rationale:
          'Caso: Fuego en presencia de aceites/grasas y equipo eléctrico -> Árbol de decisión: Descartar agua a chorro (riesgo de electrocución y proyección violenta de aceite caliente) -> Matriz de selección: Agente Químico Húmedo (Clase K) + corte eléctrico / CO2 en tablero -> Decisión normativa: Cumplir SIPPCI DS 2995 Art. 19 y activar Nivel 3 con Bomberos y SAGUAPAC.',
        estimated_fire_load_level: FireLoadLevel.alto,
        raw_response: { mode: 'mock', scenario: 'fire_industrial_oil' },
        latency_ms: Math.max(Date.now() - start, 20),
      };
    }

    // Scenario 3: Sewerage & Hydrant Failure (Saguapac / Cooperatives)
    if (
      input.demoScenario === 'sewer_hydrant_fail' ||
      input.preferredModule === EcoCruzModule.eco_alcantarillado ||
      text.includes('sewer_hydrant_fail') ||
      text.includes('alcantarill') ||
      text.includes('desague') ||
      text.includes('drenaje') ||
      text.includes('hidrante') ||
      text.includes('fuga')
    ) {
      const isHydrant = text.includes('hidrante');
      return {
        provider: this.name,
        modelName: 'ecocruz-mock-vision-v2',
        ecocruz_module: EcoCruzModule.eco_alcantarillado,
        title: isHydrant
          ? `Falla / obstrucción de hidrante en ${input.zoneName}`
          : `Obstrucción crítica en alcantarillado y drenaje pluvial — ${input.zoneName}`,
        detected_items: isHydrant
          ? ['hidrante_obstruido_o_sin_tapa', 'vehiculo_bloqueando_acceso']
          : ['boca_de_tormenta_colmatada', 'agua_estancada_desborde'],
        category: isHydrant ? IncidentCategory.hydrant_failure : IncidentCategory.drain_obstruction,
        severity: IncidentSeverity.high,
        confidence: 0.93,
        is_valid_report: true,
        matched_regulation: isHydrant
          ? 'LEY-449-DS2995 - DS 2995 Art. 23 (Prohibición de obstrucción de hidrantes)'
          : 'GAMSC-ORD-045 - Ordenanza Municipal de Drenaje y Aseo Urbano SCZ',
        recommended_action:
          'Despachar cuadrilla de la cooperativa hídrica asignada (SAGUAPAC/Cooplan/Coopappi/Cospail) para destape/rehabilitación inmediata.',
        estimated_risk_impact:
          'Riesgo alto de anegamiento en época de lluvias o indisponibilidad hídrica ante incendio.',
        fire_class: FireClass.none,
        recommended_extinguishing_agent: ExtinguishingAgent.containment_only,
        prohibited_agents: [],
        smoke_color_indicator: null,
        hazard_scenarios: ['derrame'],
        decision_tree_rationale:
          'Caso: Incidencia en red hídrica/drenaje -> Árbol de decisión: Determinar cooperativa por jurisdicción geográfica -> Matriz: Ticket automático a cooperativa hídrica + alerta GAMSCS/DEM.',
        estimated_fire_load_level: FireLoadLevel.bajo,
        raw_response: { mode: 'mock', scenario: 'sewer_hydrant_fail' },
        latency_ms: Math.max(Date.now() - start, 20),
      };
    }

    // Scenario 2: Waste Critical (EMACRUZ / GAMSC)
    if (
      input.demoScenario === 'waste_critical' ||
      input.preferredModule === EcoCruzModule.eco_basura ||
      text.includes('waste_critical') ||
      text.includes('basura') ||
      text.includes('residuo') ||
      text.includes('canal') ||
      text.includes('mercado') ||
      input.organizationType === 'municipality'
    ) {
      return {
        provider: this.name,
        modelName: 'ecocruz-mock-vision-v2',
        ecocruz_module: EcoCruzModule.eco_basura,
        title: `Acumulación crítica de residuos sólidos — ${input.zoneName}`,
        detected_items: ['bolsas_plasticas_acumuladas', 'carton_y_pet_mezclados', 'riesgo_lixiviados'],
        category: IncidentCategory.critical_accumulation,
        severity: IncidentSeverity.high,
        confidence: 0.94,
        is_valid_report: true,
        matched_regulation: 'LEY-755-ART38 - Ley N° 755 Gestión Integral de Residuos / EMACRUZ',
        recommended_action:
          'Despachar unidad de recolección EMACRUZ y segregar material valorizable reciclable.',
        estimated_risk_impact:
          'Riesgo de foco infeccioso, taponamiento de canales de drenaje e incendio de basural.',
        fire_class: FireClass.A,
        recommended_extinguishing_agent: ExtinguishingAgent.water_fog,
        prohibited_agents: [],
        smoke_color_indicator: null,
        hazard_scenarios: ['incendio', 'derrame'],
        decision_tree_rationale:
          'Caso: Microbasural crítico con plásticos y cartón -> Riesgo secundario de combustión Clase A -> Enrutar a EMACRUZ + GAMSCS y acreditar incentivos anti-spam.',
        estimated_fire_load_level: FireLoadLevel.medio,
        raw_response: { mode: 'mock', scenario: 'waste_critical' },
        latency_ms: Math.max(Date.now() - start, 20),
      };
    }

    // Chemical spill / solvent
    if (text.includes('derrame') || text.includes('solvente') || text.includes('quim')) {
      return {
        provider: this.name,
        modelName: 'ecocruz-mock-vision-v2',
        ecocruz_module: EcoCruzModule.eco_incendios,
        title: `Derrame de líquido inflamable/químico en ${input.zoneName}`,
        detected_items: ['liquido_inflamable_en_suelo', 'tambor_sin_cubeto'],
        category: IncidentCategory.chemical_spill,
        severity: IncidentSeverity.critical,
        confidence: 0.95,
        is_valid_report: true,
        matched_regulation: 'LEY-1333-RASIM - Ley N° 1333 y Reglamento RASIM / NFPA 30',
        recommended_action:
          'Aislar fuentes de ignición, contener con diques absorbentes y preparar espuma AFFF.',
        estimated_risk_impact: 'Riesgo crítico de incendio Clase B, explosión de vapores y contaminación.',
        fire_class: FireClass.B,
        recommended_extinguishing_agent: ExtinguishingAgent.afff_foam,
        prohibited_agents: ['water_jet'],
        smoke_color_indicator: 'Amarillento/tóxico (vapores químicos)',
        hazard_scenarios: ['derrame', 'incendio', 'explosion', 'nube_toxica'],
        decision_tree_rationale:
          'Caso: Derrame inflamable Clase B -> Prohibido agua a chorro (dispersa combustible flotante) -> Aplicar contención + espuma AFFF formadora de película acuosa.',
        estimated_fire_load_level: FireLoadLevel.alto,
        raw_response: { mode: 'mock', scenario: 'chemical_spill' },
        latency_ms: Math.max(Date.now() - start, 20),
      };
    }

    // Default PPE / Industrial safety
    return {
      provider: this.name,
      modelName: 'ecocruz-mock-vision-v2',
      ecocruz_module: input.preferredModule ?? EcoCruzModule.eco_incendios,
      title: `Incumplimiento de EPP / Riesgo Operativo en ${input.zoneName}`,
      detected_items: ['ausencia_casco_y_gafas_epp', 'zona_operativa_sin_demarcacion'],
      category: IncidentCategory.missing_ppe,
      severity: IncidentSeverity.high,
      confidence: 0.91,
      is_valid_report: true,
      matched_regulation: 'DL-16998-ART75 - Decreto Ley N° 16998 / ISO 45001',
      recommended_action: 'Dotar EPP certificado al personal y registrar acción correctiva HSE.',
      estimated_risk_impact: 'Alto riesgo de accidente laboral e incumplimiento ante Ministerio de Trabajo.',
      fire_class: FireClass.none,
      recommended_extinguishing_agent: ExtinguishingAgent.containment_only,
      prohibited_agents: [],
      smoke_color_indicator: null,
      hazard_scenarios: ['colapso_estructural'],
      decision_tree_rationale:
        'Caso: Exposición de operario sin EPP en zona industrial -> Notificación inmediata a Supervisor HSE y DEM.',
      estimated_fire_load_level: FireLoadLevel.bajo,
      raw_response: { mode: 'mock', scenario: 'missing_ppe' },
      latency_ms: Math.max(Date.now() - start, 15),
    };
  }
}
