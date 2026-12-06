import { Global, Module } from '@nestjs/common';
import { CommonService } from './common.service';
import { UserModule } from '../modules/user/user.module';
import { DatabaseModule } from '../database/database.module';
import { AppLoggerService } from './appLogger/appLogger.service';

@Global()
@Module({
  imports: [DatabaseModule, UserModule],
  providers: [CommonService,AppLoggerService],
  exports: [CommonService, DatabaseModule, UserModule,AppLoggerService],
})
export class CommonModule {}
