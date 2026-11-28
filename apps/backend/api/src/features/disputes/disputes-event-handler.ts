import { Injectable, OnModuleInit } from '@nestjs/common';
import { EVENTS } from '../../shared/domain/constants';
import { EventBusImpl } from '../../shared/infrastructure/event-bus.impl';
import { DisputesService } from './disputes.service';

/**
 * DLV-3/DSP-1: an outbox `weight.mismatch` opens a dispute automatically.
 * The event bus dedupes by processedEventId, so a replay never opens twice.
 */
@Injectable()
export class DisputesEventHandler implements OnModuleInit {
  constructor(
    private readonly bus: EventBusImpl,
    private readonly disputes: DisputesService,
  ) {}

  onModuleInit(): void {
    this.bus.subscribe(EVENTS.weightMismatch, 'disputes.auto-open', (event) =>
      this.disputes.openFromWeightMismatch(event.payload),
    );
  }
}
