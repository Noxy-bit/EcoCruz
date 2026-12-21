import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HydrantOperationalStatus, HydrantType, OrganizationType, PrismaClient, WaterUtility } from '@prisma/client';

const prisma = new PrismaClient();
const dataDir = resolve(__dirname, process.env.ECOCRUZ_DATA_DIR || '../../data-v2');
const defaultCode = 'ORG-MUNI-04';

function readData<T>(filename: string): T {
  return JSON.parse(readFileSync(resolve(dataDir, filename), 'utf8')) as T;
}

async function seed() {
  const { city, organizations } = readData<{
    city: string;
    organizations: Array<{
      org_id: string;
      name: string;
      location: { address: string; lat: number; lng: number };
      zones: Array<{ zone_id: string; name: string }>;
    }>;
  }>('seed_santacruz.json');
  const municipality = organizations.find((org) => org.org_id === defaultCode);
  if (!municipality) throw new Error('Municipal intake is missing from seed_santacruz.json');
  const externalCode = process.env.DEFAULT_INTAKE_ORG_CODE?.trim() || defaultCode;
  const { hydrants } = readData<{
    hydrants: Array<{
      code: string; hydrant_type: HydrantType; latitude: number; longitude: number;
      address_ref: string; zone_name: string; source: string;
    }>;
  }>('hidrantes_saguapac_reales.json');

  await prisma.$transaction(async (db) => {
    const organization = await db.organization.upsert({
      where: { externalCode },
      update: {},
      create: {
        externalCode, slug: externalCode.toLowerCase(), name: municipality.name, type: OrganizationType.municipality,
        city, address: municipality.location.address, latitude: municipality.location.lat, longitude: municipality.location.lng,
      },
    });
    if (!organization.isActive || organization.type !== OrganizationType.municipality) {
      throw new Error('The configured intake organization must be an active municipality');
    }
    if (!(await db.zone.findFirst({ where: { isActive: true, organizationId: organization.id } }))) {
      await db.zone.createMany({
        skipDuplicates: true,
        data: municipality.zones.map(({ zone_id, name }) => ({
          organizationId: organization.id, externalCode: zone_id, name,
        })),
      });
    }
    await db.hydrant.createMany({
      skipDuplicates: true,
      data: hydrants.map((h) => ({
        code: h.code, hydrantType: h.hydrant_type, latitude: h.latitude, longitude: h.longitude,
        addressRef: h.address_ref, zoneName: h.zone_name, waterUtility: WaterUtility.SAGUAPAC,
        operationalStatus: HydrantOperationalStatus.unverified, source: h.source,
      })),
    });
  });
  console.log('Base seed complete: municipal intake, zones and hydrant inventory; no demo accounts.');
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Base seed failed');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
