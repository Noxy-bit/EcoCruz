import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUserContext, CurrentUser, Public } from '../auth/auth.decorators';
import { NearbyHydrantsQueryDto, UpdateHydrantStatusDto } from './hydrants.dto';
import { HydrantsService } from './hydrants.service';

@ApiTags('hydrants')
@Controller('api/hydrants')
export class HydrantsController {
  constructor(private readonly hydrantsService: HydrantsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all registered Santa Cruz hydrants and their operational status' })
  findAll() {
    return this.hydrantsService.findAll();
  }

  @Public()
  @Get('nearby')
  @ApiOperation({ summary: 'Find nearest hydrants sorted by Haversine distance, highlighting operational vs damaged/obstructed' })
  findNearby(@Query() query: NearbyHydrantsQueryDto) {
    return this.hydrantsService.findNearby(query.lat, query.lon, query.radius_m ?? 1500);
  }

  @ApiBearerAuth()
  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update hydrant operational status; automatically dispatches cooperative maintenance ticket and awards incentives on photographic proof',
  })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateHydrantStatusDto,
    @CurrentUser() user?: AuthUserContext,
  ) {
    return this.hydrantsService.updateStatus(id, dto, user?.userId);
  }
}
