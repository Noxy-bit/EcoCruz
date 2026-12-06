import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'trabajador2@agroindustrial.bo' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Carlos Mendoza' })
  @IsString()
  @MinLength(2)
  fullName: string;

  @ApiPropertyOptional({ example: 'EcoCruz2026!', description: 'Defaults to EcoCruz2026! if omitted' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  @ApiProperty({ enum: UserRole, example: UserRole.operator })
  @IsEnum(UserRole)
  role: UserRole;

  @ApiPropertyOptional({ example: 'AGROINDUSTRIAL_OPERATOR' })
  @IsOptional()
  @IsString()
  institutionProfile?: string;

  @ApiPropertyOptional({ description: 'Organization UUID, externalCode, or slug' })
  @IsOptional()
  @IsString()
  organizationId?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Carlos Mendoza Suárez' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  institutionProfile?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  organizationId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;
}
