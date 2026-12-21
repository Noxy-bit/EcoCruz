import { OrganizationType } from '@prisma/client';

export function intakeOrganizationFilter() {
  return {
    externalCode: process.env.DEFAULT_INTAKE_ORG_CODE?.trim() || 'ORG-MUNI-04',
    type: OrganizationType.municipality,
    isActive: true,
  };
}

export function nearestIntakeZone<T extends { latitude: number | null; longitude: number | null }>(
  zones: T[], latitude: number, longitude: number,
): T | undefined {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  let nearest = zones[0];
  let best = Infinity;
  for (const zone of zones) {
    if (zone.latitude == null || zone.longitude == null) continue;
    const distance = Math.sin(radians(zone.latitude - latitude) / 2) ** 2
      + Math.cos(radians(latitude)) * Math.cos(radians(zone.latitude))
        * Math.sin(radians(zone.longitude - longitude) / 2) ** 2;
    if (distance < best) {
      nearest = zone;
      best = distance;
    }
  }
  return nearest;
}
