import { Body, Controller, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EcoCruzModule, IncidentStatus, UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { AuthUserContext, CurrentUser, Public } from '../auth/auth.decorators';
import { IncidentsService } from '../incidents/incidents.service';
import { PrismaService } from '../prisma/prisma.service';
import { VisionService } from '../vision/vision.service';

type LegacySection = 'basura' | 'incendio' | 'desague';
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
  ) {}

  @Public()
  @Post(':section')
  @ApiOperation({ summary: 'Compatibility endpoint for volumedweb/EcoCruz frontend (basura | incendio | desague)' })
  async create(@Param('section') section: string, @Body() dto: LegacyCreateReportDto) {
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

    const result = await this.visionService.analyzeAndPersist({
      organization_id: defaultOrg.id,
      zone_id: defaultOrg.zones[0].id,
      module: mod,
      description: dto.description,
      image_base64: dto.image,
      latitude: dto.latitude,
      longitude: dto.longitude,
      source: 'volumedweb_frontend',
    });

    return this.toLegacyReport(result.incident, result.ai_analysis);
  }

  @Public()
  @Get('map')
  @ApiOperation({ summary: 'Compatibility map endpoint returning all 3 verticals with color coding' })
  async map() {
    const incidents = await this.prisma.incident.findMany({
      include: { aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { detectedAt: 'desc' },
      take: 200,
    });

    return incidents.map((inc) => ({
      ...this.toLegacyReport(inc, inc.aiAnalyses[0]),
      ...MODULE_TO_COLOR[inc.module],
    }));
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Compatibility institutional profile endpoint for volumedweb/EcoCruz' })
  me(@CurrentUser() user?: AuthUserContext) {
    const profile = (user?.institutionProfile ?? '').toUpperCase();
    const roleMap: Record<UserRole, string> = {
      super_admin: 'ADMIN',
      org_admin: 'ADMIN',
      hse_supervisor: profile === 'BOMBEROS' ? 'BOMBEROS' : profile === 'SAGUAPAC' ? 'COOPERATIVA_AGUA' : profile === 'EMACRUZ' ? 'COOPERATIVA_RESIDUOS' : 'ADMIN',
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

    return {
      email: user?.email ?? 'demo@ecocruz.bo',
      fullName: user?.fullName ?? 'Demo',
      role: legacyRole,
      dbRole: user?.role ?? 'super_admin',
      institutionProfile: user?.institutionProfile ?? null,
      sections,
    };
  }

  @Public()
  @Get(':section')
  @ApiOperation({ summary: 'Compatibility list endpoint by section (basura | incendio | desague)' })
  async list(@Param('section') section: string) {
    const mod = SECTION_TO_MODULE[section as LegacySection];
    if (!mod) throw new NotFoundException(`Unknown section '${section}'`);

    const incidents = await this.prisma.incident.findMany({
      where: { module: mod },
      include: { aiAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { detectedAt: 'desc' },
      take: 100,
    });

    return incidents.map((inc) => this.toLegacyReport(inc, inc.aiAnalyses[0]));
  }

  @ApiBearerAuth()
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
    return this.toLegacyReport(updated, updated.aiAnalyses?.[0]);
  }

  private toLegacyReport(inc: any, ai?: any) {
    const detectedItems = Array.isArray(ai?.detectedItems ?? ai?.detected_items)
      ? (ai?.detectedItems ?? ai?.detected_items)
      : [];

    return {
      id: inc.id,
      description: inc.description ?? inc.title,
      imageUrl: inc.evidenceUrl,
      latitude: inc.latitude,
      longitude: inc.longitude,
      status: STATUS_TO_LEGACY[inc.status as IncidentStatus] ?? 'PENDING',
      created_at: inc.detectedAt,
      module: inc.module,
      severity: inc.severity,
      fire_class: ai?.fireClass ?? ai?.fire_class ?? null,
      aiSummary: ai?.recommendedAction ?? ai?.recommended_action ?? inc.title,
      items: detectedItems,
      recyclableCount: inc.module === EcoCruzModule.eco_basura ? detectedItems.length : 0,
      nonRecyclableCount: 0,
      level: inc.severity === 'critical' || inc.severity === 'high' ? 'HIGH' : 'MEDIUM',
    };
  }
}
