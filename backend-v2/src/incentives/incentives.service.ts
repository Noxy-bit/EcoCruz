import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class IncentivesService {
  constructor(private readonly prisma: PrismaService) {}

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
