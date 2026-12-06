import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './auth/auth.decorators';
import { PrismaService } from './prisma/prisma.service';
import { SupabaseService } from './supabase/supabase.service';

@ApiTags('health')
@Controller()
export class AppController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabaseService: SupabaseService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Service banner' })
  getRoot() {
    return {
      service: 'EcoCruz Backend API',
      team: 'CambaTech 4.0 — Hackathon IEEE UPB 4.0',
      docs: '/api/docs',
      health: '/api/health',
    };
  }

  @Public()
  @Get('api/health')
  @ApiOperation({ summary: 'Check database, Supabase Storage, and Vision provider readiness' })
  async getHealth() {
    let dbConnected = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    return {
      status: dbConnected ? 'ok' : 'degraded',
      database: dbConnected ? 'connected' : 'disconnected',
      supabaseStorage: this.supabaseService.isReady() ? 'configured' : 'fallback',
      visionProvider: this.configService.get<string>('VISION_PROVIDER') || 'gemini',
      demoBypassAuth: this.configService.get<string>('DEMO_BYPASS_AUTH') === 'true',
      timestamp: new Date().toISOString(),
    };
  }
}
