import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { THROTTLER_BLOCK_DURATION, THROTTLER_LIMIT, THROTTLER_TTL } from '@nestjs/throttler/dist/throttler.constants';
import { EcoCruzModule, IncidentStatus, UserRole } from '@prisma/client';
import { ROLES_KEY, AuthUserContext } from '../auth/auth.decorators';
import { InstitutionsCompatController } from './institutions-compat.controller';
import { ReportsCompatController } from './reports-compat.controller';
import { ReportsExportService } from './reports-export.service';

describe('ReportsCompatController & InstitutionsCompatController', () => {
  it('admits a new attempt as soon as the oldest attempt expires', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const storage = new ThrottlerStorageService();
      const attempt = () => storage.increment('client', 60_000, 6, 0, 'default');
      for (let i = 0; i < 6; i++) expect((await attempt()).isBlocked).toBe(false);
      clock.mockReturnValue(59_000);
      expect((await attempt()).isBlocked).toBe(true);
      clock.mockReturnValue(60_001);
      expect((await attempt()).isBlocked).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it('applies the stricter throttling policy to public report creation', () => {
    const handler = ReportsCompatController.prototype.create;
    expect(Reflect.getMetadata(THROTTLER_LIMIT + 'default', handler)).toBe(6);
    expect(Reflect.getMetadata(THROTTLER_TTL + 'default', handler)).toBe(60_000);
    expect(Reflect.getMetadata(THROTTLER_BLOCK_DURATION + 'default', handler)).toBe(0);
  });

  const citizenUser: AuthUserContext = {
    userId: 'user-citizen-1',
    organizationId: null,
    email: 'maria@gmail.com',
    fullName: 'María Pérez',
    role: UserRole.reporter,
    institutionProfile: 'CIUDADANO',
    isDemo: false,
  };

  const makePrismaMock = () => ({
    organization: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'org-1',
        zones: [{ id: 'zone-1' }],
      }),
    },
    incident: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
    },
  });

  it('persists authenticated reporterId and email when creating POST /reports/:section', async () => {
    const prisma = makePrismaMock();
    const visionService = {
      analyzeAndPersist: jest.fn().mockResolvedValue({
        incident: {
          id: 'inc-1',
          module: EcoCruzModule.eco_incendios,
          title: 'Fuego cercano a galpón',
          description: 'Fuego en maleza',
          evidenceUrl: 'https://cdn.local/fire.jpg',
          latitude: -17.78,
          longitude: -63.18,
          status: IncidentStatus.detected,
          detectedAt: new Date('2026-12-06T03:00:00Z'),
          severity: 'high',
          reporterId: citizenUser.userId,
          reportedByLabel: citizenUser.email,
        },
        ai_analysis: {
          fire_class: 'class_a',
          recommended_action: 'Despachar Bomberos',
          detected_items: ['humo', 'llama'],
        },
      }),
    };
    const incidentsService = { updateStatus: jest.fn() };
    const exportService = { generate: jest.fn() };

    const controller = new ReportsCompatController(
      prisma as any,
      visionService as any,
      incidentsService as any,
      exportService as any,
    );

    const created = await controller.create(
      'incendio',
      {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        latitude: -17.78,
        longitude: -63.18,
        description: 'Fuego en maleza',
      },
      citizenUser,
    );

    expect(visionService.analyzeAndPersist).toHaveBeenCalledWith(
      expect.objectContaining({
        module: EcoCruzModule.eco_incendios,
        reported_by_label: 'maria@gmail.com',
        source: 'volumedweb_frontend',
      }),
      undefined,
      citizenUser,
    );
    expect(created).toMatchObject({
      id: 'inc-1',
      type: 'incendio',
      status: 'PENDING',
      fireClass: 'A',
      fireClassMeta: expect.objectContaining({
        code: 'A',
        normRef: 'NFPA 10 · SIPPCI',
      }),
      reporterId: 'user-citizen-1',
      reportedBy: 'maria@gmail.com',
    });
  });

  it('forwards explicit fireClass on POST /reports/incendio and returns null fireClass for basura/desague', async () => {
    const prisma = makePrismaMock();
    const visionService = {
      analyzeAndPersist: jest.fn().mockResolvedValue({
        incident: {
          id: 'inc-c',
          module: EcoCruzModule.eco_incendios,
          title: 'Fuego eléctrico',
          description: 'Chispas en medidor',
          evidenceUrl: 'https://cdn.local/c.jpg',
          latitude: -17.78,
          longitude: -63.18,
          status: IncidentStatus.detected,
          detectedAt: new Date('2026-12-06T03:00:00Z'),
          severity: 'high',
          reporterId: citizenUser.userId,
          reportedByLabel: citizenUser.email,
        },
        ai_analysis: {
          fire_class: 'C',
          recommended_action: 'Desenergizar tablero y usar CO2',
          detected_items: ['tablero'],
        },
      }),
    };

    const controller = new ReportsCompatController(
      prisma as any,
      visionService as any,
      { updateStatus: jest.fn() } as any,
      { generate: jest.fn() } as any,
    );

    const createdFire = await controller.create(
      'incendio',
      {
        image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        latitude: -17.78,
        longitude: -63.18,
        description: 'Chispas en medidor',
        fireClass: 'C',
      },
      citizenUser,
    );

    expect(visionService.analyzeAndPersist).toHaveBeenCalledWith(
      expect.objectContaining({
        fireClass: 'C',
      }),
      undefined,
      citizenUser,
    );
    expect(createdFire.fireClass).toBe('C');
    expect(createdFire.fireClassMeta?.extinguisher).toContain('NO usar agua');

    prisma.incident.findMany.mockResolvedValueOnce([
      {
        id: 'inc-basura',
        module: EcoCruzModule.eco_basura,
        title: 'Basural',
        description: 'Residuos',
        evidenceUrl: 'https://cdn.local/b.jpg',
        latitude: -17.78,
        longitude: -63.18,
        status: IncidentStatus.detected,
        detectedAt: new Date('2026-12-06T03:00:00Z'),
        severity: 'medium',
        aiAnalyses: [],
        fireAssessment: null,
      },
    ]);
    const listBasura = await controller.list('basura');
    expect(listBasura[0].fireClass).toBeNull();
    expect(listBasura[0].fireClassMeta).toBeNull();
  });

  it('filters GET /reports/mine strictly to authenticated user and orders newest first', async () => {
    const prisma = makePrismaMock();
    prisma.incident.findMany.mockResolvedValue([
      {
        id: 'inc-2',
        module: EcoCruzModule.eco_basura,
        title: 'Basura en esquina',
        description: 'Bolsas acumuladas',
        evidenceUrl: 'https://cdn.local/basura.jpg',
        latitude: -17.79,
        longitude: -63.17,
        status: IncidentStatus.detected,
        detectedAt: new Date('2026-12-06T03:10:00Z'),
        severity: 'medium',
        reporterId: citizenUser.userId,
        reportedByLabel: citizenUser.email,
        aiAnalyses: [{ detectedItems: [{ label: 'plástico' }], recommendedAction: 'Recoger residuos' }],
      },
    ]);

    const controller = new ReportsCompatController(
      prisma as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(controller.mine(undefined)).rejects.toThrow(UnauthorizedException);

    const rows = await controller.mine(citizenUser);
    expect(prisma.incident.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ reporterId: 'user-citizen-1' }, { reportedByLabel: 'maria@gmail.com' }],
        },
        orderBy: { detectedAt: 'desc' },
      }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'inc-2',
      type: 'basura',
      status: 'PENDING',
      reporterId: 'user-citizen-1',
    });
  });

  it('registers GET mine and GET export strictly before GET :section', () => {
    const methods = Object.getOwnPropertyNames(ReportsCompatController.prototype);
    const mineIdx = methods.indexOf('mine');
    const exportIdx = methods.indexOf('exportReports');
    const sectionIdx = methods.indexOf('list');
    expect(mineIdx).toBeGreaterThan(-1);
    expect(exportIdx).toBeGreaterThan(-1);
    expect(mineIdx).toBeLessThan(sectionIdx);
    expect(exportIdx).toBeLessThan(sectionIdx);

    const reflector = new Reflector();
    const meRoles = reflector.get<UserRole[]>(ROLES_KEY, ReportsCompatController.prototype.me);
    expect(meRoles).toBeDefined();
    expect(meRoles).not.toContain(UserRole.reporter);
  });

  it('creates, lists, deactivates and activates institutional accounts via /institutions', async () => {
    const prisma = makePrismaMock();
    prisma.user.create.mockResolvedValue({
      id: 'inst-1',
      fullName: 'Bomberos Voluntarios SCZ',
      email: 'bomberos@ecocruz.bo',
      role: UserRole.hse_supervisor,
      institutionProfile: 'BOMBEROS',
      isActive: true,
      createdAt: new Date('2026-12-06T03:00:00Z'),
    });
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'inst-1',
        fullName: 'Bomberos Voluntarios SCZ',
        email: 'bomberos@ecocruz.bo',
        institutionProfile: 'BOMBEROS',
        isActive: true,
        createdAt: new Date('2026-12-06T03:00:00Z'),
      },
    ]);
    prisma.user.update.mockResolvedValue({
      id: 'inst-1',
      fullName: 'Bomberos Voluntarios SCZ',
      email: 'bomberos@ecocruz.bo',
      institutionProfile: 'BOMBEROS',
      isActive: false,
      createdAt: new Date('2026-12-06T03:00:00Z'),
    });

    const supabaseService = { hasServiceRoleKey: () => false, getClient: () => null };
    const controller = new InstitutionsCompatController(prisma as any, supabaseService as any);

    const created = await controller.create({
      name: 'Bomberos Voluntarios SCZ',
      email: 'bomberos@ecocruz.bo',
      role: 'BOMBEROS',
    });
    expect(created.role).toBe('BOMBEROS');
    expect(created.active).toBe(true);
    expect(created.temporaryPassword).toBeTruthy();

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'inst-1' });
    await expect(
      controller.create({ name: 'Dup', email: 'bomberos@ecocruz.bo', role: 'BOMBEROS' }),
    ).rejects.toThrow(ConflictException);

    const list = await controller.list();
    expect(list).toHaveLength(1);
    expect(list[0].role).toBe('BOMBEROS');

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'inst-1', isActive: true });
    const deactivated = await controller.deactivate('inst-1');
    expect(deactivated.active).toBe(false);

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'inst-1', isActive: false });
    prisma.user.update.mockResolvedValueOnce({
      id: 'inst-1',
      fullName: 'Bomberos Voluntarios SCZ',
      email: 'bomberos@ecocruz.bo',
      institutionProfile: 'BOMBEROS',
      isActive: true,
      createdAt: new Date('2026-12-06T03:00:00Z'),
    });
    const activated = await controller.activate('inst-1');
    expect(activated.active).toBe(true);
  });

  it('exports valid XLSX and PDF buffers via ReportsExportService', async () => {
    const prisma = makePrismaMock();
    prisma.incident.findMany.mockResolvedValue([
      {
        id: 'inc-3',
        module: EcoCruzModule.eco_alcantarillado,
        title: 'Rejilla obstruida',
        description: 'Basura bloqueando sumidero',
        latitude: -17.785,
        longitude: -63.181,
        status: IncidentStatus.in_progress,
        detectedAt: new Date(),
        severity: 'high',
        aiAnalyses: [],
      },
    ]);
    const config = new ConfigService({ VISION_PROVIDER: 'mock' });
    const exportService = new ReportsExportService(prisma as any, config);

    const xlsx = await exportService.generate('weekly', 'xlsx', ['basura', 'incendio', 'desague']);
    expect(xlsx.subarray(0, 2).toString('utf8')).toBe('PK');

    const pdf = await exportService.generate('monthly', 'pdf', ['desague']);
    expect(pdf.subarray(0, 4).toString('utf8')).toBe('%PDF');
  });
});
