import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { IncentivesController } from './incentives.controller';
import { IncentivesService } from './incentives.service';
import { RewardsService } from './rewards.service';
import { RewardsController } from './rewards.controller';

@Module({
  imports: [OrganizationsModule],
  controllers: [IncentivesController, RewardsController],
  providers: [IncentivesService, RewardsService],
  exports: [IncentivesService, RewardsService],
})
export class IncentivesModule {}
