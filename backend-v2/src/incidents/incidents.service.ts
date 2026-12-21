import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EcoCruzModule, IncidentStatus, Prisma, UserRole } from '@prisma/client';
import { canUpdateIncidentStatus, moduleScope, organizationScope, requireActor } from '../auth/access-scope';
import { AuthUserContext } from '../auth/auth.decorators';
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
        legalFramework: { select: { id: true, code: true, lawName: true, articleRef: true } },
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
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
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
      },
    });
    if (!incident) {
      throw new NotFoundException(`Incident '${id}' not found`);
    }
    return this.enrichIncident(incident);
  }

  async updateStatus(
    id: string,
    dto: UpdateIncidentStatusDto,
    actor?: AuthUserContext,
    expectedModule?: EcoCruzModule,
  ) {
    const user = requireActor(actor);
    const existing = await this.prisma.incident.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Incident '${id}' not found`);
    }

    organizationScope(user, existing.organizationId);
    moduleScope(user, existing.module);
    if (expectedModule && expectedModule !== existing.module) {
      throw new NotFoundException(`Incident '${id}' not found in this section`);
    }
    if (!canUpdateIncidentStatus(user, existing) || (user.role === UserRole.operator && dto.assignedToId)) {
      throw new ForbiddenException('Operators can only update incidents assigned to them');
    }
    if (dto.assignedToId) {
      const assignee = await this.prisma.user.findUnique({ where: { id: dto.assignedToId } });
      if (!assignee?.isActive || assignee.role !== UserRole.operator || assignee.organizationId !== existing.organizationId) {
        throw new ForbiddenException('The assignee must be an active operator in the incident organization');
      }
      moduleScope(assignee, existing.module);
    }

    if (existing.status === dto.status && !dto.assignedToId) {
      return this.findOne(id);
    }

    const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
    if (existing.status !== dto.status && !allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid status transition from '${existing.status}' to '${dto.status}'`,
      );
    }

    const now = new Date();
    const data: Prisma.IncidentUpdateInput = {
      status: dto.status,
      ...(dto.assignedToId ? { assignedTo: { connect: { id: dto.assignedToId } } } : {}),
      ...(dto.closureNotes ? { closureNotes: dto.closureNotes } : {}),
    };

    if (dto.status === IncidentStatus.assigned && !existing.assignedAt) {
      data.assignedAt = now;
    }
    if (dto.status === IncidentStatus.in_progress) {
      if (!existing.assignedAt) data.assignedAt = now;
      if (!existing.inProgressAt) data.inProgressAt = now;
    }
    if (dto.status === IncidentStatus.verified_closed && existing.status !== IncidentStatus.verified_closed) {
      if (!existing.assignedAt) data.assignedAt = now;
      if (!existing.inProgressAt) data.inProgressAt = now;
      data.verifiedClosedAt = now;
    }

    await this.prisma.incident.update({
      where: {
        id,
        organizationId: existing.organizationId,
        module: existing.module,
        ...(user.role === UserRole.operator ? { assignedToId: user.userId } : {}),
      },
      data,
    });

    return this.findOne(id);
  }
}
