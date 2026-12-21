import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { EcoCruzModule, IncidentStatus, Prisma, UserRole } from '@prisma/client';
import { AuthUserContext } from '../auth/auth.decorators';
import { RewardsService } from '../incentives/rewards.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { resolveFireClass } from '../vision/fire-class.util';
import { ListIncidentsQueryDto, UpdateIncidentStatusDto } from './incidents.dto';

const ALLOWED_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  detected: [IncidentStatus.assigned, IncidentStatus.in_progress, IncidentStatus.verified_closed],
  assigned: [IncidentStatus.in_progress, IncidentStatus.verified_closed],
  in_progress: [IncidentStatus.verified_closed],
  verified_closed: [],
};

@Injectable()
export class IncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizationsService: OrganizationsService,
    private readonly rewards: RewardsService,
  ) {}

  async list(query: ListIncidentsQueryDto) {
    let resolvedOrgId: string | undefined;
    if (query.organizationId) {
      const org = await this.organizationsService.resolveOrganization(query.organizationId);
      resolvedOrgId = org.id;
    }

    const limit = query.limit ? Math.min(Math.max(Number(query.limit) || 50, 1), 200) : 50;

    const rows = await this.prisma.incident.findMany({
      where: {
        ...(resolvedOrgId ? { organizationId: resolvedOrgId } : {}),
        ...(query.module ? { module: query.module } : {}),
        ...(query.zoneId ? { zoneId: query.zoneId } : {}),
        ...(query.assignedToId ? { assignedToId: query.assignedToId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.severity ? { severity: query.severity } : {}),
        ...(query.category ? { category: query.category } : {}),
      },
      include: {
        organization: { select: { id: true, name: true, type: true, externalCode: true } },
        zone: { select: { id: true, name: true, externalCode: true, riskLevel: true } },
        assignedTo: { select: { id: true, email: true, fullName: true, role: true } },
        legalFramework: { select: { id: true, code: true, lawName: true, articleRef: true } },
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
        dispatches: { include: { institution: true } },
        incentive: true,
        alerts: { orderBy: { sentAt: 'desc' } },
      },
      orderBy: { detectedAt: 'desc' },
      take: limit,
    });
    return rows.map((inc) => this.enrichIncident(inc));
  }

  private enrichIncident<T extends Record<string, any>>(incident: T) {
    const latestAi = incident.aiAnalyses?.[0];
    const resolved = resolveFireClass({
      module: incident.module,
      aiFireClass: incident.fireAssessment?.fireClass ?? latestAi?.fireClass,
      textParts: [
        incident.title,
        incident.description,
        latestAi?.recommendedAction,
        ...(Array.isArray(latestAi?.detectedItems) ? latestAi.detectedItems : []),
      ],
    });
    return {
      ...incident,
      fireClass: resolved.fireClass,
      fireClassMeta: resolved.fireClassMeta,
    };
  }

  async findOne(id: string) {
    const incident = await this.prisma.incident.findUnique({
      where: { id },
      include: {
        organization: true,
        zone: true,
        legalFramework: true,
        reporter: { select: { id: true, email: true, fullName: true } },
        assignedTo: { select: { id: true, email: true, fullName: true } },
        aiAnalyses: { orderBy: { createdAt: 'desc' } },
        fireAssessment: true,
        dispatches: { include: { institution: true }, orderBy: { escalationLevel: 'asc' } },
        incentive: true,
        alerts: { orderBy: { sentAt: 'desc' } },
      },
    });
    if (!incident) {
      throw new NotFoundException(`Incident '${id}' not found`);
    }
    return this.enrichIncident(incident);
  }

  async updateStatus(id: string, dto: UpdateIncidentStatusDto, user?: AuthUserContext, expectedModule?: EcoCruzModule) {
    if (!user?.userId || user.isDemo) throw new UnauthorizedException();
    if (user.role === UserRole.reporter) throw new ForbiddenException();
    const existing = await this.prisma.incident.findUnique({ where: { id } });
    if (!existing || (expectedModule && existing.module !== expectedModule)) {
      throw new NotFoundException(`Incident '${id}' not found`);
    }
    if (user.role !== UserRole.super_admin && user.organizationId !== existing.organizationId) {
      throw new ForbiddenException('Organization is outside your scope');
    }
    const scopedModule = (new Map([
      ['BOMBEROS', EcoCruzModule.eco_incendios],
      ['SAGUAPAC', EcoCruzModule.eco_alcantarillado],
      ['COOPERATIVA_AGUA', EcoCruzModule.eco_alcantarillado],
      ['EMACRUZ', EcoCruzModule.eco_basura],
      ['COOPERATIVA_RESIDUOS', EcoCruzModule.eco_basura],
    ])).get(user.institutionProfile?.toUpperCase() ?? '');
    if (user.role !== UserRole.super_admin && scopedModule && scopedModule !== existing.module) {
      throw new ForbiddenException('Module is outside your scope');
    }
    if (user.role === UserRole.operator && (existing.assignedToId !== user.userId || dto.assignedToId)) {
      throw new ForbiddenException('Operators can only update incidents assigned to them');
    }
    if (dto.assignedToId) {
      const assignee = await this.prisma.user.findUnique({ where: { id: dto.assignedToId } });
      if (!assignee?.isActive || assignee.role !== UserRole.operator || assignee.organizationId !== existing.organizationId) {
        throw new ForbiddenException('The assignee must be an active operator in the incident organization');
      }
    }

    if (existing.status === dto.status) {
      return this.findOne(id);
    }

    const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid status transition from '${existing.status}' to '${dto.status}'`,
      );
    }

    const now = new Date();
    const data: Prisma.IncidentUncheckedUpdateManyInput = {
      status: dto.status,
      ...(dto.assignedToId ? { assignedToId: dto.assignedToId } : {}),
      ...(dto.closureNotes ? { closureNotes: dto.closureNotes } : {}),
    };

    if (dto.status === IncidentStatus.assigned && !existing.assignedAt) {
      data.assignedAt = now;
    }
    if (dto.status === IncidentStatus.in_progress) {
      if (!existing.assignedAt) data.assignedAt = now;
      if (!existing.inProgressAt) data.inProgressAt = now;
    }
    if (dto.status === IncidentStatus.verified_closed) {
      if (!existing.assignedAt) data.assignedAt = now;
      if (!existing.inProgressAt) data.inProgressAt = now;
      data.verifiedClosedAt = now;
    }

    const verifierId = user.userId;
    await this.prisma.$transaction(async tx => {
      const updated = await tx.incident.updateMany({
        where: { id, status: existing.status, module: existing.module, organizationId: existing.organizationId, assignedToId: existing.assignedToId },
        data,
      });
      if (!updated.count) throw new ConflictException('El incidente cambió. Vuelve a cargarlo antes de continuar.');
      if (dto.status === IncidentStatus.verified_closed) await this.rewards.award(tx, existing, verifierId, now);
    });

    return this.findOne(id);
  }
}
