import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger';
import { OutboxModule } from '../outbox';
import { SettingsModule } from '../settings';
import { InvestorsController } from './investors.controller';
import { InvestorsService } from './investors.service';

@Module({
  imports: [LedgerModule, OutboxModule, SettingsModule],
  providers: [InvestorsService],
  controllers: [InvestorsController],
  exports: [InvestorsService],
})
export class InvestorsModule {}
