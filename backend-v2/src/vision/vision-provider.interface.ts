import {
  EcoCruzModule,
  ExtinguishingAgent,
  FireClass,
  FireLoadLevel,
  IncidentCategory,
  IncidentSeverity,
  OrganizationType,
} from '@prisma/client';

export interface RegulationContextItem {
  code: string;
  lawName: string;
  category: IncidentCategory;
  articleRef: string;
  summary: string;
}

export interface VisionAnalysisInput {
  buffer: Buffer;
  mimeType: string;
  originalName?: string;
  organizationName: string;
  organizationType: OrganizationType;
  zoneName: string;
  zoneType: string;
  userDescription?: string;
  preferredModule?: EcoCruzModule;
  demoScenario?: string;
  availableRegulations: RegulationContextItem[];
}

export interface VisionAnalysisOutput {
  provider: string;
  modelName: string;
  ecocruz_module: EcoCruzModule;
  title: string;
  detected_items: string[];
  category: IncidentCategory;
  severity: IncidentSeverity;
  confidence: number;
  is_valid_report: boolean;
  matched_regulation: string;
  recommended_action: string;
  estimated_risk_impact: string;
  fire_class: FireClass;
  recommended_extinguishing_agent: ExtinguishingAgent;
  prohibited_agents: string[];
  smoke_color_indicator: string | null;
  hazard_scenarios: string[];
  decision_tree_rationale: string;
  estimated_fire_load_level: FireLoadLevel;
  raw_response?: Record<string, any>;
  latency_ms: number;
}

export const VISION_PROVIDER_TOKEN = 'VISION_PROVIDER_TOKEN';

export interface VisionProvider {
  readonly name: string;
  analyze(input: VisionAnalysisInput): Promise<VisionAnalysisOutput>;
}
