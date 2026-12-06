import { Module } from '@nestjs/common';
import { IncidentsModule } from '../incidents/incidents.module';
import { VisionModule } from '../vision/vision.module';
import { ReportsCompatController } from './reports-compat.controller';

@Module({
  imports: [VisionModule, IncidentsModule],
  controllers: [ReportsCompatController],
})
export class CompatModule {}
