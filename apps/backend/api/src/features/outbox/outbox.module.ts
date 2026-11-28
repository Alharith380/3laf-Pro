import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications';
import { OutboxWriterImpl } from './outbox-writer.impl';
import { OutboxEventHandlers } from './outbox-event-handlers';

@Module({
  imports: [NotificationsModule],
  providers: [OutboxWriterImpl, OutboxEventHandlers],
  exports: [OutboxWriterImpl],
})
export class OutboxModule {}
