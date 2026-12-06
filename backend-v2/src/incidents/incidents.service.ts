import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { IncidentStatus, Prisma } from '@prisma/client';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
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

    return this.prisma.incident.findMany({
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
    return incident;
  }

  async updateStatus(id: string, dto: UpdateIncidentStatusDto) {
    const existing = await this.prisma.incident.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Incident '${id}' not found`);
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
    if (dto.status === IncidentStatus.verified_closed) {
      if (!existing.assignedAt) data.assignedAt = now;
      if (!existing.inProgressAt) data.inProgressAt = now;
      data.verifiedClosedAt = now;
    }

    await this.prisma.incident.update({
      where: { id },
      data,
    });

    return this.findOne(id);
  }
}
