import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrganizationsService } from '../organizations/organizations.service';
import { AlertsService } from './alerts.service';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('api/alerts')
export class AlertsController {
  constructor(
    private readonly alertsService: AlertsService,
    private readonly organizationsService: OrganizationsService,
  ) {}

  @Get(':organizationId')
  @ApiOperation({ summary: 'List automatic alerts dispatched for an organization' })
  async list(@Param('organizationId') organizationId: string, @Query('limit') limit?: string) {
    const org = await this.organizationsService.resolveOrganization(organizationId);
    const parsedLimit = limit ? Math.min(Math.max(Number(limit) || 50, 1), 200) : 50;
    return this.alertsService.listByOrganization(org.id, parsedLimit);
  }
}
