import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUserContext, CurrentUser, Roles } from '../auth/auth.decorators';
import { CreateUserDto, UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('api/users')
@Roles(UserRole.super_admin, UserRole.org_admin, UserRole.hse_supervisor)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users / workers (scoped to organization for non-super_admin)' })
  @ApiQuery({ name: 'organizationId', required: false })
  list(@CurrentUser() user?: AuthUserContext, @Query('organizationId') organizationId?: string) {
    return this.usersService.list(user, organizationId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new user / worker / institutional operator' })
  create(@Body() dto: CreateUserDto, @CurrentUser() user?: AuthUserContext) {
    return this.usersService.create(dto, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update user role, status (active/inactive), organization, or password' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user?: AuthUserContext,
  ) {
    return this.usersService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(UserRole.super_admin, UserRole.org_admin)
  @ApiOperation({ summary: 'Delete a user account' })
  remove(@Param('id') id: string, @CurrentUser() user?: AuthUserContext) {
    return this.usersService.remove(id, user);
  }
}
