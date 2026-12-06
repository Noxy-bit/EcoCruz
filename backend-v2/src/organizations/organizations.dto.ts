import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IncidentSeverity, OrganizationType } from '@prisma/client';
import { IsEnum, IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Industria Química del Oriente S.A.' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'industria-quimica-oriente' })
  @IsString()
  slug: string;

  @ApiProperty({ enum: OrganizationType, example: OrganizationType.industry })
  @IsEnum(OrganizationType)
  type: OrganizationType;

  @ApiPropertyOptional({ example: 'ORG-IND-05' })
  @IsOptional()
  @IsString()
  externalCode?: string;

  @ApiPropertyOptional({ example: 'Santa Cruz de la Sierra' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Parque Industrial PI-5' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: -17.7834 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: -63.1521 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  alertThresholds?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  normativeRules?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  incentiveScheme?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  webhookConfig?: Record<string, any>;
}

export class CreateZoneDto {
  @ApiProperty({ example: 'Z-IND-01' })
  @IsString()
  externalCode: string;

  @ApiProperty({ example: 'Planta de Solventes' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'warehouse' })
  @IsOptional()
  @IsString()
  zoneType?: string;

  @ApiPropertyOptional({ enum: IncidentSeverity, default: IncidentSeverity.medium })
  @IsOptional()
  @IsEnum(IncidentSeverity)
  riskLevel?: IncidentSeverity;

  @ApiPropertyOptional({ example: -17.7834 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: -63.1521 })
  @IsOptional()
  @IsNumber()
  longitude?: number;
}
