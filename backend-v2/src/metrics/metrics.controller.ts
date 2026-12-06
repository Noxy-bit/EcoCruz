import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MetricsService } from './metrics.service';

@ApiTags('metrics')
@ApiBearerAuth()
@Controller('api/metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get(':organizationId')
  @ApiOperation({ summary: 'Get pitch-ready HSE & environmental KPIs for an organization' })
  getOrganizationMetrics(@Param('organizationId') organizationId: string) {
    return this.metricsService.getOrganizationKpis(organizationId);
  }
}
