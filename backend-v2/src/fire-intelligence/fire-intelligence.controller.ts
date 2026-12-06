import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { FireClass, IncidentCategory } from '@prisma/client';
import { FireIntelligenceService } from './fire-intelligence.service';

@ApiTags('fire-intelligence')
@ApiBearerAuth()
@Controller('api/fire-intelligence')
export class FireIntelligenceController {
  constructor(private readonly fireIntelligenceService: FireIntelligenceService) {}

  @Get('lessons')
  @ApiOperation({ summary: 'List verified Santa Cruz fire case lessons (China Cruz, Wet Chemical, Comerciales 8vo Anillo)' })
  @ApiQuery({ name: 'fireClass', required: false, enum: FireClass })
  @ApiQuery({ name: 'category', required: false, enum: IncidentCategory })
  listLessons(
    @Query('fireClass') fireClass?: FireClass,
    @Query('category') category?: IncidentCategory,
  ) {
    return this.fireIntelligenceService.listLessons(fireClass, category);
  }
}
