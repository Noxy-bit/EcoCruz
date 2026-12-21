import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUserContext } from './auth.decorators';
import { verifyPassword } from './password.util';
import { signJwt } from './token.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  getJwtSecret(): string {
    return (
      this.configService.get<string>('AUTH_JWT_SECRET') ||
      this.configService.get<string>('SUPABASE_SERVICE_ROLE_KEY') ||
      'ecocruz-local-dev-jwt-secret-change-in-prod'
    );
  }

  async login(emailRaw: string, password: string) {
    const email = emailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        organization: { select: { id: true, externalCode: true, name: true, type: true, slug: true } },
      },
    });

    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Credenciales inválidas o cuenta desactivada');
    }

    const token = signJwt(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        institutionProfile: user.institutionProfile,
      },
      this.getJwtSecret(),
    );

    const permissions = this.resolvePermissions(user.role, user.institutionProfile);

    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: 86400,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        institutionProfile: user.institutionProfile,
        organizationId: user.organizationId,
        organization: user.organization,
        ...permissions,
      },
    };
  }

  async getMe(authUser?: AuthUserContext) {
    if (!authUser) {
      throw new UnauthorizedException('Not authenticated');
    }

    if (!authUser.userId) {
      const permissions = this.resolvePermissions(authUser.role, authUser.institutionProfile);
      return {
        id: null,
        email: authUser.email,
        fullName: authUser.fullName ?? 'Demo User',
        role: authUser.role,
        institutionProfile: authUser.institutionProfile ?? 'DEMO',
        organizationId: authUser.organizationId,
        organization: null,
        isDemo: authUser.isDemo,
        ...permissions,
      };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: authUser.userId },
      include: {
        organization: { select: { id: true, externalCode: true, name: true, type: true, slug: true } },
      },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuario inactivo o no encontrado');
    }

    const permissions = this.resolvePermissions(user.role, user.institutionProfile);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      institutionProfile: user.institutionProfile,
      organizationId: user.organizationId,
      organization: user.organization,
      isDemo: false,
      ...permissions,
    };
  }

  async requestAccountDeletion(authUser?: AuthUserContext) {
    if (!authUser?.userId || authUser.isDemo) {
      throw new UnauthorizedException('Inicia sesión con una cuenta real de EcoCruz');
    }

    const { requestedAt } = await this.prisma.accountDeletionRequest.upsert({
      where: { originalUserId: authUser.userId },
      create: { originalUserId: authUser.userId, userId: authUser.userId },
      update: { userId: authUser.userId },
      select: { requestedAt: true },
    });
    return { status: 'pending', requestedAt };
  }

  resolvePermissions(role: UserRole, institutionProfile?: string | null) {
    const profile = (institutionProfile ?? '').toUpperCase();

    if (role === UserRole.super_admin || role === UserRole.org_admin) {
      return {
        allowedSections: ['incendio', 'basura', 'desague'],
        canAccessAdmin: true,
        canManageIncidents: true,
        defaultRoute: 'admin.html',
      };
    }

    if (role === UserRole.hse_supervisor) {
      if (profile === 'BOMBEROS') {
        return {
          allowedSections: ['incendio'],
          canAccessAdmin: false,
          canManageIncidents: true,
          defaultRoute: 'incendios.html',
        };
      }
      if (profile === 'SAGUAPAC') {
        return {
          allowedSections: ['desague'],
          canAccessAdmin: false,
          canManageIncidents: true,
          defaultRoute: 'desagues.html',
        };
      }
      if (profile === 'EMACRUZ') {
        return {
          allowedSections: ['basura'],
          canAccessAdmin: false,
          canManageIncidents: true,
          defaultRoute: 'basura.html',
        };
      }
      return {
        allowedSections: ['incendio', 'basura', 'desague'],
        canAccessAdmin: true,
        canManageIncidents: true,
        defaultRoute: 'admin.html',
      };
    }

    if (role === UserRole.operator) {
      return {
        allowedSections: ['incendio', 'basura', 'desague'],
        canAccessAdmin: false,
        canManageIncidents: true,
        defaultRoute: 'operator.html',
      };
    }

    return {
      allowedSections: [],
      canAccessAdmin: false,
      canManageIncidents: false,
      defaultRoute: 'index.html',
    };
  }
}
