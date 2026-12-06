import { Role } from '@prisma/client';

export type ReportType = 'basura' | 'incendio' | 'desague';

/** Qué secciones gestiona cada perfil institucional. El perfil libre (sin login) solo reporta y consulta. */
export const SECTIONS_BY_ROLE: Partial<Record<Role, ReportType[]>> = {
  [Role.ADMIN]: ['basura', 'incendio', 'desague'],
  [Role.BOMBEROS]: ['incendio'],
  [Role.COOPERATIVA_AGUA]: ['desague'],
  [Role.COOPERATIVA_RESIDUOS]: ['basura'],
};

export const INSTITUTION_ROLES: Role[] = [Role.ADMIN, Role.BOMBEROS, Role.COOPERATIVA_AGUA, Role.COOPERATIVA_RESIDUOS];

export const sectionsFor = (role?: Role): ReportType[] => SECTIONS_BY_ROLE[role as Role] ?? [];
