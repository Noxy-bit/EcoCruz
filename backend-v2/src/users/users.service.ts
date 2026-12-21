import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { organizationScope, requireAdministrator } from '../auth/access-scope';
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
    const user = requireAdministrator(actor);
    const resolvedOrgId = await this.resolveOrganizationScope(user, organizationFilter);

    return this.prisma.user.findMany({
      where: {
        ...(resolvedOrgId ? { organizationId: resolvedOrgId } : {}),
        ...(user.role !== UserRole.super_admin ? { role: { not: UserRole.super_admin } } : {}),
      },
      select: SAFE_USER_SELECT,
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async create(dto: CreateUserDto, actor?: AuthUserContext) {
    const user = requireAdministrator(actor);
    this.assertRoleAllowed(user, dto.role);
    const orgId = await this.resolveOrganizationScope(user, dto.organizationId);

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`Ya existe un usuario con el correo '${email}'`);
    }

    const plainPassword = dto.password || randomBytes(18).toString('base64url');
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
    const user = requireAdministrator(actor);
    await this.assertUserScope(user, id);
    if (dto.role) this.assertRoleAllowed(user, dto.role);
    const resolvedOrgId = dto.organizationId === undefined
      ? undefined
      : (await this.resolveOrganizationScope(user, dto.organizationId || null)) ?? null;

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
    const user = requireAdministrator(actor);
    await this.assertUserScope(user, id);

    if (user.userId === id) {
      throw new ForbiddenException('Cannot delete your own active session user');
    }

    await this.prisma.user.delete({ where: { id } });
    return { id, deleted: true };
  }

  private async assertUserScope(actor: AuthUserContext, id: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`User '${id}' not found`);
    }

    organizationScope(actor, existing.organizationId);
    this.assertRoleAllowed(actor, existing.role);
  }

  private assertRoleAllowed(actor: AuthUserContext, role: UserRole) {
    if (actor.role !== UserRole.super_admin && role === UserRole.super_admin) {
      throw new ForbiddenException('Only super_admin can administer the super_admin role');
    }
  }

  private async resolveOrganizationScope(actor: AuthUserContext, reference?: string | null) {
    return organizationScope(actor, reference ? (await this.organizationsService.resolveOrganization(reference)).id : reference);
  }
}
