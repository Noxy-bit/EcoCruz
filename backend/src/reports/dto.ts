import { IsBoolean, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateReportDto {
  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  /** Foto en data URL (data:image/jpeg;base64,...) */
  @IsString()
  image: string;

  @Type(() => Number) @IsNumber() @IsLatitude()
  latitude: number;

  @Type(() => Number) @IsNumber() @IsLongitude()
  longitude: number;
}
