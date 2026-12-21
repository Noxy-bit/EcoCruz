import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseService } from '../supabase/supabase.service';
import { AuthUserContext, IS_PUBLIC_KEY, ROLES_KEY } from './auth.decorators';
import { AuthService } from './auth.service';
import { verifyJwt } from './token.util';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
    private readonly supabaseService: SupabaseService,
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest();
    const token = this.extractBearerToken(request.headers['authorization']);

    if (isPublic) {
      if (token) {
        try {
          request.user = await this.authenticateToken(token);
        } catch {
          // Public routes allow anonymous fallback even if a stale client token fails verification
        }
      }
      return true;
    }

    const demoBypass = this.configService.get<string>('DEMO_BYPASS_AUTH') === 'true';

    let authContext: AuthUserContext;

    if (!token) {
      if (!demoBypass) {
        throw new UnauthorizedException('Missing Authorization Bearer token');
      }
      authContext = this.buildDemoContext(request.headers['x-organization-id']);
    } else {
      authContext = await this.authenticateToken(token);
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRoles?.length && !requiredRoles.includes(authContext.role)) {
      throw new ForbiddenException('Insufficient role permissions for this action');
    }

    request.user = authContext;
    return true;
  }

  private async authenticateToken(token: string): Promise<AuthUserContext> {
    // 1. Try EcoCruz signed local JWT first
    const localClaims = verifyJwt(token, this.authService.getJwtSecret());
    if (localClaims) {
      const dbUser = await this.prisma.user.findUnique({ where: { id: localClaims.sub } });
      if (!dbUser || !dbUser.isActive) {
        throw new UnauthorizedException('User account is inactive or not found');
      }
      return {
        userId: dbUser.id,
        organizationId: dbUser.organizationId,
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role,
        institutionProfile: dbUser.institutionProfile,
        isDemo: false,
      };
    }

    // 2. Fallback to Supabase Auth JWT (e.g. Google OAuth citizen login)
    const supabaseUser = await this.supabaseService.verifyAccessToken(token);
    if (!supabaseUser) {
      throw new UnauthorizedException('Invalid or expired token');
    }

    let dbUser = await this.prisma.user.findUnique({ where: { id: supabaseUser.id } });
    if (!dbUser && supabaseUser.email) {
      dbUser = await this.prisma.user.findUnique({ where: { email: supabaseUser.email.toLowerCase() } });
    }
    if (!dbUser) {
      // Auto-provision citizen reporter from Supabase OAuth using upsert for concurrency safety
      const email = (supabaseUser.email ?? `${supabaseUser.id}@supabase.local`).toLowerCase();
      dbUser = await this.prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          id: supabaseUser.id,
          email,
          fullName: supabaseUser.user_metadata?.full_name ?? supabaseUser.email ?? 'Ciudadano',
          role: UserRole.reporter,
          institutionProfile: 'CIUDADANO',
        },
      });
    }
    if (!dbUser.isActive) {
      throw new UnauthorizedException('User account is deactivated');
    }

    return {
      userId: dbUser.id,
      organizationId: dbUser.organizationId,
      email: dbUser.email,
      fullName: dbUser.fullName,
      role: dbUser.role,
      institutionProfile: dbUser.institutionProfile,
      isDemo: false,
    };
  }

  private extractBearerToken(header?: string): string | null {
    if (!header) return null;
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
    return token;
  }

  private buildDemoContext(orgHeader?: string | string[]): AuthUserContext {
    const publicDemo = this.configService.get<string>('PUBLIC_DEMO_REPORTER_ONLY') === 'true';
    const rawRole = this.configService.get<string>('DEMO_DEFAULT_ROLE') as UserRole | undefined;
    const validRoles = Object.values(UserRole);
    const role = rawRole && validRoles.includes(rawRole) ? rawRole : UserRole.super_admin;

    return {
      userId: null,
      organizationId: !publicDemo && typeof orgHeader === 'string' ? orgHeader : null,
      email: 'demo@ecocruz.bo',
      fullName: 'Modo Demo',
      role: publicDemo ? UserRole.reporter : role,
      institutionProfile: publicDemo ? null : 'PLATFORM_ADMIN',
      isDemo: true,
    };
  }
}
