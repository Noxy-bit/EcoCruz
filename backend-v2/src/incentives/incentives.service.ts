import { Injectable, Logger } from '@nestjs/common';
import { IncentivesLedger, Incident, IncidentSeverity, Organization } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_POINTS: Record<IncidentSeverity, number> = {
  low: 15,
  medium: 30,
  high: 60,
  critical: 100,
};

@Injectable()
export class IncentivesService {
  private readonly logger = new Logger(IncentivesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async creditForValidIncident(
    incident: Incident,
    organization: Organization,
    userId?: string | null,
  ): Promise<IncentivesLedger | null> {
    if (!incident.isValidReport) {
      return null;
    }

    // Anti-spam guard 1: strictly one incentive credit per incident
    const existing = await this.prisma.incentivesLedger.findUnique({
      where: { incidentId: incident.id },
    });
    if (existing) {
      return existing;
    }

    const scheme = (organization.incentiveScheme ?? {}) as Record<string, any>;
    const pointsMap = (scheme.points_by_severity ?? {}) as Record<string, number>;
    const points = Number(pointsMap[incident.severity] ?? DEFAULT_POINTS[incident.severity] ?? 20);
    const dailyCap = Number(scheme.daily_user_cap ?? 500);

    // Anti-spam guard 2: enforce daily cap per identified reporter
    if (userId) {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);

      const todayTotal = await this.prisma.incentivesLedger.aggregate({
        where: {
          organizationId: organization.id,
          userId,
          status: 'credited',
          createdAt: { gte: startOfDay },
        },
        _sum: { points: true },
      });

      const currentPoints = todayTotal._sum.points ?? 0;
      if (currentPoints + points > dailyCap) {
        this.logger.warn(
          `Daily incentive cap (${dailyCap}) reached for user ${userId} in org ${organization.id}`,
        );
        return null;
      }
    }

    const rewardsCatalog = Array.isArray(scheme.rewards_catalog) ? scheme.rewards_catalog : [];
    const partnerProgram =
      rewardsCatalog.length > 0
        ? `${organization.name} (${rewardsCatalog[0]?.name ?? 'Programa EcoCruz'})`
        : organization.name;

    return this.prisma.incentivesLedger.create({
      data: {
        organizationId: organization.id,
        userId: userId ?? null,
        incidentId: incident.id,
        points,
        reason: `Verified ${incident.severity} HSE/environmental report (${incident.category})`,
        partnerProgram,
        status: 'credited',
      },
    });
  }

  async getOrganizationLedger(organization: Organization, limit = 50) {
    const [entries, summary] = await Promise.all([
      this.prisma.incentivesLedger.findMany({
        where: { organizationId: organization.id },
        include: {
          incident: { select: { id: true, title: true, severity: true, category: true, detectedAt: true } },
          user: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      this.prisma.incentivesLedger.aggregate({
        where: { organizationId: organization.id, status: 'credited' },
        _sum: { points: true },
        _count: { id: true },
      }),
    ]);

    const scheme = (organization.incentiveScheme ?? {}) as Record<string, any>;
    return {
      organizationId: organization.id,
      organizationName: organization.name,
      totalPointsIssued: summary._sum.points ?? 0,
      creditedReportsCount: summary._count.id,
      rewardsCatalog: Array.isArray(scheme.rewards_catalog) ? scheme.rewards_catalog : [],
      entries,
    };
  }
}
