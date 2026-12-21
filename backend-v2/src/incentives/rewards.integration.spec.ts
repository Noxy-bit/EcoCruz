import { ConfigService } from '@nestjs/config';
import { EcoCruzModule, IncidentCategory, IncidentSeverity, IncidentStatus, RedemptionStatus, RewardCategory, UserRole } from '@prisma/client';
import { IncidentsService } from '../incidents/incidents.service';
import { PrismaService } from '../prisma/prisma.service';
import { RewardsService } from './rewards.service';

const database = new PrismaService();
const integration = process.env.ECOCRUZ_REWARDS_TEST_DB === '1' ? describe : describe.skip;
const uuid = () => crypto.randomUUID();

integration('rewards transactions on disposable PostgreSQL', () => {
  afterAll(() => database.$disconnect());

  it('awards once at scoped human closure, enforces the daily cap, and reserves/refunds once under contention', async () => {
    const suffix = uuid();
    const org = await database.organization.create({ data: { name: suffix, slug: suffix, externalCode: suffix, type: 'municipality' } });
    const zone = await database.zone.create({ data: { name: 'Test', externalCode: suffix, organizationId: org.id } });
    const verifier = await database.user.create({ data: { email: suffix + '@staff.example', organizationId: org.id, role: UserRole.org_admin } });
    const reporter = await database.user.create({ data: { email: suffix + '@reporter.example' } });
    const actor = { userId: verifier.id, email: verifier.email, organizationId: org.id, role: verifier.role, isDemo: false };
    const user = { userId: reporter.id, email: reporter.email, organizationId: null, role: reporter.role, isDemo: false };
    const rewards = new RewardsService(database, new ConfigService({ REWARDS_DAILY_CAP: '20' }));
    const incidents = new IncidentsService(database, {} as never, rewards);
    const makeIncident = (longitude: number) => database.incident.create({ data: {
      organizationId: org.id, zoneId: zone.id, reporterId: reporter.id, module: EcoCruzModule.eco_incendios,
      title: 'Test', category: IncidentCategory.hydrant_failure, severity: IncidentSeverity.high,
      evidenceUrl: 'https://example.test/photo', evidencePath: 'test', latitude: -17.78, longitude, source: 'hydrant_field_check',
    } });
    const first = await makeIncident(-63.18);
    const other = await makeIncident(-63.19);
    const close = { status: IncidentStatus.verified_closed };
    await expect(incidents.updateStatus(first.id, close, { ...actor, organizationId: uuid() })).rejects.toThrow('outside your scope');
    await expect(incidents.updateStatus(first.id, close, { ...actor, isDemo: true })).rejects.toThrow();
    await Promise.allSettled([incidents.updateStatus(first.id, close, actor), incidents.updateStatus(first.id, close, actor)]);
    await incidents.updateStatus(other.id, close, actor);
    expect((await rewards.own(user)).balance).toBe(20);
    expect(await database.rewardPointEntry.count({ where: { userId: reporter.id, incidentId: { not: null } } })).toBe(1);
    const firstItem = await rewards.saveCatalog({ name: 'Cuaderno', category: RewardCategory.cuaderno, pointsCost: 20, stock: 1, active: true });
    const otherItem = await rewards.saveCatalog({ name: 'Calculadora', category: RewardCategory.calculadora, pointsCost: 20, stock: 1, active: true });
    const requestId = uuid();
    const [firstRequest, retry] = await Promise.all([rewards.redeem(user, firstItem.id, requestId), rewards.redeem(user, firstItem.id, requestId)]);
    expect(firstRequest.id).toBe(retry.id);
    await expect(rewards.redeem(user, firstItem.id, uuid())).rejects.toThrow('Premio sin disponibilidad');
    await expect(rewards.redeem(user, otherItem.id, uuid())).rejects.toThrow('Puntos insuficientes');
    expect((await rewards.own(user)).balance).toBe(0);
    expect((await database.rewardCatalogItem.findUniqueOrThrow({ where: { id: firstItem.id } })).stock).toBe(0);
    await Promise.all([rewards.decide(firstRequest.id, RedemptionStatus.rejected), rewards.decide(firstRequest.id, RedemptionStatus.rejected)]);
    expect((await rewards.own(user)).balance).toBe(20);
    expect((await database.rewardCatalogItem.findUniqueOrThrow({ where: { id: firstItem.id } })).stock).toBe(1);
    expect(await rewards.leaderboard()).toContainEqual({ alias: (await rewards.own(user)).profile?.alias, points: 20 });
  });
});
