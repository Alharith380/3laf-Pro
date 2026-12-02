import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { serveLocalUploads } from '../src/features/media/media-static';
import { config } from '../src/shared/infrastructure/config';
import { OutboxPublisher } from '../src/shared/infrastructure/outbox.publisher';
import { DealsService } from '../src/features/deals';
import { DeliveryService } from '../src/features/delivery';
import { DisputesService } from '../src/features/disputes';
import { ShipmentService } from '../src/features/shipment';

export interface TestCaller {
  id: string;
  role: string;
}

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  publisher: OutboxPublisher;
  shipments: ShipmentService;
  deals: DealsService;
  delivery: DeliveryService;
  disputes: DisputesService;
  fixture: {
    materialId: string;
    gradeId: string;
    trader: TestCaller;
    crusher: TestCaller;
    office: TestCaller;
    owner: TestCaller;
  };
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
  app.useBodyParser('json', { limit: config.requestBodyLimitBytes });
  app.setGlobalPrefix(config.basePath);
  serveLocalUploads(app);
  // Same X-Request-Id middleware as main.ts, so HTTP-level tests see the
  // production contract (including on error responses).
  app.use((req: any, res: any, next: any) => {
    const id = req.headers['x-request-id'] ?? randomUUID();
    req.headers['x-request-id'] = id;
    res.setHeader('X-Request-Id', id);
    next();
  });
  await app.init();
  const publisher = app.get(OutboxPublisher);
  publisher.stop(); // drive the outbox explicitly with tick() in the tests
  return {
    app,
    publisher,
    prisma: app.get(PrismaService),
    shipments: app.get(ShipmentService),
    deals: app.get(DealsService),
    delivery: app.get(DeliveryService),
    disputes: app.get(DisputesService),
    fixture: {
      materialId: '',
      gradeId: '',
      trader: { id: '', role: 'TRADER' },
      crusher: { id: '', role: 'CRUSHER' },
      office: { id: '', role: 'OFFICE_MANAGER' },
      owner: { id: '', role: 'OWNER' },
    },
  };
}

const TABLES = [
  'ConsignmentSale',
  'Consignment',
  'Settlement',
  'Invoice',
  'CheckoutSession',
  'PaymentResult',
  'Payment',
  'Commission',
  'CommissionRate',
  'LedgerEntry',
  'LedgerPeriod',
  'ReceiptSequence',
  'InvoiceSequence',
  'FeedRequest',
  'Debt',
  'Guarantee',
  'Farmer',
  'CreditAccount',
  'Dispute',
  'Delivery',
  'Deal',
  'Shipment',
  'PriceRecord',
  'MaterialGrade',
  'Material',
  'MediaAsset',
  'IdempotencyRecord',
  'ProcessedEvent',
  'OutboxEvent',
  'Policy',
  'Notification',
  'NameView',
  'AuditEntry',
  'User',
];

export async function resetDb(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${TABLES.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
  await prisma.receiptSequence.upsert({
    where: { id: 'singleton' },
    update: { nextValue: 1 },
    create: { id: 'singleton', nextValue: 1 },
  });
  await prisma.invoiceSequence.upsert({
    where: { id: 'singleton' },
    update: { nextValue: 1 },
    create: { id: 'singleton', nextValue: 1 },
  });
}

export async function seedBase(ctx: TestContext): Promise<TestContext['fixture']> {
  const { prisma } = ctx;
  const suffix = randomUUID().slice(0, 8);
  const material = await prisma.material.create({
    data: { name: `شعير-${suffix}`, unit: 'TON' },
  });
  const grade = await prisma.materialGrade.create({
    data: { materialId: material.id, name: 'FIRST' },
  });
  await prisma.priceRecord.create({
    data: {
      materialId: material.id,
      gradeId: grade.id,
      priceCents: 100_000n, // 1,000 USD per ton
      approvedBy: 'test-owner',
      validFrom: new Date(Date.now() - 86_400_000),
    },
  });
  const makeUser = async (role: string) => {
    const user = await prisma.user.create({
      data: {
        fullName: `${role} ${suffix}`,
        phone: `+963${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        passwordHash: 'test-hash',
        role: role as never,
        status: 'ACTIVE',
      },
    });
    return { id: user.id, role };
  };
  ctx.fixture = {
    materialId: material.id,
    gradeId: grade.id,
    trader: await makeUser('TRADER'),
    crusher: await makeUser('CRUSHER'),
    office: await makeUser('OFFICE_MANAGER'),
    owner: await makeUser('OWNER'),
  };
  return ctx.fixture;
}

/** Creates a LISTED shipment, books it and approves the deal. */
export async function createApprovedDeal(
  ctx: TestContext,
  expectedWeightKg = 25_000,
  plateNumber = `TEST-${randomUUID().slice(0, 6)}`,
): Promise<{ dealId: string; shipmentId: string }> {
  const { materialId, gradeId, trader, crusher, office } = ctx.fixture;
  const created = await ctx.shipments.create(
    {
      materialId,
      gradeId,
      expectedWeightKg,
      plateNumber,
      deliveryZone: 'ريف دمشق',
    },
    trader,
  );
  const shipmentId = String(created.id);
  await ctx.shipments.review(shipmentId, { decision: 'APPROVE' }, office);
  await ctx.shipments.listForSale(shipmentId, trader);
  const booked = await ctx.deals.book(
    { shipmentId, paymentTerms: 'CASH' },
    crusher,
    `idem-${randomUUID()}`,
  );
  const dealId = String(booked.dealId);
  await ctx.deals.approve(dealId, office);
  return { dealId, shipmentId };
}

/** Signs a JWT with the same payload/secret the real login endpoint uses. */
export async function tokenFor(ctx: TestContext, caller: TestCaller): Promise<string> {
  const jwt = ctx.app.get(JwtService);
  return jwt.signAsync(
    {
      sub: caller.id,
      phone: `+963${caller.id.replace(/\D/g, '').slice(-10)}`,
      role: caller.role,
      status: 'ACTIVE',
      fullName: caller.role,
      tv: 0,
    },
    { secret: config.jwtSecret },
  );
}

export const bearer = (token: string): string => `Bearer ${token}`;
