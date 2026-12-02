import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { runExclusive } from '../../shared/infrastructure/advisory-lock';
import { DeliveryService } from './delivery.service';

/** DLV-4: confirms received deliveries 48h after arrival unless disputed. */
@Injectable()
export class DeliveryAutoConfirmJob
  implements OnModuleInit, OnApplicationShutdown
{
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly delivery: DeliveryService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void runExclusive(this.prisma, 'delivery-auto-confirm', () =>
        this.delivery.autoConfirmDue(),
      ).catch(() => undefined);
    }, 60_000);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
