import { OrganizationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export async function resolveIntakeOrganization(prisma: PrismaService, { requireActiveZone = true } = {}) {
  const where = {
    type: OrganizationType.municipality,
    isActive: true,
    ...(requireActiveZone ? { zones: { some: { isActive: true } } } : {}),
  };
  const include = { zones: { where: { isActive: true }, orderBy: { externalCode: 'asc' as const } } };
  const configured = await prisma.organization.findFirst({
    where: { ...where, externalCode: process.env.DEFAULT_INTAKE_ORG_CODE?.trim() || 'ORG-MUNI-04' },
    include,
  });
  if (configured) return configured;
  const candidates = await prisma.organization.findMany({
    where: { ...where, zones: { some: { isActive: true } } }, include, take: 2,
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function nearestIntakeZone<T extends { latitude: number | null; longitude: number | null }>(
  zones: T[], latitude: number, longitude: number,
): T | undefined {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  let nearest = zones[0];
  let best = Infinity;
  let tied = false;
  for (const zone of zones) {
    if (zone.latitude == null || zone.longitude == null) continue;
    const distance = Math.sin(radians(zone.latitude - latitude) / 2) ** 2
      + Math.cos(radians(latitude)) * Math.cos(radians(zone.latitude))
        * Math.sin(radians(zone.longitude - longitude) / 2) ** 2;
    if (distance < best) {
      nearest = zone;
      best = distance;
      tied = false;
    } else if (distance === best) {
      tied = true;
    }
  }
  return tied ? zones[0] : nearest;
}
