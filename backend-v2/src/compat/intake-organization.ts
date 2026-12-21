import { PrismaService } from '../prisma/prisma.service';

export function resolveCompatibilityOrganization(prisma: PrismaService) {
  return prisma.organization.findFirst({
    where: { isActive: true, zones: { some: { isActive: true } } },
    include: { zones: { where: { isActive: true }, take: 1 } },
    orderBy: [{ externalCode: 'asc' }, { id: 'asc' }],
  });
}
