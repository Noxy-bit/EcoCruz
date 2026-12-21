import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { EcoCruzModule, IncidentStatus, UserRole } from '@prisma/client';
import { ROLES_KEY, AuthUserContext } from '../auth/auth.decorators';
import { InstitutionsCompatController } from './institutions-compat.controller';
import { ReportsCompatController } from './reports-compat.controller';
import { ReportsExportService } from './reports-export.service';

describe('ReportsCompatController & InstitutionsCompatController', () => {
  afterEach(() => jest.restoreAllMocks());

  const citizenUser: AuthUserContext = {
    userId: 'user-citizen-1',
    organizationId: null,
    email: 'maria@gmail.com',
    fullName: 'María Pérez',
    role: UserRole.reporter,
    institutionProfile: 'CIUDADANO',
    isDemo: false,
  };
  const orgAdmin: AuthUserContext = {
    ...citizenUser,
    userId: 'administrator-1',
    organizationId: 'org-1',
    role: UserRole.org_admin,
    institutionProfile: null,
  };
  const fireSupervisor: AuthUserContext = {
    ...orgAdmin,
    role: UserRole.hse_supervisor,
    institutionProfile: 'BOMBEROS',
  };

  const makePrismaMock = () => ({
    organization: {
      findMany: jest.fn().mockResolvedValue([]),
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

  it('forwards the authenticated reporter and strips identity from the public submission response', async () => {
    const prisma = makePrismaMock();
    jest.replaceProperty(process, 'env', { ...process.env, DEFAULT_INTAKE_ORG_CODE: 'INST-GAMSCS' });
    prisma.organization.findFirst.mockImplementationOnce(async ({ where }) => {
      if (where.type !== 'municipality' || !where.zones?.some?.isActive) return null;
      if (where.externalCode !== 'INST-GAMSCS') {
        return { id: 'earlier-municipality', zones: [{ id: 'other-zone' }] };
      }
      return { id: 'municipality-production', zones: [
        { id: 'far-zone', latitude: -17.2, longitude: -63.2 },
        { id: 'active-zone', latitude: -17.781, longitude: -63.181 },
      ] };
    });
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
        locationSource: 'gps',
        description: 'Fuego en maleza',
      },
      citizenUser,
    );

    expect(visionService.analyzeAndPersist).toHaveBeenCalledWith(
      expect.objectContaining({
        organization_id: 'municipality-production',
        zone_id: 'active-zone',
        module: EcoCruzModule.eco_incendios,
        source: 'volumedweb_frontend',
      }),
      undefined,
      citizenUser,
    );
    await controller.create('incendio', {
      image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      latitude: -17.78,
      longitude: -63.18,
      locationSource: 'fallback',
    }, citizenUser);
    expect(visionService.analyzeAndPersist).toHaveBeenLastCalledWith(
      expect.objectContaining({ zone_id: 'zone-1' }), undefined, citizenUser,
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
    });
    expect(created).not.toHaveProperty('reporterId');
    expect(created).not.toHaveProperty('reportedBy');
    expect(visionService.analyzeAndPersist.mock.calls[0][0]).not.toHaveProperty('reported_by_label');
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
    await expect(controller.mine({ ...citizenUser, userId: null, isDemo: true })).rejects.toThrow(UnauthorizedException);

    const rows = await controller.mine(citizenUser);
    expect(prisma.incident.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { reporterId: 'user-citizen-1' },
        orderBy: { detectedAt: 'desc' },
      }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'inc-2',
      type: 'basura',
      status: 'PENDING',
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
    }, orgAdmin);
    expect(created.role).toBe('BOMBEROS');
    expect(created.active).toBe(true);
    expect(created.temporaryPassword).toBeTruthy();

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'inst-1' });
    await expect(
      controller.create({ name: 'Dup', email: 'bomberos@ecocruz.bo', role: 'BOMBEROS' }, orgAdmin),
    ).rejects.toThrow(ConflictException);

    const list = await controller.list(orgAdmin);
    expect(list).toHaveLength(1);
    expect(list[0].role).toBe('BOMBEROS');

    const existing = { id: 'inst-1', role: UserRole.hse_supervisor, institutionProfile: 'BOMBEROS', organizationId: 'org-1' };
    prisma.user.findUnique.mockResolvedValueOnce({ ...existing, isActive: true });
    const deactivated = await controller.deactivate('inst-1', orgAdmin);
    expect(deactivated.active).toBe(false);

    prisma.user.findUnique.mockResolvedValueOnce({ ...existing, isActive: false });
    prisma.user.update.mockResolvedValueOnce({
      id: 'inst-1',
      fullName: 'Bomberos Voluntarios SCZ',
      email: 'bomberos@ecocruz.bo',
      institutionProfile: 'BOMBEROS',
      isActive: true,
      createdAt: new Date('2026-12-06T03:00:00Z'),
    });
    const activated = await controller.activate('inst-1', orgAdmin);
    expect(activated.active).toBe(true);
  });

  it('rejects institution activation or deactivation across organizations', async () => {
    const prisma = makePrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      id: 'inst-2', role: UserRole.hse_supervisor, institutionProfile: 'BOMBEROS', organizationId: 'org-2',
    });
    const supabase = { hasServiceRoleKey: jest.fn() };
    const controller = new InstitutionsCompatController(prisma as any, supabase as any);
    await expect(controller.activate('inst-2', orgAdmin)).rejects.toThrow(ForbiddenException);
    await expect(controller.deactivate('inst-2', orgAdmin)).rejects.toThrow(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(supabase.hasServiceRoleKey).not.toHaveBeenCalled();
  });

  it('provisions a platform administrator account in the configured intake municipality when no organization is assigned', async () => {
    const prisma = makePrismaMock();
    jest.replaceProperty(process, 'env', { ...process.env, DEFAULT_INTAKE_ORG_CODE: 'INST-GAMSCS' });
    prisma.organization.findFirst.mockImplementationOnce(async ({ where }) =>
      where.externalCode === 'INST-GAMSCS' && where.type === 'municipality' && where.isActive
        ? { id: 'renamed-municipality' } : null,
    );
    prisma.user.create.mockResolvedValue({ institutionProfile: 'BOMBEROS' });
    const controller = new InstitutionsCompatController(prisma as any, { hasServiceRoleKey: () => false } as any);
    await controller.create({
      name: 'Bomberos', email: 'equipo@example.test', role: 'BOMBEROS',
    }, { ...orgAdmin, role: UserRole.super_admin, organizationId: null });
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ organizationId: 'renamed-municipality' }),
    }));
  });

  it('scopes management lists and exports to the supervisor organization and section', async () => {
    const prisma = makePrismaMock();
    const exportService = { generate: jest.fn().mockResolvedValue(Buffer.from('pdf')) };
    const controller = new ReportsCompatController(prisma as any, {} as any, {} as any, exportService as any);
    await expect(controller.listManaged('desague', fireSupervisor)).rejects.toThrow(ForbiddenException);
    prisma.organization.findFirst.mockResolvedValueOnce({ externalCode: 'INST-BOMBEROS-POL' });
    prisma.incident.findMany.mockImplementation(async ({ where }) => {
      const dispatchedTo = 'INST-BOMBEROS-POL';
      const filters = where.OR ?? [where];
      const matches = filters.some((filter: any) =>
        filter.organizationId === 'industrial-org'
        || (filter.dispatches?.some?.institution?.code === dispatchedTo
          && filter.dispatches.some.dispatchStatus === 'dispatched'),
      );
      return matches ? [{ id: 'industrial-fire', module: EcoCruzModule.eco_incendios, aiAnalyses: [], detectedAt: new Date() }] : [];
    });
    await expect(controller.listManaged('incendio', fireSupervisor)).resolves.toEqual([
      expect.objectContaining({ id: 'industrial-fire' }),
    ]);
    expect(prisma.incident.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        module: EcoCruzModule.eco_incendios,
        organizationId: { not: 'org-1' },
        dispatches: { some: { dispatchStatus: 'dispatched', institution: { code: 'INST-BOMBEROS-POL', isActive: true } } },
      },
    }));
    const response = { set: jest.fn(), send: jest.fn() } as unknown as Response;
    await controller.exportReports('daily', 'pdf', response, fireSupervisor);
    expect(exportService.generate).toHaveBeenCalledWith('daily', 'pdf', ['incendio'], 'org-1');
    await expect(controller.exportReports('daily', 'pdf', response, { ...fireSupervisor, organizationId: null }))
      .rejects.toThrow(ForbiddenException);
    expect(exportService.generate).toHaveBeenCalledTimes(1);
  });

  it('keeps owned reports editable when 100 newer dispatches fill the incoming list', async () => {
    const prisma = makePrismaMock();
    prisma.organization.findFirst.mockResolvedValueOnce({ externalCode: 'INST-BOMBEROS-POL' });
    const report = { module: EcoCruzModule.eco_incendios, aiAnalyses: [] };
    const owned = { ...report, id: 'owned', organizationId: 'org-1', detectedAt: new Date(0) };
    const incoming = Array.from({ length: 100 }, (_, i) => ({
      ...report, id: `incoming-${i}`, organizationId: 'industrial-org', detectedAt: new Date(1000 + i),
    }));
    prisma.incident.findMany.mockImplementation(async ({ where, take }) =>
      [...incoming, owned].filter((row) => (where.OR ?? [where]).some((filter: any) =>
        filter.organizationId === row.organizationId ||
        (filter.dispatches && row.organizationId === 'industrial-org'),
      )).slice(0, take),
    );
    const controller = new ReportsCompatController(prisma as any, {} as any, {} as any, {} as any);
    const rows = await controller.listManaged('incendio', fireSupervisor);
    expect(rows).toContainEqual(expect.objectContaining({ id: 'owned', canUpdateStatus: true }));
    expect(rows.filter((row) => !row.canUpdateStatus)).toHaveLength(100);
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
