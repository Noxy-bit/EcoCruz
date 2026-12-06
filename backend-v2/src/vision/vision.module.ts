import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { FireIntelligenceModule } from '../fire-intelligence/fire-intelligence.module';
import { HydrantsModule } from '../hydrants/hydrants.module';
import { IncentivesModule } from '../incentives/incentives.module';
import { LegalModule } from '../legal/legal.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { RoutingModule } from '../routing/routing.module';
import { WindModule } from '../wind/wind.module';
import { GeminiVisionProvider } from './providers/gemini-vision.provider';
import { MockVisionProvider } from './providers/mock-vision.provider';
import { VisionController } from './vision.controller';
import { VisionService } from './vision.service';

@Module({
  imports: [
    OrganizationsModule,
    LegalModule,
    AlertsModule,
    IncentivesModule,
    WindModule,
    HydrantsModule,
    RoutingModule,
    FireIntelligenceModule,
  ],
  controllers: [VisionController],
  providers: [VisionService, GeminiVisionProvider, MockVisionProvider],
  exports: [VisionService],
})
export class VisionModule {}
