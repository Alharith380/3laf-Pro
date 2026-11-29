import { Module } from '@nestjs/common';
import { GuaranteesModule } from '../guarantees';
import { LedgerModule } from '../ledger';
import { OutboxModule } from '../outbox';
import { PricesModule } from '../prices';
import { ShipmentModule } from '../shipment';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { CheckoutService } from './checkout.service';
import { CheckoutController } from './checkout.controller';
import { InvoicesService } from './invoices.service';
import { InvoicesController } from './invoices.controller';
import { PAYMENT_GATEWAY } from './payment-gateway.port';
import { StripePaymentGateway } from './stripe-payment-gateway';

@Module({
  imports: [GuaranteesModule, LedgerModule, OutboxModule, PricesModule, ShipmentModule],
  providers: [
    PaymentsService,
    CheckoutService,
    InvoicesService,
    { provide: PAYMENT_GATEWAY, useClass: StripePaymentGateway },
  ],
  controllers: [PaymentsController, CheckoutController, InvoicesController],
  exports: [PaymentsService, CheckoutService, InvoicesService],
})
export class PaymentsModule {}
