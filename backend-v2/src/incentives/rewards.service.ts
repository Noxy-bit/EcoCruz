import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Incident, Prisma, RedemptionStatus, RewardCategory } from '@prisma/client';
import { AuthUserContext } from '../auth/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RewardsService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  private async lockUser(tx: Prisma.TransactionClient, userId: string) {
    const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM public.users WHERE id = ${userId}::uuid AND is_active FOR UPDATE`;
    if (!users.length) throw new UnauthorizedException('Cuenta no disponible');
  }

  private userId(user?: AuthUserContext) {
    if (!user?.userId || user.isDemo) throw new UnauthorizedException('Inicia sesión con una cuenta real');
    return user.userId;
  }

  private setting(key: string, fallback: number) {
    const value = Number(this.config.get(key));
    return Number.isInteger(value) && value >= 0 && value <= 10_000 ? value : fallback;
  }

  async award(tx: Prisma.TransactionClient, incident: Incident, verifierId: string, now: Date) {
    const userId = incident.reporterId;
    if (!userId || !incident.isValidReport || userId === verifierId || incident.latitude === null || incident.longitude === null) return;
    const analyses = await tx.aiAnalysis.findMany({ where: { incidentId: incident.id }, select: { provider: true } });
    if (analyses.some(({ provider }) => provider !== 'gemini') ||
        (!analyses.length && incident.source !== 'hydrant_field_check')) return;
    const points = this.setting('REWARDS_POINTS_PER_REPORT', 20);
    const cap = this.setting('REWARDS_DAILY_CAP', 100);
    if (!points || points > cap) return;
    const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM public.users WHERE id = ${userId}::uuid AND is_active FOR UPDATE`;
    if (!users.length) return;
    const start = new Date(now);
    start.setUTCHours(4, 0, 0, 0);
    if (start > now) start.setUTCDate(start.getUTCDate() - 1);
    const entries = await tx.rewardPointEntry.findMany({
      where: { userId, incidentId: { not: null }, createdAt: { gte: start } },
      select: { points: true, incidentId: true },
    });
    if (entries.some(e => e.incidentId === incident.id) ||
        entries.reduce((sum, e) => sum + e.points, 0) + points > cap) return;
    const duplicate = await tx.incident.findFirst({ where: {
      id: { in: entries.flatMap(e => e.incidentId ? [e.incidentId] : []) },
      module: incident.module, category: incident.category,
      latitude: { gte: incident.latitude - 0.00025, lte: incident.latitude + 0.00025 },
      longitude: { gte: incident.longitude - 0.00025, lte: incident.longitude + 0.00025 },
    }, select: { id: true } });
    if (duplicate) return;
    await tx.rewardProfile.upsert({ where: { userId }, create: { userId }, update: {} });
    await tx.rewardPointEntry.create({ data: {
      userId, incidentId: incident.id, eventKey: `award:${incident.id}`, points, createdAt: now,
    } });
  }

  catalog() {
    return this.prisma.rewardCatalogItem.findMany({ where: { active: true }, orderBy: { name: 'asc' }, take: 100 });
  }

  async saveCatalog({ stock, expectedStock, ...fields }: {
    name: string; photoUrl?: string; category: RewardCategory; pointsCost: number; active: boolean;
    stock?: number; expectedStock?: number;
  }, id?: string) {
    if (!id) {
      if (stock === undefined) throw new BadRequestException('Indica el stock inicial');
      return this.prisma.rewardCatalogItem.create({ data: { ...fields, stock } });
    }
    if ((stock === undefined) !== (expectedStock === undefined)) {
      throw new BadRequestException('Indica el stock actual y el nuevo stock');
    }
    try {
      return await this.prisma.rewardCatalogItem.update({
        where: { id, ...(expectedStock !== undefined && { stock: expectedStock }) },
        data: { ...fields, ...(stock !== undefined && { stock }) },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        if (expectedStock !== undefined) throw new ConflictException('El stock cambió o el premio ya no existe. Recarga el catálogo.');
        throw new NotFoundException('Premio no encontrado');
      }
      throw error;
    }
  }

  preferences(user: AuthUserContext | undefined, preferences: RewardCategory[]) {
    const userId = this.userId(user);
    return this.prisma.rewardProfile.upsert({
      where: { userId }, create: { userId, preferences }, update: { preferences },
      select: { preferences: true },
    });
  }

  private async balance(tx: Prisma.TransactionClient, userId: string) {
    const result = await tx.rewardPointEntry.aggregate({ where: { userId }, _sum: { points: true } });
    return result._sum.points ?? 0;
  }

  async own(user?: AuthUserContext) {
    const userId = this.userId(user);
    const [balance, profile, history, redemptions] = await this.prisma.$transaction([
      this.prisma.rewardPointEntry.aggregate({ where: { userId }, _sum: { points: true } }),
      this.prisma.rewardProfile.findUnique({ where: { userId }, select: { alias: true, preferences: true } }),
      this.prisma.rewardPointEntry.findMany({ where: { userId }, select: { points: true, createdAt: true, eventKey: true }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.rewardRedemption.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { accountId: userId, balance: balance._sum.points ?? 0, profile, history, redemptions };
  }

  leaderboard() {
    return this.prisma.$queryRaw<{ alias: string; points: number }[]>`
      SELECT p.alias::text, SUM(e.points)::int AS points
      FROM public.reward_profiles p
      JOIN public.reward_point_entries e ON e.user_id = p.user_id
      JOIN public.users u ON u.id = p.user_id AND u.is_active
      WHERE e.incident_id IS NOT NULL GROUP BY p.alias ORDER BY points DESC, p.alias LIMIT 20
    `;
  }

  queue() {
    return this.prisma.rewardRedemption.findMany({
      where: { status: { in: [RedemptionStatus.pending, RedemptionStatus.approved] } },
      orderBy: { createdAt: 'asc' }, take: 100,
    });
  }

  redeem(user: AuthUserContext | undefined, rewardId: string, requestId: string) {
    const userId = this.userId(user);
    return this.prisma.$transaction(async tx => {
      await this.lockUser(tx, userId);
      const existing = await tx.rewardRedemption.findUnique({ where: { userId_requestId: { userId, requestId } } });
      if (existing) {
        if (existing.rewardId !== rewardId) throw new ConflictException('Identificador de solicitud ya utilizado');
        return existing;
      }
      await tx.$queryRaw`SELECT id FROM public.reward_catalog_items WHERE id = ${rewardId}::uuid FOR UPDATE`;
      const reward = await tx.rewardCatalogItem.findUnique({ where: { id: rewardId } });
      if (!reward?.active || reward.stock <= 0) throw new ConflictException('Premio sin disponibilidad');
      if (reward.pointsCost < 1 || await this.balance(tx, userId) < reward.pointsCost) throw new ConflictException('Puntos insuficientes');
      const redemption = await tx.rewardRedemption.create({ data: {
        userId, rewardId, requestId, pointsCost: reward.pointsCost, rewardName: reward.name,
      } });
      await tx.rewardCatalogItem.update({ where: { id: rewardId }, data: { stock: { decrement: 1 } } });
      await tx.rewardPointEntry.create({ data: { userId, eventKey: `reserve:${redemption.id}`, points: -reward.pointsCost } });
      return redemption;
    });
  }

  decide(id: string, status: RedemptionStatus) {
    return this.prisma.$transaction(async tx => {
      const initial = await tx.rewardRedemption.findUnique({ where: { id } });
      if (!initial) throw new NotFoundException('Canje no encontrado');
      await tx.$queryRaw`SELECT id FROM public.users WHERE id = ${initial.userId}::uuid FOR UPDATE`;
      const row = await tx.rewardRedemption.findUniqueOrThrow({ where: { id } });
      if (row.status === status) return row;
      const allowed = row.status === RedemptionStatus.pending
        ? [RedemptionStatus.approved, RedemptionStatus.rejected]
        : row.status === RedemptionStatus.approved ? [RedemptionStatus.delivered, RedemptionStatus.rejected] : [];
      if (!allowed.some(option => option === status)) throw new BadRequestException('Transición de canje inválida');
      if (status === RedemptionStatus.rejected) {
        await tx.rewardCatalogItem.update({ where: { id: row.rewardId }, data: { stock: { increment: 1 } } });
        await tx.rewardPointEntry.create({ data: { userId: row.userId, eventKey: `refund:${id}`, points: row.pointsCost } });
      }
      return tx.rewardRedemption.update({ where: { id }, data: { status } });
    });
  }
}
