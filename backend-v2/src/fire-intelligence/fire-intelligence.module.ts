import { Module } from '@nestjs/common';
import { FireIntelligenceController } from './fire-intelligence.controller';
import { FireIntelligenceService } from './fire-intelligence.service';

@Module({
  controllers: [FireIntelligenceController],
  providers: [FireIntelligenceService],
  exports: [FireIntelligenceService],
})
export class FireIntelligenceModule {}
