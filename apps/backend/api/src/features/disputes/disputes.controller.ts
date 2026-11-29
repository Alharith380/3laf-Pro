import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { DisputesService } from './disputes.service';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ALL = [
  'OWNER',
  'OFFICE_MANAGER',
  'FINANCE_MANAGER',
  'TRADER',
  'CRUSHER',
  'FARMER',
  'MILK_COLLECTOR',
];

const openSchema = z.object({
  dealId: z.string().min(1),
  description: z.string().min(1),
  evidenceIds: z.array(z.string().min(1)).min(1),
});
const reviewSchema = z.object({
  decision: z.enum(['ACCEPT', 'DEDUCT', 'RETURN', 'REJECT']),
  deductCents: z.number().int().nonnegative().default(0),
  note: z.string().optional(),
});
const evidenceSchema = z.object({
  evidenceIds: z.array(z.string().min(1)).min(1),
});
const reopenSchema = z.object({
  reason: z.string().min(1),
  ownerApproved: z.boolean().optional(),
});

@Controller('disputes')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get()
  @Roles(...ALL)
  list(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.disputes.list(
      {
        status,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user,
    );
  }

  @Post()
  @Roles('CRUSHER')
  open(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(openSchema)) body: z.infer<typeof openSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.disputes.open(body, user, idempotencyKey);
  }

  @Get(':id')
  @Roles(...ALL)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.disputes.get(id, user);
  }

  @Post(':id/review')
  @Roles('OFFICE_MANAGER')
  review(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(reviewSchema)) body: z.infer<typeof reviewSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.disputes.review(id, body, user, idempotencyKey);
  }

  @Post(':id/evidence')
  @Roles(...ALL)
  addEvidence(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(evidenceSchema)) body: z.infer<typeof evidenceSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.disputes.addEvidence(id, body.evidenceIds, user, idempotencyKey);
  }

  @Post(':id/reopen-window')
  @Roles('OWNER', 'OFFICE_MANAGER')
  reopenWindow(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(reopenSchema)) body: z.infer<typeof reopenSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.disputes.reopenWindow(id, body, user, idempotencyKey);
  }
}
