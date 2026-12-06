import { Module } from '@nestjs/common';
import { IncidentsModule } from '../incidents/incidents.module';
import { VisionModule } from '../vision/vision.module';
import { InstitutionsCompatController } from './institutions-compat.controller';
import { ReportsCompatController } from './reports-compat.controller';
import { ReportsExportService } from './reports-export.service';

@Module({
  imports: [VisionModule, IncidentsModule],
  controllers: [ReportsCompatController, InstitutionsCompatController],
  providers: [ReportsExportService],
})
export class CompatModule {}
