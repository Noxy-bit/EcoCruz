import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { EcoCruzModule, UserRole } from '@prisma/client';
import { AuthUserContext } from './auth.decorators';

export const INCIDENT_STAFF = [
  UserRole.super_admin, UserRole.org_admin, UserRole.hse_supervisor, UserRole.operator,
] as const;

const PROFILE_MODULES = new Map<string, EcoCruzModule>([
  ['BOMBEROS', EcoCruzModule.eco_incendios],
  ['SAGUAPAC', EcoCruzModule.eco_alcantarillado],
  ['COOPERATIVA_AGUA', EcoCruzModule.eco_alcantarillado],
  ['EMACRUZ', EcoCruzModule.eco_basura],
  ['COOPERATIVA_RESIDUOS', EcoCruzModule.eco_basura],
]);

export function requireActor(actor?: AuthUserContext): AuthUserContext {
  if (!actor) throw new UnauthorizedException();
  return actor;
}

export function organizationScope(actor: AuthUserContext, organizationId?: string | null) {
  if (actor.role === UserRole.super_admin) return organizationId ?? undefined;
  if (!actor.organizationId || (organizationId !== undefined && organizationId !== actor.organizationId)) {
    throw new ForbiddenException('Organization is outside your scope');
  }
  return actor.organizationId;
}

export function moduleScope(
  actor: Pick<AuthUserContext, 'role' | 'institutionProfile'>,
  requested?: EcoCruzModule,
) {
  const scoped = actor.role === UserRole.super_admin
    ? undefined : PROFILE_MODULES.get(actor.institutionProfile?.toUpperCase() ?? '');
  if (scoped && requested && requested !== scoped) {
    throw new ForbiddenException('Module is outside your scope');
  }
  return requested ?? scoped;
}

export function requireAdministrator(actor?: AuthUserContext) {
  const user = requireActor(actor);
  if (
    (user.role !== UserRole.super_admin && user.role !== UserRole.org_admin) ||
    moduleScope(user)
  ) {
    throw new ForbiddenException('Organization-wide administration is required');
  }
  return user;
}

export function canUpdateIncidentStatus(
  actor: AuthUserContext,
  incident: { organizationId: string; assignedToId: string | null },
) {
  return (actor.role === UserRole.super_admin || actor.organizationId === incident.organizationId)
    && (actor.role !== UserRole.operator || (actor.userId !== null && actor.userId === incident.assignedToId));
}
