import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { CheckoutService } from './checkout.service';
import { JwtAuthGuard, AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { Public } from '../../shared/presentation/decorators/public';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const createSchema = z.object({ shipmentId: z.string().min(1) });

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

/** Roles that may buy a shipment through card checkout. */
const BUYERS = ['FARMER', 'TRADER', 'INVESTOR', 'CRUSHER'];

@Controller('payments/checkout')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  /** POST /payments/checkout — returns the Stripe redirect URL. */
  @Post()
  @Roles(...BUYERS)
  create(
    @Body(new ValidationPipe(createSchema)) body: { shipmentId: string },
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.checkout.createSession(body, user, idempotencyKey);
  }

  /** GET /payments/checkout/:id — poll the outcome after coming back. */
  @Get(':id')
  @Roles(...BUYERS, ...ADMIN)
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.checkout.getSession(id, user);
  }

  /**
   * POST /payments/checkout/webhook — public, because Stripe calls it without
   * a JWT. Authenticity comes from the signature, verified against the raw body.
   */
  @Post('webhook')
  @Public()
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') stripeSignature?: string,
    @Headers('x-webhook-signature') webhookSignature?: string,
  ) {
    return this.checkout.handleWebhook(
      req.rawBody,
      stripeSignature ?? webhookSignature,
    );
  }
}
