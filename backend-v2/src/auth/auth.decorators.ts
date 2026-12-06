import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { UserRole } from '@prisma/client';

export const IS_PUBLIC_KEY = 'ecocruz:is_public';
export const ROLES_KEY = 'ecocruz:roles';

export interface AuthUserContext {
  userId: string | null;
  organizationId: string | null;
  email: string;
  fullName?: string | null;
  role: UserRole;
  institutionProfile?: string | null;
  isDemo: boolean;
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserContext | undefined => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
