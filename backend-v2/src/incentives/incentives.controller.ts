import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrganizationsService } from '../organizations/organizations.service';
import { IncentivesService } from './incentives.service';

@ApiTags('incentives')
@ApiBearerAuth()
@Controller('api/incentives')
export class IncentivesController {
  constructor(
    private readonly incentivesService: IncentivesService,
    private readonly organizationsService: OrganizationsService,
  ) {}

  @Get(':organizationId')
  @ApiOperation({ summary: 'Get verified incentives ledger and rewards catalog for an organization' })
  async getLedger(@Param('organizationId') organizationId: string, @Query('limit') limit?: string) {
    const org = await this.organizationsService.resolveOrganization(organizationId);
    const parsedLimit = limit ? Math.min(Math.max(Number(limit) || 50, 1), 200) : 50;
    return this.incentivesService.getOrganizationLedger(org, parsedLimit);
  }
}
