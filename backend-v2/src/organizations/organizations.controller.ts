import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUserContext, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { CreateOrganizationDto, CreateZoneDto } from './organizations.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('api/organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all active multi-tenant organizations with their zones' })
  findAll() {
    return this.organizationsService.findAll();
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get organization by UUID, externalCode, or slug' })
  findOne(@Param('id') id: string) {
    return this.organizationsService.resolveOrganization(id);
  }

  @Roles(UserRole.super_admin)
  @Post()
  @ApiOperation({ summary: 'Create a new organization (industry, municipality, university, school, private_company)' })
  create(@Body() dto: CreateOrganizationDto) {
    return this.organizationsService.create(dto);
  }

  @Public()
  @Get(':id/zones')
  @ApiOperation({ summary: 'List zones for an organization' })
  listZones(@Param('id') id: string) {
    return this.organizationsService.listZones(id);
  }

  @Roles(UserRole.super_admin, UserRole.org_admin)
  @Post(':id/zones')
  @ApiOperation({ summary: 'Add a monitored zone to an organization' })
  createZone(@Param('id') id: string, @Body() dto: CreateZoneDto, @CurrentUser() user?: AuthUserContext) {
    return this.organizationsService.createZone(id, dto, user);
  }
}
