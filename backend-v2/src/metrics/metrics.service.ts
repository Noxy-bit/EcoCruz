import { Injectable } from '@nestjs/common';
import { IncidentSeverity, IncidentStatus } from '@prisma/client';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizationsService: OrganizationsService,
  ) {}

  async getOrganizationKpis(organizationIdOrCode: string) {
    const organization = await this.organizationsService.resolveOrganization(organizationIdOrCode);

    const [incidents, incentiveAgg, alertGroups] = await Promise.all([
      this.prisma.incident.findMany({
        where: { organizationId: organization.id },
        include: { legalFramework: { select: { code: true, lawName: true } } },
      }),
      this.prisma.incentivesLedger.aggregate({
        where: { organizationId: organization.id, status: 'credited' },
        _sum: { points: true },
        _count: { id: true },
      }),
      this.prisma.alertsLog.groupBy({
        by: ['channel'],
        where: { organizationId: organization.id },
        _count: { id: true },
      }),
    ]);

    const totalIncidents = incidents.length;
    const validReports = incidents.filter((i) => i.isValidReport).length;
    const closedIncidents = incidents.filter((i) => i.status === IncidentStatus.verified_closed).length;
    const inProgressOrAssigned = incidents.filter(
      (i) => i.status === IncidentStatus.assigned || i.status === IncidentStatus.in_progress,
    ).length;
    const openIncidents = totalIncidents - closedIncidents;

    const highOrCriticalIncidents = incidents.filter(
      (i) => i.severity === IncidentSeverity.high || i.severity === IncidentSeverity.critical,
    );
    const criticalIncidentsPrevented = highOrCriticalIncidents.filter(
      (i) => i.status === IncidentStatus.verified_closed,
    ).length;

    const responseMinutesSamples: number[] = [];
    const resolutionMinutesSamples: number[] = [];

    for (const inc of incidents) {
      const ackTime = inc.assignedAt ?? inc.inProgressAt ?? inc.verifiedClosedAt;
      if (ackTime) {
        responseMinutesSamples.push((ackTime.getTime() - inc.detectedAt.getTime()) / 60000);
      }
      if (inc.verifiedClosedAt) {
        resolutionMinutesSamples.push(
          (inc.verifiedClosedAt.getTime() - inc.detectedAt.getTime()) / 60000,
        );
      }
    }

    const avgResponseMinutes = this.roundOneDecimal(this.average(responseMinutesSamples));
    const avgResolutionMinutes = this.roundOneDecimal(this.average(resolutionMinutesSamples));

    // Compliance rate: weighted score of closed (100%) + actively managed (50%) over total incidents
    const normativeComplianceRate =
      totalIncidents === 0
        ? 100
        : this.roundOneDecimal(((closedIncidents + inProgressOrAssigned * 0.5) / totalIncidents) * 100);

    const bySeverity = this.countBy(incidents, (i) => i.severity);
    const byStatus = this.countBy(incidents, (i) => i.status);
    const byCategory = this.countBy(incidents, (i) => i.category);
    const byRegulation = this.countBy(incidents, (i) => i.legalFramework?.code ?? 'UNMAPPED');

    const alertsByChannel = alertGroups.reduce<Record<string, number>>((acc, row) => {
      acc[row.channel] = row._count.id;
      return acc;
    }, {});
    const totalAlertsDispatched = Object.values(alertsByChannel).reduce((a, b) => a + b, 0);

    return {
      organization: {
        id: organization.id,
        externalCode: organization.externalCode,
        name: organization.name,
        slug: organization.slug,
        type: organization.type,
        city: organization.city,
      },
      kpis: {
        totalIncidents,
        validReports,
        openIncidents,
        closedIncidents,
        highOrCriticalCount: highOrCriticalIncidents.length,
        criticalIncidentsPrevented,
        avgResponseMinutes,
        avgResolutionMinutes,
        normativeComplianceRate,
        totalPointsIssued: incentiveAgg._sum.points ?? 0,
        rewardedReportsCount: incentiveAgg._count.id,
        totalAlertsDispatched,
      },
      breakdown: {
        bySeverity,
        byStatus,
        byCategory,
        byRegulation,
        alertsByChannel,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  private average(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  }

  private roundOneDecimal(value: number): number {
    return Math.round(value * 10) / 10;
  }

  private countBy<T>(items: T[], selector: (item: T) => string): Record<string, number> {
    return items.reduce<Record<string, number>>((acc, item) => {
      const key = selector(item);
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});
  }
}
