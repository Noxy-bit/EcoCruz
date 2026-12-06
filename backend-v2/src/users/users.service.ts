import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthUserContext } from '../auth/auth.decorators';
import { hashPassword } from '../auth/password.util';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  institutionProfile: true,
  organizationId: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  organization: {
    select: { id: true, externalCode: true, name: true, type: true, slug: true },
  },
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizationsService: OrganizationsService,
  ) {}

  async list(actor?: AuthUserContext, organizationFilter?: string) {
    let resolvedOrgId: string | undefined;

    if (organizationFilter) {
      const org = await this.organizationsService.resolveOrganization(organizationFilter);
      resolvedOrgId = org.id;
    } else if (actor && actor.role !== UserRole.super_admin && actor.organizationId) {
      resolvedOrgId = actor.organizationId;
    }

    return this.prisma.user.findMany({
      where: resolvedOrgId ? { organizationId: resolvedOrgId } : undefined,
      select: SAFE_USER_SELECT,
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async create(dto: CreateUserDto, actor?: AuthUserContext) {
    if (
      dto.role === UserRole.super_admin &&
      actor &&
      actor.role !== UserRole.super_admin
    ) {
      throw new ForbiddenException('Only super_admin can create another super_admin');
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`Ya existe un usuario con el correo '${email}'`);
    }

    let orgId: string | null = null;
    if (dto.organizationId) {
      const org = await this.organizationsService.resolveOrganization(dto.organizationId);
      orgId = org.id;
    } else if (actor?.organizationId && actor.role !== UserRole.super_admin) {
      orgId = actor.organizationId;
    }

    const plainPassword = dto.password || 'EcoCruz2026!';
    const created = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash: hashPassword(plainPassword),
        role: dto.role,
        institutionProfile: dto.institutionProfile ?? null,
        organizationId: orgId,
        isActive: true,
      },
      select: SAFE_USER_SELECT,
    });

    return {
      ...created,
      temporaryPassword: dto.password ? undefined : plainPassword,
    };
  }

  async update(id: string, dto: UpdateUserDto, actor?: AuthUserContext) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`User '${id}' not found`);
    }

    if (
      actor &&
      actor.role !== UserRole.super_admin &&
      actor.organizationId &&
      existing.organizationId !== actor.organizationId
    ) {
      throw new ForbiddenException('Cannot modify users outside your organization');
    }

    if (
      dto.role === UserRole.super_admin &&
      actor &&
      actor.role !== UserRole.super_admin
    ) {
      throw new ForbiddenException('Only super_admin can assign super_admin role');
    }

    let resolvedOrgId: string | null | undefined = undefined;
    if (dto.organizationId === null || dto.organizationId === '') {
      resolvedOrgId = null;
    } else if (dto.organizationId) {
      const org = await this.organizationsService.resolveOrganization(dto.organizationId);
      resolvedOrgId = org.id;
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.institutionProfile !== undefined
          ? { institutionProfile: dto.institutionProfile }
          : {}),
        ...(resolvedOrgId !== undefined ? { organizationId: resolvedOrgId } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.password ? { passwordHash: hashPassword(dto.password) } : {}),
      },
      select: SAFE_USER_SELECT,
    });
  }

  async remove(id: string, actor?: AuthUserContext) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`User '${id}' not found`);
    }

    if (
      actor &&
      actor.role !== UserRole.super_admin &&
      actor.organizationId &&
      existing.organizationId !== actor.organizationId
    ) {
      throw new ForbiddenException('Cannot delete users outside your organization');
    }

    if (actor?.userId && actor.userId === id) {
      throw new ForbiddenException('Cannot delete your own active session user');
    }

    await this.prisma.user.delete({ where: { id } });
    return { id, deleted: true };
  }
}
