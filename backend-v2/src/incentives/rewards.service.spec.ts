import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RewardsService } from './rewards.service';

it('preserves stock on metadata edits and compares stock atomically on explicit changes', async () => {
  const update = jest.fn().mockResolvedValueOnce({ stock: 0 }).mockRejectedValueOnce(
    new Prisma.PrismaClientKnownRequestError('No matching row', { code: 'P2025', clientVersion: 'test' }),
  );
  const service = new RewardsService({ rewardCatalogItem: { update } } as unknown as PrismaService, new ConfigService());
  const fields = { name: 'Cuaderno', category: 'cuaderno' as const, pointsCost: 10, active: true };
  await expect(service.saveCatalog(fields, 'item')).resolves.toEqual({ stock: 0 });
  expect(update).toHaveBeenNthCalledWith(1, { where: { id: 'item' }, data: fields });
  await expect(service.saveCatalog({ ...fields, stock: 5, expectedStock: 1 }, 'item')).rejects.toThrow('stock cambió');
  expect(update).toHaveBeenNthCalledWith(2, { where: { id: 'item', stock: 1 }, data: { ...fields, stock: 5 } });
});
