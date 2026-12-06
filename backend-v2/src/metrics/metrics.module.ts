import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [MetricsController],
  providers: [MetricsService],
})
export class MetricsModule {}
