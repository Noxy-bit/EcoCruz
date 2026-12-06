import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IncidentCategory } from '@prisma/client';
import { LegalService } from './legal.service';

@ApiTags('legal-frameworks')
@ApiBearerAuth()
@Controller('api/legal-frameworks')
export class LegalController {
  constructor(private readonly legalService: LegalService) {}

  @Get()
  @ApiOperation({ summary: 'List applicable Bolivian HSE & environmental regulations' })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiQuery({ name: 'category', required: false, enum: IncidentCategory })
  findAll(
    @Query('organizationId') organizationId?: string,
    @Query('category') category?: IncidentCategory,
  ) {
    return this.legalService.findAll(organizationId, category);
  }
}
