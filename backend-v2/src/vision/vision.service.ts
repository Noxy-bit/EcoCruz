import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EcoCruzModule, FireClass } from '@prisma/client';
import { AlertsService } from '../alerts/alerts.service';
import { AuthUserContext } from '../auth/auth.decorators';
import { FireIntelligenceService } from '../fire-intelligence/fire-intelligence.service';
import { HydrantsService } from '../hydrants/hydrants.service';
import { IncentivesService } from '../incentives/incentives.service';
import { LegalService } from '../legal/legal.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { RoutingService } from '../routing/routing.service';
import { SupabaseService } from '../supabase/supabase.service';
import { WindService } from '../wind/wind.service';
import { analysisProvenance } from './analysis-provenance';
import { recyclingMetrics } from './recycling-metrics';
import { GeminiVisionProvider } from './providers/gemini-vision.provider';
import { MockVisionProvider } from './providers/mock-vision.provider';
import {
  defaultAgentForFireClass,
  prohibitedAgentsForFireClass,
  resolveFireClass,
  toPrismaFireClass,
} from './fire-class.util';
import { AnalyzeVisionDto } from './vision.dto';
import { VisionAnalysisInput, VisionAnalysisOutput } from './vision-provider.interface';

@Injectable()
export class VisionService {
  private readonly logger = new Logger(VisionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly organizationsService: OrganizationsService,
    private readonly legalService: LegalService,
    private readonly supabaseService: SupabaseService,
    private readonly alertsService: AlertsService,
    private readonly incentivesService: IncentivesService,
    private readonly windService: WindService,
    private readonly hydrantsService: HydrantsService,
    private readonly routingService: RoutingService,
    private readonly fireIntelligenceService: FireIntelligenceService,
    private readonly geminiProvider: GeminiVisionProvider,
    private readonly mockProvider: MockVisionProvider,
  ) {}

  async analyzeAndPersist(
    dto: AnalyzeVisionDto,
    file?: Express.Multer.File,
    user?: AuthUserContext,
  ) {
    const organizationRef = dto.organization_id || dto.organizationId;
    const zoneRef = dto.zone_id || dto.zoneId;
    if (!organizationRef || !zoneRef) {
      throw new BadRequestException('organization_id and zone_id are required');
    }

    const { buffer, mimeType, originalName } = this.extractImagePayload(dto, file);
    const organization = await this.organizationsService.resolveOrganization(organizationRef);
    const zone = await this.organizationsService.resolveZone(organization.id, zoneRef);
    const availableRegulations = await this.legalService.findAll(organization.id);

    const lat = dto.latitude ?? zone.latitude ?? organization.latitude ?? -17.7833;
    const lon = dto.longitude ?? zone.longitude ?? organization.longitude ?? -63.1821;

    // Upload evidence + gather live wind & nearby hydrants in parallel for low demo latency
    const [evidence, windTelemetry, nearbyHydrants] = await Promise.all([
      this.supabaseService.uploadEvidence(organization.id, buffer, mimeType, originalName),
      this.windService.getTelemetry(lat, lon),
      this.hydrantsService.getTacticalHydrantSupport(lat, lon),
    ]);

    const visionInput: VisionAnalysisInput = {
      buffer,
      mimeType,
      originalName,
      organizationName: organization.name,
      organizationType: organization.type,
      zoneName: zone.name,
      zoneType: zone.zoneType,
      userDescription: dto.description,
      preferredModule: dto.module,
      demoScenario: dto.demo_scenario,
      availableRegulations: availableRegulations.map((r) => ({
        code: r.code,
        lawName: r.lawName,
        category: r.category,
        articleRef: r.articleRef,
        summary: r.summary,
      })),
    };

    const analysis = await this.runVisionWithFallback(visionInput);
    const resolvedFire = resolveFireClass({
      module: analysis.ecocruz_module,
      explicitFireClass: dto.fireClass ?? dto.fire_class,
      aiFireClass: analysis.fire_class,
      textParts: [
        analysis.title,
        dto.description,
        analysis.recommended_action,
        ...(analysis.detected_items ?? []),
      ],
    });
    const finalFireClass = resolvedFire.fireClass
      ? toPrismaFireClass(resolvedFire.fireClass)
      : analysis.fire_class;
    const finalRecommendedAgent =
      resolvedFire.fireClass &&
      (dto.fireClass || dto.fire_class || finalFireClass !== analysis.fire_class)
        ? defaultAgentForFireClass(resolvedFire.fireClass)
        : analysis.recommended_extinguishing_agent;
    const finalProhibitedAgents = resolvedFire.fireClass
      ? Array.from(
          new Set([
            ...(analysis.prohibited_agents ?? []),
            ...prohibitedAgentsForFireClass(resolvedFire.fireClass),
          ]),
        )
      : analysis.prohibited_agents;

    const matchedLaw = await this.legalService.matchRegulation(
      analysis.category,
      organization.id,
      organization.type,
    );

    const matchedRegulationText = matchedLaw
      ? `${matchedLaw.code} - ${matchedLaw.lawName} (${matchedLaw.articleRef})`
      : analysis.matched_regulation;

    const matchedLessons = await this.fireIntelligenceService.matchLessons(
      finalFireClass,
      analysis.category,
      `${analysis.title} ${dto.description ?? ''} ${zone.name}`,
    );

    const { aiAnalyses: [aiRecord], ...incident } = await this.prisma.incident.create({
      data: {
        organizationId: organization.id,
        zoneId: zone.id,
        reporterId: user?.userId ?? null,
        legalFrameworkId: matchedLaw?.id ?? null,
        module: analysis.ecocruz_module,
        title: analysis.title,
        description: dto.description || analysis.recommended_action,
        category: analysis.category,
        severity: analysis.severity,
        status: 'detected',
        evidenceUrl: evidence.publicUrl,
        evidencePath: evidence.path,
        latitude: lat,
        longitude: lon,
        windTelemetry: windTelemetry as any,
        source: dto.source || (file ? 'upload' : 'webcam'),
        reportedByLabel: dto.reported_by_label || user?.email || 'EcoCruz Live Vision',
        isValidReport: analysis.is_valid_report,
        aiAnalyses: {
          create: {
            organizationId: organization.id,
            module: analysis.ecocruz_module,
            provider: analysis.provider,
            modelName: analysis.modelName,
            detectedItems: analysis.detected_items,
            category: analysis.category,
            severity: analysis.severity,
            confidence: analysis.confidence,
            isValidReport: analysis.is_valid_report,
            matchedRegulation: matchedRegulationText,
            recommendedAction: analysis.recommended_action,
            estimatedRiskImpact: analysis.estimated_risk_impact,
            fireClass: finalFireClass,
            recommendedExtinguishingAgent: finalRecommendedAgent,
            prohibitedAgents: finalProhibitedAgents,
            smokeColorIndicator: analysis.smoke_color_indicator,
            hazardScenarios: analysis.hazard_scenarios,
            decisionTreeRationale: analysis.decision_tree_rationale,
            estimatedFireLoadLevel: analysis.estimated_fire_load_level,
            rawResponse: analysis.raw_response ?? undefined,
            latencyMs: analysis.latency_ms,
          },
        },
      },
      include: { aiAnalyses: true },
    });

    let fireAssessment: any = null;
    if (
      analysis.ecocruz_module === EcoCruzModule.eco_incendios ||
      finalFireClass !== FireClass.none
    ) {
      fireAssessment = await this.prisma.fireAssessment.create({
        data: {
          incidentId: incident.id,
          organizationId: organization.id,
          fireClass: finalFireClass,
          recommendedExtinguishingAgent: finalRecommendedAgent,
          prohibitedAgents: finalProhibitedAgents,
          smokeColorIndicator: analysis.smoke_color_indicator,
          hazardScenarios: analysis.hazard_scenarios,
          decisionTreeRationale: analysis.decision_tree_rationale,
          estimatedFireLoadLevel: analysis.estimated_fire_load_level,
          matchedLessonCodes: matchedLessons.map((l) => l.code),
        },
      });
    }

    const provenance = analysisProvenance(analysis.provider);
    const simulateAutomation = this.configService.get<string>('NODE_ENV') !== 'production'
      && this.configService.get<string>('VISION_DEMO_MODE') === 'true'
      && analysis.is_valid_report;
    const nearestWaterUtility = nearbyHydrants.top_operational_hydrants[0]?.waterUtility;
    const [institutionalRouting, alertsDispatched, incentiveCredited] = simulateAutomation ? await Promise.all([
      this.routingService.routeIncident(incident, {
        nearestWaterUtility,
        zoneName: zone.name,
        simulated: true,
      }),
      this.alertsService.triggerIfNeeded(
        incident,
        organization,
        matchedRegulationText,
        analysis.recommended_action,
        'simulation',
      ),
      this.incentivesService.creditForValidIncident(incident, organization, user?.userId),
    ]) : [
      { module: incident.module, escalation_level: null, escalation_label: 'Pendiente de verificación', dispatches: [] },
      [],
      null,
    ] as const;

    return {
      incident,
      ai_analysis: {
        id: aiRecord.id,
        ecocruz_module: analysis.ecocruz_module,
        provider: aiRecord.provider,
        provenance,
        recycling_metrics: recyclingMetrics(incident.module, aiRecord),
        model_name: aiRecord.modelName,
        detected_items: analysis.detected_items,
        category: analysis.category,
        severity: analysis.severity,
        confidence: analysis.confidence,
        is_valid_report: analysis.is_valid_report,
        matched_regulation: matchedRegulationText,
        recommended_action: analysis.recommended_action,
        estimated_risk_impact: analysis.estimated_risk_impact,
        fire_class: finalFireClass,
        fireClass: resolvedFire.fireClass,
        fireClassMeta: resolvedFire.fireClassMeta,
        recommended_extinguishing_agent: finalRecommendedAgent,
        prohibited_agents: finalProhibitedAgents,
        smoke_color_indicator: analysis.smoke_color_indicator,
        hazard_scenarios: analysis.hazard_scenarios,
        decision_tree_rationale: analysis.decision_tree_rationale,
        estimated_fire_load_level: analysis.estimated_fire_load_level,
        latency_ms: analysis.latency_ms,
      },
      fire_assessment: fireAssessment,
      wind_telemetry: windTelemetry,
      nearby_hydrants: nearbyHydrants,
      institutional_routing: institutionalRouting,
      fire_case_lessons: matchedLessons.map((l) => ({
        code: l.code,
        title: l.title,
        location_ref: l.locationRef,
        fire_class: l.fireClass,
        tactical_warning: l.tacticalWarning,
        deficiencies: l.deficiencies,
      })),
      evidence: {
        url: evidence.publicUrl,
        path: evidence.path,
        stored_in_supabase: evidence.storedInSupabase,
      },
      automation: {
        mode: simulateAutomation ? 'simulation' : 'pending_verification',
        alert_triggered: alertsDispatched.length > 0,
        alerts_count: alertsDispatched.length,
        alerts: alertsDispatched.map((a) => ({
          id: a.id,
          channel: a.channel,
          status: a.deliveryStatus,
        })),
        dispatches_count: institutionalRouting.dispatches.length,
        incentive_credited: Boolean(incentiveCredited),
        points_awarded: incentiveCredited?.points ?? 0,
      },
    };
  }

  private async runVisionWithFallback(input: VisionAnalysisInput): Promise<VisionAnalysisOutput> {
    const mode = (this.configService.get<string>('VISION_PROVIDER') || 'gemini').toLowerCase();
    const fallbackOnError = this.configService.get<string>('VISION_FALLBACK_ON_ERROR') !== 'false';

    if (mode === 'mock') {
      return this.mockProvider.analyze(input);
    }

    try {
      return await this.geminiProvider.analyze(input);
    } catch (error: any) {
      if (!fallbackOnError) {
        throw error;
      }
      this.logger.warn(
        `Gemini Vision failed (${error?.message ?? 'unknown error'}); falling back to MockVisionProvider`,
      );
      const mockResult = await this.mockProvider.analyze(input);
      return {
        ...mockResult,
        provider: 'mock-fallback',
      };
    }
  }

  private extractImagePayload(
    dto: AnalyzeVisionDto,
    file?: Express.Multer.File,
  ): { buffer: Buffer; mimeType: string; originalName?: string } {
    if (file?.buffer && file.buffer.length > 0) {
      return {
        buffer: file.buffer,
        mimeType: file.mimetype || 'image/jpeg',
        originalName: file.originalname,
      };
    }

    const base64Input = (dto.image_base64 || dto.imageBase64 || '').trim();
    if (!base64Input) {
      throw new BadRequestException(
        'Provide either a multipart image file (field: image/file) or image_base64',
      );
    }

    const dataUrlMatch = base64Input.match(/^data:([^;]+);base64,(.+)$/);
    const mimeType = dataUrlMatch ? dataUrlMatch[1] : 'image/jpeg';
    const rawBase64 = dataUrlMatch ? dataUrlMatch[2] : base64Input;
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0) {
      throw new BadRequestException('Invalid base64 image payload');
    }

    return { buffer, mimeType, originalName: 'webcam-frame.jpg' };
  }
}
