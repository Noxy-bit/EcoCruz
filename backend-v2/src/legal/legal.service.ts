import { Injectable } from '@nestjs/common';
import { IncidentCategory, LegalFramework, OrganizationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LegalService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId?: string, category?: IncidentCategory) {
    return this.prisma.legalFramework.findMany({
      where: {
        isActive: true,
        ...(category ? { category } : {}),
        ...(organizationId
          ? { OR: [{ organizationId }, { organizationId: null }] }
          : {}),
      },
      orderBy: [{ organizationId: 'desc' }, { code: 'asc' }],
    });
  }

  async matchRegulation(
    category: IncidentCategory,
    organizationId: string,
    orgType: OrganizationType,
  ): Promise<LegalFramework | null> {
    const candidates = await this.prisma.legalFramework.findMany({
      where: {
        isActive: true,
        category,
        OR: [{ organizationId }, { organizationId: null }],
      },
      orderBy: [{ organizationId: 'desc' }, { createdAt: 'asc' }],
    });

    if (candidates.length === 0) {
      return this.prisma.legalFramework.findFirst({
        where: { isActive: true, organizationId: null },
        orderBy: { createdAt: 'asc' },
      });
    }

    const orgOverride = candidates.find((c) => c.organizationId === organizationId);
    if (orgOverride) return orgOverride;

    const typeMatched = candidates.find((c) => {
      const types = Array.isArray(c.applicableOrgTypes) ? (c.applicableOrgTypes as string[]) : [];
      return types.length === 0 || types.includes(orgType);
    });

    return typeMatched ?? candidates[0];
  }
}
