import { Body, Controller, Get, Header, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUserContext, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { IncidentsExportService } from './incidents-export.service';
import { ExportGeoJsonQueryDto, ListIncidentsQueryDto, UpdateIncidentDescriptionDto, UpdateIncidentStatusDto } from './incidents.dto';
import { IncidentsService } from './incidents.service';

@ApiTags('incidents')
@ApiBearerAuth()
@Controller('api/incidents')
export class IncidentsController {
  constructor(
    private readonly incidentsService: IncidentsService,
    private readonly incidentsExportService: IncidentsExportService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List traceable HSE, fire, waste & sewerage incidents across EcoCruz modules' })
  list(@Query() query: ListIncidentsQueryDto) {
    return this.incidentsService.list(query);
  }

  @Get('my-tasks')
  @Roles(UserRole.super_admin, UserRole.org_admin, UserRole.hse_supervisor, UserRole.operator)
  @ApiOperation({ summary: 'List incidents assigned to the current authenticated operator/worker' })
  myTasks(@CurrentUser() user?: AuthUserContext) {
    return this.incidentsService.list({
      ...(user?.userId ? { assignedToId: user.userId } : {}),
      ...(user?.organizationId ? { organizationId: user.organizationId } : {}),
      limit: '100',
    });
  }

  @Public()
  @Get('export/geojson')
  @ApiOperation({
    summary: 'Export incidents, smoke plume vectors, and hydrants as GeoJSON FeatureCollection (NFPA 950 / ISO 22320)',
  })
  exportGeoJson(@Query() query: ExportGeoJsonQueryDto) {
    return this.incidentsExportService.exportGeoJson(query.organizationId, query.module);
  }

  @Public()
  @Get(':id/export/cap')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @ApiProduces('application/xml')
  @ApiOperation({
    summary: 'Export incident as Common Alerting Protocol (CAP 1.2 / ITU-T X.1303) XML',
  })
  exportCap(@Param('id') id: string) {
    return this.incidentsExportService.exportCapXml(id);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get full incident details including AI analysis, fire assessment, wind, dispatches, and alerts' })
  findOne(@Param('id') id: string) {
    return this.incidentsService.findOne(id);
  }

  @Roles(UserRole.super_admin, UserRole.org_admin, UserRole.hse_supervisor, UserRole.operator)
  @Patch(':id/description')
  updateDescription(@Param('id') id: string, @Body() dto: UpdateIncidentDescriptionDto, @CurrentUser() user: AuthUserContext) {
    return this.incidentsService.updateScanDescription(id, dto.description, user);
  }

  @Roles(UserRole.super_admin, UserRole.org_admin, UserRole.hse_supervisor, UserRole.operator)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Advance corrective ticket workflow (detected -> assigned -> in_progress -> verified_closed) or assign operator' })
  updateStatus(@Param('id') id: string, @Body() dto: UpdateIncidentStatusDto) {
    return this.incidentsService.updateStatus(id, dto);
  }
}
