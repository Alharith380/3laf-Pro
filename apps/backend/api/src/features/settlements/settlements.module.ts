import { Module } from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { SettlementsController } from './settlements.controller';
import { SettlementScheduleJob } from './settlement-schedule.job';
import { LedgerModule } from '../ledger';
import { SettingsModule } from '../settings';

@Module({
  imports: [LedgerModule, SettingsModule],
  providers: [SettlementsService, SettlementScheduleJob],
  controllers: [SettlementsController],
  exports: [SettlementsService],
})
export class SettlementsModule {}
