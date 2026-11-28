import { Module } from '@nestjs/common';
import { MaterialsModule } from '../materials';
import { OutboxModule } from '../outbox';
import { PricesService } from './prices.service';
import { PricesController } from './prices.controller';

@Module({
  imports: [MaterialsModule, OutboxModule],
  providers: [PricesService],
  controllers: [PricesController],
  exports: [PricesService],
})
export class PricesModule {}
