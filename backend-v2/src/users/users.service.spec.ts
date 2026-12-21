import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthUserContext } from '../auth/auth.decorators';
import { UsersService } from './users.service';

describe('User administration scope', () => {
  const admin: AuthUserContext = {
    userId: 'admin-1', organizationId: 'org-1', role: UserRole.org_admin,
    email: 'admin@example.test', isDemo: false,
  };

  function makeService(targetOrganizationId: string) {
    const prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({
          id: 'other-user', organizationId: targetOrganizationId, role: UserRole.operator,
        }),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    const organizations = { resolveOrganization: jest.fn().mockResolvedValue({ id: 'org-2' }) };
    return { prisma, service: new UsersService(prisma as any, organizations as any) };
  }

  it('rejects listing, creating, editing or deleting users in another organization', async () => {
    const { service, prisma } = makeService('org-2');
    await expect(service.list(admin, 'OTHER-ORG')).rejects.toThrow(ForbiddenException);
    await expect(service.create({
      email: 'operator@example.test', fullName: 'Operator', role: UserRole.operator, organizationId: 'OTHER-ORG',
    }, admin)).rejects.toThrow(ForbiddenException);
    await expect(service.update('other-user', { isActive: false }, admin)).rejects.toThrow(ForbiddenException);
    await expect(service.remove('other-user', admin)).rejects.toThrow(ForbiddenException);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });

  it('rejects administrator access without an organization and blocks moving users out of scope', async () => {
    const { service, prisma } = makeService('org-1');
    await expect(service.list({ ...admin, organizationId: null })).rejects.toThrow(ForbiddenException);
    await expect(service.update('other-user', { organizationId: 'OTHER-ORG' }, admin)).rejects.toThrow(ForbiddenException);
    await expect(service.update('other-user', { organizationId: null }, admin)).rejects.toThrow(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
    await service.list(admin);
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org-1', role: { not: UserRole.super_admin } },
    }));
  });
});
