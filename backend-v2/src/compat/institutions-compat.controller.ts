import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { randomBytes } from 'crypto';
import { AuthUserContext, CurrentUser, Roles } from '../auth/auth.decorators';
import { hashPassword } from '../auth/password.util';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseService } from '../supabase/supabase.service';
import { resolveCompatibilityOrganization } from './intake-organization';

export type LegacyInstitutionRole = 'BOMBEROS' | 'COOPERATIVA_AGUA' | 'COOPERATIVA_RESIDUOS';

const LEGACY_ROLE_TO_PROFILE: Record<LegacyInstitutionRole, string> = {
  BOMBEROS: 'BOMBEROS',
  COOPERATIVA_AGUA: 'SAGUAPAC',
  COOPERATIVA_RESIDUOS: 'EMACRUZ',
};

const PROFILE_TO_LEGACY_ROLE: Record<string, LegacyInstitutionRole> = {
  BOMBEROS: 'BOMBEROS',
  SAGUAPAC: 'COOPERATIVA_AGUA',
  COOPERATIVA_AGUA: 'COOPERATIVA_AGUA',
  EMACRUZ: 'COOPERATIVA_RESIDUOS',
  COOPERATIVA_RESIDUOS: 'COOPERATIVA_RESIDUOS',
};

class CreateInstitutionCompatDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsIn(['BOMBEROS', 'COOPERATIVA_AGUA', 'COOPERATIVA_RESIDUOS'])
  role: LegacyInstitutionRole;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

@ApiTags('compat-volumedweb-institutions')
@ApiBearerAuth()
@Roles(UserRole.super_admin, UserRole.org_admin)
@Controller('institutions')
export class InstitutionsCompatController {
  private readonly logger = new Logger(InstitutionsCompatController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly supabaseService: SupabaseService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Compatibility list of institutional accounts for admin panel' })
  async list() {
    const users = await this.prisma.user.findMany({
      where: {
        role: UserRole.hse_supervisor,
        institutionProfile: {
          in: ['BOMBEROS', 'SAGUAPAC', 'EMACRUZ', 'COOPERATIVA_AGUA', 'COOPERATIVA_RESIDUOS'],
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => this.toInstitutionResponse(u));
  }

  @Post()
  @ApiOperation({ summary: 'Compatibility endpoint to provision institutional accounts (Bomberos, SAGUAPAC, EMACRUZ)' })
  async create(@Body() dto: CreateInstitutionCompatDto, @CurrentUser() actor?: AuthUserContext) {
    if (!actor?.userId || actor.isDemo || ![UserRole.super_admin, UserRole.org_admin].some(role => role === actor.role)) {
      throw new ForbiddenException('Se requiere un administrador real');
    }
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`Ya existe una cuenta institucional con el correo '${email}'`);
    }
    const organization = actor.organizationId
      ? await this.prisma.organization.findFirst({ where: { id: actor.organizationId, isActive: true } })
      : actor.role === UserRole.super_admin ? await resolveCompatibilityOrganization(this.prisma) : null;
    if (!organization) throw new ForbiddenException('La cuenta necesita una organización activa');

    const tempPassword = dto.password || randomBytes(6).toString('base64url');
    const institutionProfile = LEGACY_ROLE_TO_PROFILE[dto.role];

    let supabaseUserId: string | undefined;
    if (this.supabaseService.hasServiceRoleKey()) {
      const client = this.supabaseService.getClient();
      const { data, error } = await client!.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          full_name: dto.name.trim(),
          role: dto.role,
          institution_profile: institutionProfile,
        },
      });
      if (error) {
        if (error.message.toLowerCase().includes('already')) {
          throw new ConflictException(error.message);
        }
        this.logger.warn(`Supabase auth.admin.createUser skipped/failed (${error.message}); using local auth record.`);
      } else if (data?.user?.id) {
        supabaseUserId = data.user.id;
      }
    }

    const created = await this.prisma.user.create({
      data: {
        ...(supabaseUserId ? { id: supabaseUserId } : {}),
        email,
        fullName: dto.name.trim(),
        passwordHash: hashPassword(tempPassword),
        role: UserRole.hse_supervisor,
        organizationId: organization.id,
        institutionProfile,
        isActive: true,
      },
    });

    return {
      ...this.toInstitutionResponse(created),
      temporaryPassword: dto.password ? undefined : tempPassword,
    };
  }

  @Patch(':id/deactivate')
  @ApiOperation({ summary: 'Deactivate an institutional account' })
  async deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.setActive(id, false);
  }

  @Patch(':id/activate')
  @ApiOperation({ summary: 'Reactivate an institutional account' })
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    return this.setActive(id, true);
  }

  private async setActive(id: string, active: boolean) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Cuenta institucional '${id}' no encontrada`);
    }

    if (this.supabaseService.hasServiceRoleKey()) {
      const client = this.supabaseService.getClient();
      const { error } = await client!.auth.admin.updateUserById(id, {
        ban_duration: active ? 'none' : '876000h',
      });
      if (error) {
        this.logger.warn(`Supabase auth.admin.updateUserById skipped for '${id}': ${error.message}`);
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: active },
    });

    return this.toInstitutionResponse(updated);
  }

  private toInstitutionResponse(user: {
    id: string;
    fullName: string | null;
    email: string;
    institutionProfile: string | null;
    isActive: boolean;
    createdAt: Date;
  }) {
    const profileKey = (user.institutionProfile ?? '').toUpperCase();
    return {
      id: user.id,
      name: user.fullName ?? user.email,
      email: user.email,
      role: PROFILE_TO_LEGACY_ROLE[profileKey] ?? 'COOPERATIVA_RESIDUOS',
      institutionProfile: user.institutionProfile,
      active: user.isActive,
      created_at: user.createdAt,
    };
  }
}
