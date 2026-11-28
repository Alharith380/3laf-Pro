import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ShipmentService } from './shipment.service';

/** Polls for shipments that passed their 72-hour listing window. */
@Injectable()
export class ShipmentExpiryJob implements OnModuleInit, OnApplicationShutdown {
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly shipments: ShipmentService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.shipments.expireDue().catch(() => undefined);
    }, 60_000);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
