import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger';
import { MediaModule } from '../media';
import { OutboxModule } from '../outbox';
import { SettingsModule } from '../settings';
import { DisputesController } from './disputes.controller';
import { DisputesEventHandler } from './disputes-event-handler';
import { DisputesService } from './disputes.service';

@Module({
  imports: [LedgerModule, MediaModule, OutboxModule, SettingsModule],
  providers: [DisputesService, DisputesEventHandler],
  controllers: [DisputesController],
  exports: [DisputesService],
})
export class DisputesModule {}
