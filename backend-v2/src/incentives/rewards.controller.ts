import { ArrayUnique, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUrl, IsUUID, Length, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { RedemptionStatus, RewardCategory, UserRole } from '@prisma/client';
import { AuthUserContext, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { RewardsService } from './rewards.service';

class SaveRewardDto {
  @IsString() @Length(1, 100) name: string;
  @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(500) photoUrl?: string;
  @IsEnum(RewardCategory) category: RewardCategory;
  @IsInt() @Min(1) @Max(1_000_000) pointsCost: number;
  @IsBoolean() active: boolean;
}

class CreateRewardDto extends SaveRewardDto {
  @IsInt() @Min(0) @Max(1_000_000) stock: number;
}

class EditRewardDto extends SaveRewardDto {
  @ValidateIf(o => o.stock !== undefined || o.expectedStock !== undefined) @IsInt() @Min(0) @Max(1_000_000) stock?: number;
  @ValidateIf(o => o.stock !== undefined || o.expectedStock !== undefined) @IsInt() @Min(0) @Max(2_147_483_647) expectedStock?: number;
}

class PreferencesDto {
  @IsArray() @ArrayUnique() @IsEnum(RewardCategory, { each: true }) categories: RewardCategory[];
}

class RedeemDto {
  @IsUUID() rewardId: string;
  @IsUUID() requestId: string;
}

class DecideDto {
  @IsIn([RedemptionStatus.approved, RedemptionStatus.rejected, RedemptionStatus.delivered])
  status: RedemptionStatus;
}

@Controller('api/rewards')
export class RewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Public() @Get('catalog')
  catalog() { return this.rewards.catalog(); }

  @Public() @Get('leaderboard')
  leaderboard() { return this.rewards.leaderboard(); }

  @Get('me')
  own(@CurrentUser() user?: AuthUserContext) { return this.rewards.own(user); }

  @Put('me/preferences')
  preferences(@Body() body: PreferencesDto, @CurrentUser() user?: AuthUserContext) {
    return this.rewards.preferences(user, body.categories);
  }

  @Post('redemptions')
  redeem(@Body() body: RedeemDto, @CurrentUser() user?: AuthUserContext) {
    return this.rewards.redeem(user, body.rewardId, body.requestId);
  }

  private requireAdmin(user?: AuthUserContext) {
    if (user?.role !== UserRole.super_admin || !user.userId || user.isDemo) throw new ForbiddenException();
  }

  @Roles(UserRole.super_admin) @Post('catalog')
  add(@Body() body: CreateRewardDto, @CurrentUser() user?: AuthUserContext) {
    this.requireAdmin(user);
    return this.rewards.saveCatalog(body);
  }

  @Roles(UserRole.super_admin) @Put('catalog/:id')
  edit(@Param('id', ParseUUIDPipe) id: string, @Body() body: EditRewardDto, @CurrentUser() user?: AuthUserContext) {
    this.requireAdmin(user);
    return this.rewards.saveCatalog(body, id);
  }

  @Roles(UserRole.super_admin) @Get('redemptions')
  queue(@CurrentUser() user?: AuthUserContext) {
    this.requireAdmin(user);
    return this.rewards.queue();
  }

  @Roles(UserRole.super_admin) @Patch('redemptions/:id')
  decide(@Param('id', ParseUUIDPipe) id: string, @Body() body: DecideDto, @CurrentUser() user?: AuthUserContext) {
    this.requireAdmin(user);
    return this.rewards.decide(id, body.status);
  }
}
