import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('account deletion requests', () => {
  const requestedAt = new Date('2026-01-01T00:00:00Z');
  const upsert = jest.fn().mockResolvedValue({ requestedAt });
  const service = new AuthService(
    { accountDeletionRequest: { upsert } } as unknown as PrismaService,
    new ConfigService(),
  );
  const citizen = {
    userId: '40ea4542-cb9c-4b39-8e58-618015c57568',
    organizationId: null,
    email: 'citizen@example.test',
    role: UserRole.reporter,
    isDemo: false,
  };

  beforeEach(() => upsert.mockClear());

  it('rejects anonymous and demo callers before touching the queue', async () => {
    await expect(service.requestAccountDeletion()).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.requestAccountDeletion({ ...citizen, isDemo: true })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('relinks the authenticated account by original ID without changing the first request time', async () => {
    await expect(service.requestAccountDeletion(citizen)).resolves.toEqual({ status: 'pending', requestedAt });
    expect(upsert).toHaveBeenCalledWith({
      where: { originalUserId: citizen.userId },
      create: { originalUserId: citizen.userId, userId: citizen.userId },
      update: { userId: citizen.userId },
      select: { requestedAt: true },
    });
  });
});
