import { Injectable } from '@nestjs/common';
import { EcoCruzModule, Incident, IncidentSeverity, Prisma, WaterUtility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const SEVERITY_LEVEL_MAP: Record<IncidentSeverity, number> = {
  low: 1,
  medium: 1,
  high: 2,
  critical: 3,
};

@Injectable()
export class RoutingService {
  constructor(private readonly prisma: PrismaService) {}

  async routeIncident(
    incident: Incident,
    options?: { nearestWaterUtility?: WaterUtility; zoneName?: string; simulated?: boolean },
  ) {
    const targetEscalationLevel = SEVERITY_LEVEL_MAP[incident.severity] ?? 1;

    const rules = await this.prisma.routingRule.findMany({
      where: {
        isActive: true,
        module: incident.module,
        escalationLevel: { lte: targetEscalationLevel },
      },
      include: { institution: true },
      orderBy: [{ escalationLevel: 'asc' }, { priorityOrder: 'asc' }],
    });

    // Deduplicate institutions keeping highest-priority rule
    const uniqueByInstitution = new Map<string, (typeof rules)[number]>();
    for (const rule of rules) {
      if (!rule.institution.isActive) continue;

      // For eco_alcantarillado water cooperatives, prioritize the matching utility if known
      if (
        incident.module === EcoCruzModule.eco_alcantarillado &&
        rule.institution.institutionType === 'water_utility' &&
        options?.nearestWaterUtility &&
        !rule.institution.code.includes(options.nearestWaterUtility)
      ) {
        continue;
      }

      if (!uniqueByInstitution.has(rule.institutionId)) {
        uniqueByInstitution.set(rule.institutionId, rule);
      }
    }

    const dispatches: Array<
      Prisma.IncidentDispatchGetPayload<{ include: { institution: true } }>
    > = [];
    for (const rule of uniqueByInstitution.values()) {
      const dispatch = await this.prisma.incidentDispatch.create({
        data: {
          incidentId: incident.id,
          institutionId: rule.institutionId,
          escalationLevel: rule.escalationLevel,
          dispatchStatus: options?.simulated ? 'simulated' : 'dispatched',
          rationale: `${rule.autoDispatchMessage} (Nivel ${rule.escalationLevel} — ${incident.severity.toUpperCase()})`,
        },
        include: { institution: true },
      });
      dispatches.push(dispatch);
    }

    return {
      module: incident.module,
      escalation_level: targetEscalationLevel,
      escalation_label:
        targetEscalationLevel === 1
          ? 'Nivel 1 — Preventivo / Brigada Local'
          : targetEscalationLevel === 2
            ? 'Nivel 2 — Emergencia Estructural / Operativa'
            : 'Nivel 3 — Crisis Industrial / Multinstitucional (ISO 22322)',
      dispatches: dispatches.map((d) => ({
        id: d.id,
        institution_code: d.institution.code,
        institution_name: d.institution.name,
        short_name: d.institution.shortName,
        institution_type: d.institution.institutionType,
        escalation_level: d.escalationLevel,
        status: d.dispatchStatus,
        rationale: d.rationale,
        dispatched_at: d.dispatchedAt,
      })),
    };
  }
}
