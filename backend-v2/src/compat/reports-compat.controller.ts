import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EcoCruzModule, IncidentStatus, Prisma, UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { canUpdateIncidentStatus, INCIDENT_STAFF, moduleScope, organizationScope, requireActor } from '../auth/access-scope';
import { AuthUserContext, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { IncidentsService } from '../incidents/incidents.service';
import { PrismaService } from '../prisma/prisma.service';
import { resolveFireClass } from '../vision/fire-class.util';
import { VisionService } from '../vision/vision.service';
import { nearestIntakeZone, resolveIntakeOrganization } from './intake-organization';
import { ExportFormat, ExportPeriod, LegacySection, ReportsExportService } from './reports-export.service';

type LegacyStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';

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
  @IsIn(['gps', 'manual', 'fallback'])
  locationSource?: 'gps' | 'manual' | 'fallback';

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
  ) {
    const mod = SECTION_TO_MODULE[section as LegacySection];
    if (!mod) throw new NotFoundException(`Unknown section '${section}'`);

    const staffOrg = user && user.role !== UserRole.reporter ? user.organizationId : undefined;
    const defaultOrg = staffOrg ? await this.prisma.organization.findFirst({
      where: {
        id: staffOrg, isActive: true,
        zones: { some: { isActive: true } },
      },
      include: { zones: { where: { isActive: true }, orderBy: { externalCode: 'asc' } } },
    }) : await resolveIntakeOrganization(this.prisma);
    const hasExplicitLocation = dto.locationSource === 'gps' || dto.locationSource === 'manual';
    const zone = hasExplicitLocation && defaultOrg
      ? nearestIntakeZone(defaultOrg.zones, dto.latitude, dto.longitude)
      : defaultOrg?.zones[0];
    if (!defaultOrg || !zone) {
      throw new NotFoundException('No active intake organization with an active zone is configured');
    }

    const result = await this.visionService.analyzeAndPersist(
      {
        organization_id: defaultOrg.id,
        zone_id: zone.id,
        module: mod,
        description: dto.description,
        image_base64: dto.image,
        latitude: dto.latitude,
        longitude: dto.longitude,
        source: 'volumedweb_frontend',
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
  async mine(@CurrentUser() user?: AuthUserContext) {
    if (!user?.userId) {
      throw new UnauthorizedException('Debes iniciar sesión para ver tus reportes');
    }

    const incidents = await this.prisma.incident.findMany({
      where: { reporterId: user.userId },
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

  @Public()
  @Get('map')
  @ApiOperation({ summary: 'Compatibility map endpoint returning all 3 verticals with color coding' })
  async map() {
    const incidents = await this.prisma.incident.findMany({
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
  @Roles(...INCIDENT_STAFF)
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
      organizationId: user?.organizationId ?? null,
      sections,
    };
  }

  @ApiBearerAuth()
  @Roles(...INCIDENT_STAFF)
  @Get('export')
  @ApiOperation({ summary: 'Export environmental reports as XLSX or PDF filtered by institutional permissions' })
  async exportReports(
    @Query('period') period: ExportPeriod,
    @Query('format') format: ExportFormat,
    @Res() res: Response,
    @CurrentUser() user?: AuthUserContext,
  ) {
    const actor = requireActor(user);
    const { sections } = this.resolveInstitutionalProfile(actor);
    const buffer = await this.exportService.generate(period, format, sections, organizationScope(actor));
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
    return (await this.findReports(mod)).map((inc) =>
      this.toLegacyReport(inc, inc.aiAnalyses[0], inc.fireAssessment),
    );
  }

  @Roles(...INCIDENT_STAFF)
  @Get('managed/:section')
  async listManaged(@Param('section') section: string, @CurrentUser() user?: AuthUserContext) {
    const actor = requireActor(user);
    const mod = SECTION_TO_MODULE[section as LegacySection];
    if (!mod) throw new NotFoundException(`Unknown section '${section}'`);
    moduleScope(actor, mod);
    const organizationId = organizationScope(actor);
    const organization = organizationId
      ? await this.prisma.organization.findFirst({
          where: { id: organizationId, isActive: true },
          select: { externalCode: true },
        })
      : null;
    const code = organization?.externalCode;
    const [owned, incoming] = await Promise.all([
      this.findReports(mod, { organizationId }),
      organizationId && code ? this.findReports(mod, {
        organizationId: { not: organizationId },
        dispatches: { some: { dispatchStatus: 'dispatched', institution: { code, isActive: true } } },
      }) : [],
    ]);
    return [...owned, ...incoming].sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime()).map((inc) => ({
      ...this.toLegacyReport(inc, inc.aiAnalyses[0], inc.fireAssessment),
      canUpdateStatus: canUpdateIncidentStatus(actor, inc),
    }));
  }

  private findReports(mod: EcoCruzModule, scope: Prisma.IncidentWhereInput = {}) {
    return this.prisma.incident.findMany({
      where: { ...scope, module: mod },
      include: {
        aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        fireAssessment: true,
      },
      orderBy: { detectedAt: 'desc' },
      take: 100,
    });
  }

  @ApiBearerAuth()
  @Roles(...INCIDENT_STAFF)
  @Patch(':section/:id/status')
  @ApiOperation({ summary: 'Compatibility status update endpoint for volumedweb/EcoCruz' })
  async updateStatus(
    @Param('section') section: string,
    @Param('id') id: string,
    @Body() dto: LegacyUpdateStatusDto,
    @CurrentUser() user?: AuthUserContext,
  ) {
    const mod = SECTION_TO_MODULE[section as LegacySection];
    if (!mod) {
      throw new NotFoundException(`Unknown section '${section}'`);
    }
    const updated = await this.incidentsService.updateStatus(id, {
      status: LEGACY_TO_STATUS[dto.status],
    }, user, mod);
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
    const scopedModule = user && moduleScope(user);
    const sections: LegacySection[] = legacyRole === 'USER'
      ? []
      : scopedModule
        ? [MODULE_TO_COLOR[scopedModule].type]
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
    };
  }
}
