import { Module } from '@nestjs/common';
import { WindService } from './wind.service';

@Module({
  providers: [WindService],
  exports: [WindService],
})
export class WindModule {}
