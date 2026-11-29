import {
  Global,
  Module,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { PrismaUnitOfWork } from '../../database/unit-of-work';
import { EventBusImpl } from './event-bus.impl';
import { IdempotencyService } from './idempotency.service';
import { OutboxPublisher } from './outbox.publisher';

/**
 * One shared instance of the unit of work, event bus and outbox publisher.
 * Feature handlers subscribe to the same bus instance, and every financial
 * flow writes its event in the same transaction via PrismaUnitOfWork.
 */
@Global()
@Module({
  imports: [PrismaModule],
  providers: [PrismaUnitOfWork, EventBusImpl, OutboxPublisher, IdempotencyService],
  exports: [PrismaUnitOfWork, EventBusImpl, OutboxPublisher, IdempotencyService],
})
export class InfrastructureModule implements OnModuleInit, OnApplicationShutdown {
  constructor(private readonly publisher: OutboxPublisher) {}

  onModuleInit(): void {
    this.publisher.start(1_000);
  }

  onApplicationShutdown(): void {
    this.publisher.stop();
  }
}
