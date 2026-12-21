import { Body, Controller, Get, Header, Param, Patch, Query, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { INCIDENT_STAFF, moduleScope, organizationScope, requireActor } from '../auth/access-scope';
import { AuthUserContext, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { IncidentsExportService } from './incidents-export.service';
import { ExportGeoJsonQueryDto, ListIncidentsQueryDto, UpdateIncidentStatusDto } from './incidents.dto';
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
  async list(@Query() query: ListIncidentsQueryDto) {
    return (await this.incidentsService.list({ ...query, assignedToId: undefined }))
      .map((incident) => this.toPublicIncident(incident));
  }

  @Get('my-tasks')
  @Roles(...INCIDENT_STAFF)
  @ApiOperation({ summary: 'List incidents assigned to the current authenticated operator/worker' })
  async myTasks(@CurrentUser() user?: AuthUserContext) {
    if (!user?.userId) throw new UnauthorizedException();
    const incidents = await this.incidentsService.list({
      assignedToId: user.userId,
      organizationId: organizationScope(user),
      module: moduleScope(user),
      limit: '100',
    });
    return incidents.map((incident) => ({
      ...this.toPublicIncident(incident),
      zone: incident.zone,
      legalFramework: incident.legalFramework,
      closureNotes: incident.closureNotes,
    }));
  }

  @Roles(...INCIDENT_STAFF)
  @Get('export/geojson')
  @ApiOperation({
    summary: 'Export incidents, smoke plume vectors, and hydrants as GeoJSON FeatureCollection (NFPA 950 / ISO 22320)',
  })
  exportGeoJson(@Query() query: ExportGeoJsonQueryDto, @CurrentUser() user?: AuthUserContext) {
    return this.incidentsExportService.exportGeoJson(query.organizationId, query.module, requireActor(user));
  }

  @Roles(...INCIDENT_STAFF)
  @Get(':id/export/cap')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @ApiProduces('application/xml')
  @ApiOperation({
    summary: 'Export incident as Common Alerting Protocol (CAP 1.2 / ITU-T X.1303) XML',
  })
  exportCap(@Param('id') id: string, @CurrentUser() user?: AuthUserContext) {
    return this.incidentsExportService.exportCapXml(id, requireActor(user));
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get the public fields of an incident' })
  async findOne(@Param('id') id: string) {
    return this.toPublicIncident(await this.incidentsService.findOne(id));
  }

  @Roles(...INCIDENT_STAFF)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Advance corrective ticket workflow (detected -> assigned -> in_progress -> verified_closed) or assign operator' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateIncidentStatusDto,
    @CurrentUser() user?: AuthUserContext,
  ) {
    return this.toPublicIncident(await this.incidentsService.updateStatus(id, dto, user));
  }

  private toPublicIncident(incident: Awaited<ReturnType<IncidentsService['findOne']>>) {
    const { id, title, description, module, category, severity, status, latitude, longitude,
      detectedAt, fireClass, fireClassMeta } = incident;
    return { id, title, description, module, category, severity, status, latitude, longitude,
      detectedAt, fireClass, fireClassMeta };
  }
}
