import { Module } from '@nestjs/common';
import { HydrantsController } from './hydrants.controller';
import { HydrantsService } from './hydrants.service';

@Module({
  controllers: [HydrantsController],
  providers: [HydrantsService],
  exports: [HydrantsService],
})
export class HydrantsModule {}
