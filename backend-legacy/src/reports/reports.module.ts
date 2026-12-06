import { Module } from '@nestjs/common';
import { ExportService } from './export.service';
import { GeminiService } from './gemini.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { StorageService } from './storage.service';

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, ExportService, GeminiService, StorageService],
})
export class ReportsModule {}
