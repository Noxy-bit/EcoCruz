import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EcoCruzModule, IncidentCategory, IncidentSeverity, IncidentStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ListIncidentsQueryDto {
  @ApiPropertyOptional({ description: 'Organization UUID, externalCode, or slug' })
  @IsOptional()
  @IsString()
  organizationId?: string;

  @ApiPropertyOptional({ enum: EcoCruzModule })
  @IsOptional()
  @IsEnum(EcoCruzModule)
  module?: EcoCruzModule;

  @ApiPropertyOptional({ description: 'Zone UUID' })
  @IsOptional()
  @IsString()
  zoneId?: string;

  @ApiPropertyOptional({ enum: IncidentStatus })
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

  @ApiPropertyOptional({ enum: IncidentSeverity })
  @IsOptional()
  @IsEnum(IncidentSeverity)
  severity?: IncidentSeverity;

  @ApiPropertyOptional({ enum: IncidentCategory })
  @IsOptional()
  @IsEnum(IncidentCategory)
  category?: IncidentCategory;

  @ApiPropertyOptional({ description: 'Assigned operator user UUID' })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @ApiPropertyOptional({ default: '50' })
  @IsOptional()
  @IsString()
  limit?: string;
}

export class ExportGeoJsonQueryDto {
  @ApiPropertyOptional({ description: 'Organization UUID, externalCode, or slug' })
  @IsOptional()
  @IsString()
  organizationId?: string;

  @ApiPropertyOptional({ enum: EcoCruzModule })
  @IsOptional()
  @IsEnum(EcoCruzModule)
  module?: EcoCruzModule;
}

export class UpdateIncidentDescriptionDto {
  @IsString()
  @MaxLength(500)
  description: string;
}

export class UpdateIncidentStatusDto {
  @ApiProperty({ enum: IncidentStatus, example: IncidentStatus.in_progress })
  @IsEnum(IncidentStatus)
  status: IncidentStatus;

  @ApiPropertyOptional({ description: 'Assignee user UUID' })
  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @ApiPropertyOptional({ example: 'Hazardous drums relocated to containment warehouse.' })
  @IsOptional()
  @IsString()
  closureNotes?: string;
}
