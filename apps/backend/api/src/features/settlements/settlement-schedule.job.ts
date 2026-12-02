import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { runExclusive } from '../../shared/infrastructure/advisory-lock';
import { SettlementsService } from './settlements.service';

/** Runs the settlement schedule on a fixed interval, once across all instances. */
@Injectable()
export class SettlementScheduleJob
  implements OnModuleInit, OnApplicationShutdown
{
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settlements: SettlementsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void runExclusive(this.prisma, 'settlement-schedule', () =>
        this.settlements.runSchedule(),
      ).catch(() => undefined);
    }, 60_000);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
