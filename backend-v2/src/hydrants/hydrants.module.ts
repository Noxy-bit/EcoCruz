import { Module } from '@nestjs/common';
import { IncentivesModule } from '../incentives/incentives.module';
import { HydrantsController } from './hydrants.controller';
import { HydrantsService } from './hydrants.service';

@Module({
  imports: [IncentivesModule],
  controllers: [HydrantsController],
  providers: [HydrantsService],
  exports: [HydrantsService],
})
export class HydrantsModule {}
