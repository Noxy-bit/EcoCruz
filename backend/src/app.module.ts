import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthGuard } from '@app/auth/guards/auth.guard';
import { DatabaseModule } from 'libs/common/database/database.module';
import { CommonModule } from '@app/common';
import { AuthModule } from '@app/auth';
import { ReportsModule } from './reports/reports.module';
import { InstitutionsModule } from './institutions/institutions.module';



@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    AuthModule,
    CommonModule,
    DatabaseModule,
    ReportsModule,
    InstitutionsModule,
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000,
        limit: 3,
      },
    ]),
  ],

  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}