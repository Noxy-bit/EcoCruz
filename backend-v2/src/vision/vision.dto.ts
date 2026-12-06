import { ApiPropertyOptional } from '@nestjs/swagger';
import { EcoCruzModule } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';

const toOptionalNumber = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  return Number.isNaN(num) ? value : num;
};

export class AnalyzeVisionDto {
  @ApiPropertyOptional({ description: 'Organization UUID, externalCode (e.g. ORG-AGRO-01), or slug' })
  @IsOptional()
  @IsString()
  organization_id?: string;

  @ApiPropertyOptional({ description: 'CamelCase alias for organization_id' })
  @IsOptional()
  @IsString()
  organizationId?: string;

  @ApiPropertyOptional({ description: 'Zone UUID or externalCode (e.g. Z-AGRO-01)' })
  @IsOptional()
  @IsString()
  zone_id?: string;

  @ApiPropertyOptional({ description: 'CamelCase alias for zone_id' })
  @IsOptional()
  @IsString()
  zoneId?: string;

  @ApiPropertyOptional({ enum: EcoCruzModule, description: 'Optional EcoCruz vertical hint' })
  @IsOptional()
  @IsEnum(EcoCruzModule)
  module?: EcoCruzModule;

  @ApiPropertyOptional({
    description: 'Optional deterministic mock scenario: fire_industrial_oil | waste_critical | sewer_hydrant_fail',
    example: 'fire_industrial_oil',
  })
  @IsOptional()
  @IsString()
  demo_scenario?: string;

  @ApiPropertyOptional({ description: 'Base64 encoded image or data URL from live webcam frame' })
  @IsOptional()
  @IsString()
  image_base64?: string;

  @ApiPropertyOptional({ description: 'CamelCase alias for image_base64' })
  @IsOptional()
  @IsString()
  imageBase64?: string;

  @ApiPropertyOptional({ example: -17.7834 })
  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: -63.1521 })
  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 'Humo denso en tablero eléctrico cerca de tambores de aceite' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'webcam', default: 'webcam' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ example: 'Cámara Web Laptop - Demo Live' })
  @IsOptional()
  @IsString()
  reported_by_label?: string;

  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D', 'K'], description: 'Optional NFPA 10 / SIPPCI fire class override' })
  @IsOptional()
  @IsString()
  fireClass?: string;

  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D', 'K'], description: 'Snake_case alias for fireClass' })
  @IsOptional()
  @IsString()
  fire_class?: string;
}
