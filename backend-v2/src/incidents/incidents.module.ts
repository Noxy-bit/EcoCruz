import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { IncidentsExportService } from './incidents-export.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [IncidentsController],
  providers: [IncidentsService, IncidentsExportService],
  exports: [IncidentsService, IncidentsExportService],
})
export class IncidentsModule {}
