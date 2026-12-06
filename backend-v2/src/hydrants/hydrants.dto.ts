import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HydrantOperationalStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';

const toNumber = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? value : n;
};

export class NearbyHydrantsQueryDto {
  @ApiProperty({ example: -17.7834 })
  @Transform(toNumber)
  @IsNumber()
  lat: number;

  @ApiProperty({ example: -63.1821 })
  @Transform(toNumber)
  @IsNumber()
  lon: number;

  @ApiPropertyOptional({ example: 1500, default: 1500 })
  @IsOptional()
  @Transform(toNumber)
  @IsNumber()
  radius_m?: number;
}

export class UpdateHydrantStatusDto {
  @ApiProperty({ enum: HydrantOperationalStatus, example: HydrantOperationalStatus.damaged })
  @IsEnum(HydrantOperationalStatus)
  operational_status: HydrantOperationalStatus;

  @ApiPropertyOptional({ example: 'bomberos' })
  @IsOptional()
  @IsString()
  verified_by_role?: string;

  @ApiPropertyOptional({ example: 'Hidrante sin presión y válvula trabada en 3er Anillo.' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ example: 'https://ecocruz.local/evidences/hydrant-fail.jpg' })
  @IsOptional()
  @IsString()
  photo_url?: string;

  @ApiPropertyOptional({ description: 'Optional organization ID/code to attach auto-ticket & incentives' })
  @IsOptional()
  @IsString()
  organization_id?: string;
}
