import { Injectable, NotFoundException } from '@nestjs/common';
import { organizationScope, requireAdministrator } from '../auth/access-scope';
import { AuthUserContext } from '../auth/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganizationDto, CreateZoneDto } from './organizations.dto';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.organization.findMany({
      where: { isActive: true },
      include: {
        zones: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async resolveOrganization(idOrCode: string) {
    const where = UUID_REGEX.test(idOrCode)
      ? { id: idOrCode }
      : { OR: [{ externalCode: idOrCode }, { slug: idOrCode }] };

    const org = await this.prisma.organization.findFirst({
      where,
      include: { zones: { where: { isActive: true }, orderBy: { name: 'asc' } } },
    });

    if (!org) {
      throw new NotFoundException(`Organization '${idOrCode}' not found`);
    }
    return org;
  }

  async resolveZone(organizationId: string, zoneIdOrCode: string) {
    const where = UUID_REGEX.test(zoneIdOrCode)
      ? { id: zoneIdOrCode, organizationId }
      : { organizationId, externalCode: zoneIdOrCode };

    const zone = await this.prisma.zone.findFirst({ where });
    if (!zone) {
      throw new NotFoundException(
        `Zone '${zoneIdOrCode}' not found for organization '${organizationId}'`,
      );
    }
    return zone;
  }

  async create(dto: CreateOrganizationDto) {
    return this.prisma.organization.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        type: dto.type,
        externalCode: dto.externalCode,
        city: dto.city ?? 'Santa Cruz de la Sierra',
        address: dto.address,
        latitude: dto.latitude,
        longitude: dto.longitude,
        ...(dto.alertThresholds ? { alertThresholds: dto.alertThresholds } : {}),
        ...(dto.normativeRules ? { normativeRules: dto.normativeRules } : {}),
        ...(dto.incentiveScheme ? { incentiveScheme: dto.incentiveScheme } : {}),
        ...(dto.webhookConfig ? { webhookConfig: dto.webhookConfig } : {}),
      },
      include: { zones: true },
    });
  }

  async listZones(orgIdOrCode: string) {
    const org = await this.resolveOrganization(orgIdOrCode);
    return org.zones;
  }

  async createZone(orgIdOrCode: string, dto: CreateZoneDto, actor?: AuthUserContext) {
    const user = requireAdministrator(actor);
    const org = await this.resolveOrganization(orgIdOrCode);
    organizationScope(user, org.id);
    return this.prisma.zone.create({
      data: {
        organizationId: org.id,
        externalCode: dto.externalCode,
        name: dto.name,
        zoneType: dto.zoneType ?? 'operational',
        riskLevel: dto.riskLevel ?? 'medium',
        latitude: dto.latitude,
        longitude: dto.longitude,
      },
    });
  }
}
