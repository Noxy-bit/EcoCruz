import { PrismaService } from '../prisma/prisma.service';
import { nearestIntakeZone, resolveIntakeOrganization } from './intake-organization';

it('accepts a single active municipality with zones even without an external code, but not two', async () => {
  const municipality = { id: 'one', externalCode: null, zones: [{ id: 'zone' }] };
  const findMany = jest.fn().mockResolvedValueOnce([municipality]).mockResolvedValueOnce([municipality, { id: 'two' }]);
  const prisma = { organization: { findFirst: jest.fn().mockResolvedValue(null), findMany } } as unknown as PrismaService;
  await expect(resolveIntakeOrganization(prisma)).resolves.toBe(municipality);
  await expect(resolveIntakeOrganization(prisma)).resolves.toBeUndefined();
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { type: 'municipality', isActive: true, zones: { some: { isActive: true } } },
    take: 2,
  }));
});

it('picks the default zone when the nearest zones are tied', () => {
  const zones = [
    { latitude: null, longitude: null },
    { latitude: -17.83, longitude: -63.14 },
    { latitude: -17.83, longitude: -63.14 },
  ];
  expect(nearestIntakeZone(zones, -17.83, -63.14)).toBe(zones[0]);
});
