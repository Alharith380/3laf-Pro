import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { buildMeta, PageMeta } from '../../shared/presentation/dto/pagination-query';
import { pageOf, skipOf } from '../../shared/application/pagination';

interface Caller {
  id: string;
  role: string;
}

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const INVOICE_STATUSES = ['ISSUED', 'PAID', 'VOID'] as const;

/**
 * Sales invoices (farmer purchase payments).
 * One immutable invoice per Deal, issued by the Stripe webhook when the card
 * payment confirms. Read-only here — issuing happens in CheckoutService.
 */
@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: { partyId?: string; status?: string; page?: number; limit?: number },
    caller: Caller,
  ): Promise<{ data: Record<string, unknown>[]; meta: PageMeta }> {
    const page = pageOf(query.page ?? 1, query.limit ?? 20);
    if (query.status && !(INVOICE_STATUSES as readonly string[]).includes(query.status)) {
      throw new DomainError('VALIDATION_ERROR', 'قيمة status غير صالحة', [{ path: 'status' }]);
    }
    // Anyone may only read their own invoices; administration may scope.
    const partyId = ADMIN.includes(caller.role) ? query.partyId : caller.id;
    const where = {
      ...(partyId ? { partyId } : {}),
      ...(query.status ? { status: query.status as never } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        orderBy: { issuedAt: 'desc' },
        skip: skipOf(page),
        take: page.limit,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.view(row)),
      meta: buildMeta(page.page, page.limit, total),
    };
  }

  async getById(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const row = await this.prisma.invoice.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'الفاتورة غير موجودة');
    if (row.partyId !== caller.id && !ADMIN.includes(caller.role)) {
      throw new DomainError('FORBIDDEN', 'الفاتورة لا تخصك');
    }
    return this.view(row, true);
  }

  private view(
    row: {
      id: string;
      number: string;
      dealId: string;
      partyId: string;
      amountCents: bigint;
      currency: string;
      status: string;
      issuedAt: Date;
      paidAt: Date | null;
      paymentId: string | null;
      lineItems: unknown;
    },
    detailed = false,
  ): Record<string, unknown> {
    const base: Record<string, unknown> = {
      id: row.id,
      number: row.number,
      dealId: row.dealId,
      amountCents: row.amountCents,
      currency: row.currency,
      status: row.status,
      issuedAt: row.issuedAt,
      paidAt: row.paidAt,
    };
    if (detailed) {
      base.partyId = row.partyId;
      base.paymentId = row.paymentId;
      base.lineItems = row.lineItems;
    }
    return base;
  }
}
