import { ApiPropertyOptional } from '@nestjs/swagger';
import { EcoCruzModule } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { FIRE_CLASSES, IMAGE_BASE64_PATTERN, MAX_IMAGE_BASE64_LENGTH, toCoordinate } from '../compat/reports-compat.dto';

const toOptionalNumber = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === '') return undefined;
  return toCoordinate({ value });
};

export class AnalyzeVisionDto {
  @ApiPropertyOptional({ description: 'Organization UUID, externalCode (e.g. ORG-AGRO-01), or slug' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  organization_id?: string;

  @ApiPropertyOptional({ description: 'CamelCase alias for organization_id' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  organizationId?: string;

  @ApiPropertyOptional({ description: 'Zone UUID or externalCode (e.g. Z-AGRO-01)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  zone_id?: string;

  @ApiPropertyOptional({ description: 'CamelCase alias for zone_id' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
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
  @MaxLength(100)
  demo_scenario?: string;

  @ApiPropertyOptional({ description: 'Base64 encoded image or data URL from live webcam frame' })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_IMAGE_BASE64_LENGTH)
  @Matches(IMAGE_BASE64_PATTERN)
  image_base64?: string;

  @ApiPropertyOptional({ description: 'CamelCase alias for image_base64' })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_IMAGE_BASE64_LENGTH)
  @Matches(IMAGE_BASE64_PATTERN)
  imageBase64?: string;

  @ApiPropertyOptional({ example: -17.7834 })
  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  @Min(-90) @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: -63.1521 })
  @IsOptional()
  @Transform(toOptionalNumber)
  @IsNumber()
  @Min(-180) @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 'Humo denso en tablero eléctrico cerca de tambores de aceite' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 'webcam', default: 'webcam' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  source?: string;

  @ApiPropertyOptional({ example: 'Cámara Web Laptop - Demo Live' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  reported_by_label?: string;

  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D', 'K'], description: 'Optional NFPA 10 / SIPPCI fire class override' })
  @IsOptional()
  @IsIn(FIRE_CLASSES)
  fireClass?: string;

  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D', 'K'], description: 'Snake_case alias for fireClass' })
  @IsOptional()
  @IsIn(FIRE_CLASSES)
  fire_class?: string;
}
