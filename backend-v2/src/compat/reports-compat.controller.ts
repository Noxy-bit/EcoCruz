import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EcoCruzModule, IncidentStatus, UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { AuthUserContext, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { IncidentsService } from '../incidents/incidents.service';
import { PrismaService } from '../prisma/prisma.service';
import { resolveFireClass } from '../vision/fire-class.util';
import { VisionService } from '../vision/vision.service';
import { ExportFormat, ExportPeriod, LegacySection, ReportsExportService } from './reports-export.service';

type LegacyStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';

const INSTITUTION_ROLES: UserRole[] = [
  UserRole.super_admin,
  UserRole.org_admin,
  UserRole.hse_supervisor,
  UserRole.operator,
];

const SECTION_TO_MODULE: Record<LegacySection, EcoCruzModule> = {
  basura: EcoCruzModule.eco_basura,
  incendio: EcoCruzModule.eco_incendios,
  desague: EcoCruzModule.eco_alcantarillado,
};

const MODULE_TO_COLOR: Record<EcoCruzModule, { type: LegacySection; color: string }> = {
  eco_basura: { type: 'basura', color: 'verde' },
  eco_incendios: { type: 'incendio', color: 'rojo' },
  eco_alcantarillado: { type: 'desague', color: 'celeste' },
};

const STATUS_TO_LEGACY: Record<IncidentStatus, LegacyStatus> = {
  detected: 'PENDING',
  assigned: 'IN_PROGRESS',
  in_progress: 'IN_PROGRESS',
  verified_closed: 'RESOLVED',
};

const LEGACY_TO_STATUS: Record<LegacyStatus, IncidentStatus> = {
  PENDING: IncidentStatus.detected,
  IN_PROGRESS: IncidentStatus.in_progress,
  RESOLVED: IncidentStatus.verified_closed,
};

class LegacyCreateReportDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  image: string;

  @Type(() => Number)
  @IsNumber()
  latitude: number;

  @Type(() => Number)
  @IsNumber()
  longitude: number;

  @IsOptional()
  @IsString()
  reported_by_label?: string;

  @IsOptional()
  @IsString()
  reportedBy?: string;

  @IsOptional()
  @IsString()
  fireClass?: string;

  @IsOptional()
  @IsString()
  fire_class?: string;
}

class LegacyUpdateStatusDto {
  @IsEnum(['PENDING', 'IN_PROGRESS', 'RESOLVED'])
  status: LegacyStatus;
}

@ApiTags('compat-volumedweb')
@Controller('reports')
export class ReportsCompatController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visionService: VisionService,
    private readonly incidentsService: IncidentsService,
    private readonly exportService: ReportsExportService,
  ) {}

  @Public()
  @Post(':section')
  @ApiOperation({ summary: 'Compatibility endpoint for volumedweb/EcoCruz frontend (basura | incendio | desague)' })
  async create(
    @Param('section') section: string,
    @Body() dto: LegacyCreateReportDto,
    @CurrentUser() user?: AuthUserContext,
    @Headers('x-reporter-email') reporterHeader?: string,
  ) {
    const mod = SECTION_TO_MODULE[section as LegacySection];
    if (!mod) throw new NotFoundException(`Unknown section '${section}'`);

    const defaultOrg = await this.prisma.organization.findFirst({
      where: { isActive: true },
      include: { zones: { where: { isActive: true }, take: 1 } },
      orderBy: { externalCode: 'asc' },
    });
    if (!defaultOrg || !defaultOrg.zones[0]) {
      throw new NotFoundException('No default organization/zone seeded yet');
    }

    const reportedByLabel =
      dto.reported_by_label || dto.reportedBy || reporterHeader?.trim() || user?.email;

    const result = await this.visionService.analyzeAndPersist(
      {
        organization_id: defaultOrg.id,
        zone_id: defaultOrg.zones[0].id,
        module: mod,
        description: dto.description,
        image_base64: dto.image,
        latitude: dto.latitude,
        longitude: dto.longitude,
        source: 'volumedweb_frontend',
        reported_by_label: reportedByLabel,
        fireClass: dto.fireClass ?? dto.fire_class,
      },
      undefined,
      user,
    );

    return this.toLegacyReport(result.incident, result.ai_analysis, result.fire_assessment);
  }

  @ApiBearerAuth()
  @Get('mine')
  @ApiOperation({ summary: 'Return authenticated user reports ordered newest first (volumedweb/EcoCruz Mis reportes)' })
  async mine(
    @CurrentUser() user?: AuthUserContext,
    @Headers('x-reporter-email') reporterHeader?: string,
  ) {
    if (!user) {
      throw new UnauthorizedException('Debes iniciar sesión para ver tus reportes');
    }

    const demoEmail = reporterHeader?.trim() || user.email;
    const where = user.userId
      ? {
          OR: [
            { reporterId: user.userId },
            ...(user.email ? [{ reportedByLabel: user.email }] : []),
          ],
        }
      : { reportedByLabel: demoEmail };

    const incidents = await this.prisma.incident.findMany({
      where,
      include: {
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
      },
      orderBy: { detectedAt: 'desc' },
      take: 100,
    });

    return incidents.map((inc) => ({
      ...this.toLegacyReport(inc, inc.aiAnalyses[0], inc.fireAssessment),
      timeline: [
        { label: 'Recibido', at: inc.detectedAt },
        { label: 'Asignado', at: inc.assignedAt },
        { label: 'En proceso', at: inc.inProgressAt },
        { label: 'Resuelto', at: inc.verifiedClosedAt },
      ].filter(({ at }) => at),
    }));
  }

  @Public()
  @Get('map')
  @ApiOperation({ summary: 'Compatibility map endpoint returning all 3 verticals with color coding' })
  async map(@Query('category') category?: string, @Query('bbox') bbox?: string) {
    const module = category && category !== 'todas' && Object.hasOwn(SECTION_TO_MODULE, category)
      ? SECTION_TO_MODULE[category as LegacySection] : undefined;
    if (category && category !== 'todas' && !module) throw new BadRequestException('Invalid category');
    const coordinates = typeof bbox === 'string' ? bbox.split(',') : [];
    const [west, south, east, north] = coordinates.map(Number);
    if (bbox !== undefined && (coordinates.length !== 4 || coordinates.some((value) => !value.trim() || !Number.isFinite(Number(value)))
      || south > north || west > east)) throw new BadRequestException('Invalid bbox');
    const incidents = await this.prisma.incident.findMany({
      where: {
        ...(module ? { module } : {}),
        ...(bbox ? { latitude: { gte: south, lte: north }, longitude: { gte: west, lte: east } } : {}),
      },
      include: {
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
      },
      orderBy: { detectedAt: 'desc' },
      take: 200,
    });

    return incidents.map((inc) => ({
      ...this.toLegacyReport(inc, inc.aiAnalyses[0], inc.fireAssessment),
      ...MODULE_TO_COLOR[inc.module],
    }));
  }

  @ApiBearerAuth()
  @Roles(...INSTITUTION_ROLES)
  @Get('me')
  @ApiOperation({ summary: 'Compatibility institutional profile endpoint for volumedweb/EcoCruz' })
  me(@CurrentUser() user?: AuthUserContext) {
    const { legacyRole, sections } = this.resolveInstitutionalProfile(user);

    return {
      email: user?.email ?? 'demo@ecocruz.bo',
      fullName: user?.fullName ?? 'Demo',
      role: legacyRole,
      dbRole: user?.role ?? 'super_admin',
      institutionProfile: user?.institutionProfile ?? null,
      sections,
    };
  }

  @ApiBearerAuth()
  @Roles(...INSTITUTION_ROLES)
  @Get('export')
  @ApiOperation({ summary: 'Export environmental reports as XLSX or PDF filtered by institutional permissions' })
  async exportReports(
    @Query('period') period: ExportPeriod,
    @Query('format') format: ExportFormat,
    @Res() res: Response,
    @CurrentUser() user?: AuthUserContext,
  ) {
    const { sections } = this.resolveInstitutionalProfile(user);
    const buffer = await this.exportService.generate(period, format, sections);
    const stamp = new Date().toISOString().slice(0, 10);

    res.set({
      'Content-Type':
        format === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/pdf',
      'Content-Disposition': `attachment; filename="reporte-${period}-${stamp}.${format}"`,
    });
    res.send(buffer);
  }

  @Public()
  @Get(':section')
  @ApiOperation({ summary: 'Compatibility list endpoint by section (basura | incendio | desague)' })
  async list(@Param('section') section: string) {
    const mod = SECTION_TO_MODULE[section as LegacySection];
    if (!mod) throw new NotFoundException(`Unknown section '${section}'`);

    const incidents = await this.prisma.incident.findMany({
      where: { module: mod },
      include: {
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
      },
      orderBy: { detectedAt: 'desc' },
      take: 100,
    });

    return incidents.map((inc) =>
      this.toLegacyReport(inc, inc.aiAnalyses[0], inc.fireAssessment),
    );
  }

  @ApiBearerAuth()
  @Roles(...INSTITUTION_ROLES)
  @Patch(':section/:id/status')
  @ApiOperation({ summary: 'Compatibility status update endpoint for volumedweb/EcoCruz' })
  async updateStatus(
    @Param('section') section: string,
    @Param('id') id: string,
    @Body() dto: LegacyUpdateStatusDto,
  ) {
    if (!SECTION_TO_MODULE[section as LegacySection]) {
      throw new NotFoundException(`Unknown section '${section}'`);
    }
    const updated = await this.incidentsService.updateStatus(id, {
      status: LEGACY_TO_STATUS[dto.status],
    });
    return this.toLegacyReport(updated, updated.aiAnalyses?.[0], updated.fireAssessment);
  }

  private resolveInstitutionalProfile(user?: AuthUserContext): {
    legacyRole: string;
    sections: LegacySection[];
  } {
    const profile = (user?.institutionProfile ?? '').toUpperCase();
    const roleMap: Record<UserRole, string> = {
      super_admin: 'ADMIN',
      org_admin: 'ADMIN',
      hse_supervisor:
        profile === 'BOMBEROS'
          ? 'BOMBEROS'
          : profile === 'SAGUAPAC' || profile === 'COOPERATIVA_AGUA'
            ? 'COOPERATIVA_AGUA'
            : profile === 'EMACRUZ' || profile === 'COOPERATIVA_RESIDUOS'
              ? 'COOPERATIVA_RESIDUOS'
              : 'ADMIN',
      operator: 'OPERADOR',
      reporter: 'USER',
    };

    const legacyRole = user ? roleMap[user.role] ?? 'ADMIN' : 'ADMIN';
    const sections: LegacySection[] =
      legacyRole === 'BOMBEROS'
        ? ['incendio']
        : legacyRole === 'COOPERATIVA_AGUA'
          ? ['desague']
          : legacyRole === 'COOPERATIVA_RESIDUOS'
            ? ['basura']
            : legacyRole === 'USER'
              ? []
              : ['basura', 'incendio', 'desague'];

    return { legacyRole, sections };
  }

  private toLegacyReport(inc: any, ai?: any, fireAssessment?: any) {
    const detectedItems = Array.isArray(ai?.detectedItems ?? ai?.detected_items)
      ? (ai?.detectedItems ?? ai?.detected_items)
      : [];
    const mapping = MODULE_TO_COLOR[inc.module as EcoCruzModule];
    const resolved = resolveFireClass({
      module: inc.module,
      aiFireClass: fireAssessment?.fireClass ?? ai?.fireClass ?? ai?.fire_class,
      textParts: [
        inc.title,
        inc.description,
        ai?.recommendedAction ?? ai?.recommended_action,
        ...detectedItems,
      ],
    });

    return {
      id: inc.id,
      type: mapping?.type ?? 'basura',
      description: inc.description ?? inc.title,
      imageUrl: inc.evidenceUrl,
      latitude: inc.latitude,
      longitude: inc.longitude,
      status: STATUS_TO_LEGACY[inc.status as IncidentStatus] ?? 'PENDING',
      created_at: inc.detectedAt,
      module: inc.module,
      severity: inc.severity,
      fireClass: resolved.fireClass,
      fireClassMeta: resolved.fireClassMeta,
      fire_class: resolved.fireClass,
      aiSummary: ai?.recommendedAction ?? ai?.recommended_action ?? inc.title,
      items: detectedItems,
      recyclableCount: inc.module === EcoCruzModule.eco_basura ? detectedItems.length : 0,
      nonRecyclableCount: 0,
      level: inc.severity === 'critical' || inc.severity === 'high' ? 'HIGH' : 'MEDIUM',
      reporterId: inc.reporterId ?? null,
      reportedBy: inc.reportedByLabel ?? null,
    };
  }
}
