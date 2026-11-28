import { Module } from '@nestjs/common';
import { GuaranteesService } from './guarantees.service';
import { GuaranteesController } from './guarantees.controller';

@Module({
  providers: [GuaranteesService],
  controllers: [GuaranteesController],
  exports: [GuaranteesService],
})
export class GuaranteesModule {}
