import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Role } from '@prisma/client';
import { Roles } from '@app/auth/decorators/auth.decorator';
import { InstitutionsService, INSTITUTION_ONLY } from './institutions.service';

class CreateInstitutionDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsEmail() email: string;
  @IsIn(INSTITUTION_ONLY) role: Role;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(72) password?: string;
}

/** Solo el administrador de la plataforma crea y da de baja instituciones. */
@Controller('institutions')
@Roles(Role.ADMIN)
export class InstitutionsController {
  constructor(private svc: InstitutionsService) {}

  @Get() list() { return this.svc.list(); }
  @Post() create(@Body() dto: CreateInstitutionDto) { return this.svc.create(dto); }
  @Patch(':id/deactivate') deactivate(@Param('id', ParseUUIDPipe) id: string) { return this.svc.setActive(id, false); }
  @Patch(':id/activate') activate(@Param('id', ParseUUIDPipe) id: string) { return this.svc.setActive(id, true); }
}
