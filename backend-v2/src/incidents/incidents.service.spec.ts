import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { IncidentsService } from './incidents.service';

it('updates only a scan registered by the acting operator within their organization', async () => {
  const updateMany = jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  const prisma = { incident: { updateMany } } as unknown as PrismaService;
  const service = new IncidentsService(prisma, {} as OrganizationsService);
  const user = { userId: 'operator', organizationId: 'org', email: '', role: UserRole.operator, isDemo: false };
  await expect(service.updateScanDescription('scan', ' Updated ', user)).resolves.toEqual({ id: 'scan' });
  expect(updateMany).toHaveBeenCalledWith({
    where: { id: 'scan', reporterId: 'operator', organizationId: 'org', source: 'panel_incendios' },
    data: { description: 'Updated' },
  });
  await expect(service.updateScanDescription('foreign', 'Updated', user)).rejects.toThrow(NotFoundException);
  await expect(service.updateScanDescription('scan', 'Updated', { ...user, userId: null })).rejects.toThrow(ForbiddenException);
});
