import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from './auth.decorators';
import { AuthGuard } from './auth.guard';

it('never grants public demo callers an administrative or organization identity', async () => {
  const reflector = new Reflector();
  const roles = jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
    key === ROLES_KEY ? [UserRole.super_admin] : undefined,
  );
  const request = { headers: { 'x-organization-id': 'foreign-organization' } };
  const context = {
    getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  const config = new ConfigService({
    DEMO_BYPASS_AUTH: 'true', DEMO_DEFAULT_ROLE: 'super_admin', PUBLIC_DEMO_REPORTER_ONLY: 'true',
  });
  const guard = new AuthGuard(reflector, config, {} as never, {} as never, {} as never);
  await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  roles.mockImplementation((key) => key === ROLES_KEY ? [UserRole.reporter] : undefined);
  await expect(guard.canActivate(context)).resolves.toBe(true);
  expect(request).toHaveProperty('user', expect.objectContaining({ role: UserRole.reporter, organizationId: null }));
});
