import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from './database/prisma.module';
import { AuthModule } from './features/auth/auth.module';
import { UsersModule } from './features/users/users.module';
import { AuditModule } from './features/audit/audit.module';
import { SettingsModule } from './features/settings/settings.module';
import { NotificationsModule } from './features/notifications/notifications.module';
import { CreditModule } from './features/credit/credit.module';
import { FarmerModule } from './features/farmer/farmer.module';
import { GuaranteesModule } from './features/guarantees/guarantees.module';
import { LedgerModule } from './features/ledger/ledger.module';
import { CommissionsModule } from './features/commissions/commissions.module';
import { PaymentsModule } from './features/payments/payments.module';
import { SettlementsModule } from './features/settlements/settlements.module';
import { ConsignmentModule } from './features/consignment/consignment.module';
import { ReportsModule } from './features/reports/reports.module';
import { MaterialsModule } from './features/materials/materials.module';
import { PricesModule } from './features/prices/prices.module';
import { MediaModule } from './features/media/media.module';
import { OutboxModule } from './features/outbox/outbox.module';
import { ShipmentModule } from './features/shipment/shipment.module';
import { DealsModule } from './features/deals/deals.module';
import { DeliveryModule } from './features/delivery/delivery.module';
import { DisputesModule } from './features/disputes/disputes.module';
import { InvestorsModule } from './features/investors/investors.module';
import { HealthController } from './health.controller';
import { AllExceptionsFilter } from './shared/presentation/filters/all-exceptions';
import { ResponseInterceptor } from './shared/presentation/interceptors/response-format';
import { AuditContextInterceptor } from './shared/presentation/interceptors/audit-context';
import { GuardsModule } from './shared/presentation/guards/guards.module';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module';

@Module({
  imports: [
    PrismaModule,
    InfrastructureModule,
    GuardsModule,
    AuthModule,
    UsersModule,
    AuditModule,
    SettingsModule,
    NotificationsModule,
    CreditModule,
    FarmerModule,
    GuaranteesModule,
    LedgerModule,
    CommissionsModule,
    PaymentsModule,
    SettlementsModule,
    ConsignmentModule,
    ReportsModule,
    MaterialsModule,
    PricesModule,
    MediaModule,
    OutboxModule,
    ShipmentModule,
    DealsModule,
    DeliveryModule,
    DisputesModule,
    InvestorsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditContextInterceptor },
  ],
  exports: [PrismaModule, InfrastructureModule],
})
export class AppModule {}
