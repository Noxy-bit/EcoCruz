import { Body, Controller, Get, Header, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { AuthUserContext, CurrentUser, Public } from './auth.decorators';
import { AuthService } from './auth.service';

export class LoginDto {
  @ApiProperty({ example: 'admin@ecocruz.bo' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'EcoCruz2026!' })
  @IsString()
  @MinLength(4)
  password: string;
}

@ApiTags('auth')
@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Authenticate with email and password and receive a signed JWT + role permissions' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile, organization, and role permissions' })
  getMe(@CurrentUser() user?: AuthUserContext) {
    return this.authService.getMe(user);
  }

  @ApiBearerAuth()
  @Header('Cache-Control', 'no-store')
  @Post('account-deletion')
  requestAccountDeletion(@CurrentUser() user?: AuthUserContext) {
    return this.authService.requestAccountDeletion(user);
  }
}
