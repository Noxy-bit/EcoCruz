import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AlertsModule } from './alerts/alerts.module';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './auth/auth.guard';
import { validateAuthConfig } from './auth/auth-config';
import { CompatModule } from './compat/compat.module';
import { FireIntelligenceModule } from './fire-intelligence/fire-intelligence.module';
import { GisModule } from './gis/gis.module';
import { HydrantsModule } from './hydrants/hydrants.module';
import { IncentivesModule } from './incentives/incentives.module';
import { IncidentsModule } from './incidents/incidents.module';
import { LegalModule } from './legal/legal.module';
import { MetricsModule } from './metrics/metrics.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { PrismaModule } from './prisma/prisma.module';
import { RoutingModule } from './routing/routing.module';
import { SupabaseModule } from './supabase/supabase.module';
import { UsersModule } from './users/users.module';
import { VisionModule } from './vision/vision.module';
import { WindModule } from './wind/wind.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateAuthConfig }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    SupabaseModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    LegalModule,
    AlertsModule,
    IncentivesModule,
    IncidentsModule,
    MetricsModule,
    WindModule,
    HydrantsModule,
    RoutingModule,
    FireIntelligenceModule,
    GisModule,
    VisionModule,
    CompatModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
