import { Module } from '@nestjs/common';
import { IncentivesModule } from '../incentives/incentives.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { IncidentsExportService } from './incidents-export.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

@Module({
  imports: [OrganizationsModule, IncentivesModule],
  controllers: [IncidentsController],
  providers: [IncidentsService, IncidentsExportService],
  exports: [IncidentsService, IncidentsExportService],
})
export class IncidentsModule {}
