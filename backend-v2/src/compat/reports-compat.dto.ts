import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import type { ExportFormat, ExportPeriod } from './reports-export.service';

export const FIRE_CLASSES = ['A', 'B', 'C', 'D', 'K'];
export const REPORT_SECTIONS = ['basura', 'incendio', 'desague'] as const;
export const IMAGE_BASE64_PATTERN = /^(?:data:image\/(?:jpeg|png|webp);base64,)?[A-Za-z0-9+/]+={0,2}$/i;
export const MAX_IMAGE_BASE64_LENGTH = Math.ceil((10 * 1024 * 1024) / 3) * 4 + 32;

export const toCoordinate = ({ value }: { value: unknown }) => {
  if (typeof value === 'string' && /^[-+]?\d+(?:\.\d+)?$/.test(value.trim())) return Number(value);
  return value;
};
const fireClass = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toUpperCase() : value;

export class LegacyCreateReportDto {
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsString() @IsNotEmpty() @MaxLength(MAX_IMAGE_BASE64_LENGTH) @Matches(IMAGE_BASE64_PATTERN) image: string;
  @Transform(toCoordinate) @IsNumber() @Min(-90) @Max(90) latitude: number;
  @Transform(toCoordinate) @IsNumber() @Min(-180) @Max(180) longitude: number;
  @IsOptional() @IsString() @MaxLength(254) reported_by_label?: string;
  @IsOptional() @IsString() @MaxLength(254) reportedBy?: string;
  @IsOptional() @Transform(fireClass) @IsIn(FIRE_CLASSES) fireClass?: string;
  @IsOptional() @Transform(fireClass) @IsIn(FIRE_CLASSES) fire_class?: string;
}

export type LegacyStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';
export class LegacyUpdateStatusDto {
  @IsIn(['PENDING', 'IN_PROGRESS', 'RESOLVED']) status: LegacyStatus;
}

export class LegacyExportQueryDto {
  @IsIn(['daily', 'weekly', 'monthly', 'yearly']) period: ExportPeriod;
  @IsIn(['xlsx', 'pdf']) format: ExportFormat;
}
