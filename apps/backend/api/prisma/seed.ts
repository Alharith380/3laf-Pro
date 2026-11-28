/**
 * Seed data (pnpm db:seed):
 *  - three administration accounts (OWNER / OFFICE_MANAGER / FINANCE_MANAGER)
 *  - one sample field account per field role
 *  - Policy rows for every POLICY constant (effective from epoch, open-ended)
 *  - catalog: materials with grades
 *
 * Password for every seeded account: Admin#1234
 */
import { PrismaClient, Prisma, Role } from '@prisma/client';
import { POLICY } from '../src/shared/domain/constants';
import { hashPassword } from '../src/shared/infrastructure/crypto';

const prisma = new PrismaClient();

const ADMIN_PASSWORD = 'Admin#1234';

const ADMIN_USERS: {
  fullName: string;
  phone: string;
  role: Role;
  companyName?: string;
}[] = [
  { fullName: 'مالك المنصة', phone: '+966500000001', role: 'OWNER' },
  {
    fullName: 'مدير المكتب',
    phone: '+966500000002',
    role: 'OFFICE_MANAGER',
    companyName: 'مكتب الوادي',
  },
  {
    fullName: 'مدير المالية',
    phone: '+966500000003',
    role: 'FINANCE_MANAGER',
    companyName: 'الإدارة المالية',
  },
];

const FIELD_USERS: {
  fullName: string;
  phone: string;
  role: Role;
  companyName?: string;
}[] = [
  {
    fullName: 'تاجر الحبوب',
    phone: '+966500000011',
    role: 'TRADER',
    companyName: 'تجارة الحبوب',
  },
  {
    fullName: 'مجرشة السنابل',
    phone: '+966500000012',
    role: 'CRUSHER',
    companyName: 'مطاحن السنابل',
  },
  {
    fullName: 'فلاح النخيل',
    phone: '+966500000013',
    role: 'FARMER',
    companyName: 'مزرعة النخيل',
  },
  {
    fullName: 'حالب الألبان',
    phone: '+966500000014',
    role: 'MILK_COLLECTOR',
  },
  {
    fullName: 'مستثمر عام',
    phone: '+966500000015',
    role: 'INVESTOR',
  },
];

const MATERIALS: {
  name: string;
  grades: ('FIRST' | 'SECOND' | 'THIRD')[];
}[] = [
  { name: 'شعير', grades: ['FIRST', 'SECOND', 'THIRD'] },
  { name: 'ذرة', grades: ['FIRST', 'SECOND', 'THIRD'] },
  { name: 'كسبة صويا', grades: ['FIRST', 'SECOND', 'THIRD'] },
  { name: 'نخالة', grades: ['FIRST', 'SECOND', 'THIRD'] },
];

async function seedPolicies(): Promise<void> {
  const validFrom = new Date('2026-01-01T00:00:00.000Z');
  for (const [key, value] of Object.entries(POLICY)) {
    const exists = await prisma.policy.findFirst({
      where: { key, validFrom },
    });
    if (exists) continue;
    await prisma.policy.create({
      data: {
        key,
        valueJson: value as unknown as Prisma.InputJsonValue,
        validFrom,
        validTo: null,
      },
    });
  }
  console.log(`✓ ${Object.keys(POLICY).length} policy rows`);
}

async function seedUsers(): Promise<void> {
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  let created = 0;
  for (const u of [...ADMIN_USERS, ...FIELD_USERS]) {
    const existing = await prisma.user.findUnique({
      where: { phone: u.phone },
    });
    if (existing) continue;
    await prisma.user.create({
      data: {
        fullName: u.fullName,
        phone: u.phone,
        passwordHash,
        role: u.role,
        status: 'ACTIVE',
        companyName: u.companyName ?? null,
      },
    });
    created++;
  }
  console.log(`✓ ${created} users (password: ${ADMIN_PASSWORD})`);
}

async function seedInvestorProfile(): Promise<void> {
  const investor = await prisma.user.findUnique({
    where: { phone: '+966500000015' },
  });
  if (!investor) return;
  const exists = await prisma.investorProfile.findUnique({
    where: { userId: investor.id },
  });
  if (exists) return;
  await prisma.investorProfile.create({
    data: {
      userId: investor.id,
      nationalId: '1098765432',
      iban: 'SA0380000000608010167519',
      address: 'الرياض — حي الملقا',
      requestedAmountCents: 100_000n,
      capital: {
        create: {
          amountCents: 100_000n,
          status: 'POSTED',
          postedAt: new Date(),
        },
      },
    },
  });
  console.log('✓ investor profile with posted capital');
}

async function seedMaterials(): Promise<void> {
  let created = 0;
  for (const m of MATERIALS) {
    const existing = await prisma.material.findFirst({ where: { name: m.name } });
    if (existing) continue;
    await prisma.material.create({
      data: {
        name: m.name,
        unit: 'TON',
        status: 'ACTIVE',
        grades: { create: m.grades.map((g) => ({ name: g })) },
      },
    });
    created++;
  }
  console.log(`✓ ${created} materials with grades`);
}

async function seedAccounts(): Promise<void> {
  // Chart of accounts (LED-3) — one global row per ledger account code.
  const codes = [
    'CRUSHER_RECEIVABLE',
    'TRADER_PAYABLE',
    'FARMER_BALANCE',
    'BROKERAGE_FEE',
    'CONSIGNMENT_FEE',
    'COLLECTOR_FEE',
    'CASH_BANK',
    'SUSPENSE',
    'DISPUTE_HOLD',
    'INVESTOR_CAPITAL',
    'INVESTOR_PROFIT_PAYABLE',
    'INVESTOR_PROFIT_EXPENSE',
  ] as const;
  let created = 0;
  for (const code of codes) {
    const key = `${code}:GLOBAL`;
    const existing = await prisma.account.findUnique({ where: { key } });
    if (existing) continue;
    await prisma.account.create({
      data: { key, code: code as never, partyId: null, label: code },
    });
    created++;
  }
  console.log(`✓ ${created} ledger accounts`);
}

async function main(): Promise<void> {
  console.log('seeding…');
  await seedPolicies();
  await seedUsers();
  await seedInvestorProfile();
  await seedMaterials();
  await seedAccounts();
  console.log('done');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
