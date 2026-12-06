import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/auth.decorators';
import { GisLayerName, GisService } from './gis.service';

@ApiTags('gis')
@Controller('api/gis')
export class GisController {
  constructor(private readonly gisService: GisService) {}

  @Public()
  @Get('layers')
  @ApiOperation({
    summary:
      'Get Santa Cruz GIS infrastructure layers (hydrants, fire stations, hospitals, recycling/waste points)',
  })
  @ApiQuery({
    name: 'layer',
    required: false,
    enum: ['hydrants', 'fire_stations', 'hospitals', 'waste_points'],
  })
  @ApiQuery({
    name: 'format',
    required: false,
    enum: ['json', 'geojson'],
  })
  getLayers(
    @Query('layer') layer?: GisLayerName,
    @Query('format') format?: 'json' | 'geojson',
  ) {
    return this.gisService.getLayers({ layer, format });
  }

  @Public()
  @Get('layers/geojson')
  @ApiOperation({ summary: 'Get Santa Cruz GIS layers as GeoJSON FeatureCollection' })
  @ApiQuery({
    name: 'layer',
    required: false,
    enum: ['hydrants', 'fire_stations', 'hospitals', 'waste_points'],
  })
  getLayersGeoJson(@Query('layer') layer?: GisLayerName) {
    return this.gisService.getLayers({ layer, format: 'geojson' });
  }
}
