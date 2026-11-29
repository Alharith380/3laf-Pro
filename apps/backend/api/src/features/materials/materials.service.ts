import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { assertEnum, MATERIAL_STATUSES } from '../../shared/domain/enum-guards';
import { IdempotencyService } from '../../shared/infrastructure/idempotency.service';

/**
 * Materials & grades (B1 · Sprint 2 ticket 2.1).
 * unit is always TON; grades are FIRST / SECOND / THIRD.
 */
@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(status?: string): Promise<Record<string, unknown>[]> {
    assertEnum('status', status, MATERIAL_STATUSES);
    const rows = await this.prisma.material.findMany({
      where: status ? { status: status as never } : undefined,
      orderBy: { createdAt: 'asc' },
      include: { grades: true },
    });
    return rows.map((m) => this.view(m));
  }

  async getById(id: string): Promise<Record<string, unknown>> {
    const m = await this.prisma.material.findUnique({
      where: { id },
      include: { grades: true },
    });
    if (!m) throw new DomainError('NOT_FOUND', 'المادة غير موجودة');
    return this.view(m);
  }

  /** POST /materials — OWNER only (enforced by the controller). */
  async create(
    input: { name: string; unit?: string; status?: string },
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'materials.create', ...input },
      async ({ store }) => {
        if (!input.name?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'اسم المادة مطلوب', [
            { path: 'name' },
          ]);
        }
        return this.prisma.$transaction(async (tx) => {
          const m = await tx.material.create({
            data: {
              name: input.name.trim(),
              unit: input.unit ?? 'TON',
              status: (input.status as never) ?? 'ACTIVE',
            },
            include: { grades: true },
          });
          const res = this.view(m);
          await store(tx, res);
          return res;
        });
      },
    );
  }

  async patch(
    id: string,
    input: { name?: string; status?: string },
  ): Promise<Record<string, unknown>> {
    await this.getById(id);
    const m = await this.prisma.material.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.status !== undefined ? { status: input.status as never } : {}),
      },
      include: { grades: true },
    });
    return this.view(m);
  }

  async addGrade(
    materialId: string,
    input: { name: string; cleanliness?: string },
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    return this.idempotency.run<Record<string, unknown>>(
      idempotencyKey,
      { action: 'materials.addGrade', materialId, ...input },
      async ({ store }) => {
        await this.getById(materialId);
        if (!['FIRST', 'SECOND', 'THIRD'].includes(input.name)) {
          throw new DomainError('VALIDATION_ERROR', 'الدرجة غير صالحة', [
            { path: 'name' },
          ]);
        }
        const existing = await this.prisma.materialGrade.findUnique({
          where: { materialId_name: { materialId, name: input.name as never } },
        });
        if (existing) {
          throw new DomainError('DUPLICATE_ENTRY', 'الدرجة مضافة مسبقاً');
        }
        return this.prisma.$transaction(async (tx) => {
          const g = await tx.materialGrade.create({
            data: {
              materialId,
              name: input.name as never,
              cleanliness: (input.cleanliness as never) ?? 'NONE',
            },
          });
          const res = this.gradeView(g);
          await store(tx, res);
          return res;
        });
      },
    );
  }

  async patchGrade(
    materialId: string,
    gradeId: string,
    input: { name?: string; cleanliness?: string },
  ): Promise<Record<string, unknown>> {
    const g = await this.prisma.materialGrade.findFirst({
      where: { id: gradeId, materialId },
    });
    if (!g) throw new DomainError('NOT_FOUND', 'الدرجة غير موجودة');
    const updated = await this.prisma.materialGrade.update({
      where: { id: gradeId },
      data: {
        ...(input.name !== undefined ? { name: input.name as never } : {}),
        ...(input.cleanliness !== undefined
          ? { cleanliness: input.cleanliness as never }
          : {}),
      },
    });
    return this.gradeView(updated);
  }

  /** Used by prices/deals: validate the material & grade pair exists. */
  async requirePair(materialId: string, gradeId: string): Promise<void> {
    const grade = await this.prisma.materialGrade.findFirst({
      where: { id: gradeId, materialId },
    });
    if (!grade) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'المادة والدرجة غير متطابقين',
        [
          { path: 'materialId' },
          { path: 'gradeId' },
        ],
      );
    }
  }

  private view(m: {
    id: string;
    name: string;
    unit: string;
    status: string;
    grades: {
      id: string;
      name: string;
      cleanliness: string;
    }[];
  }): Record<string, unknown> {
    return {
      id: m.id,
      name: m.name,
      unit: m.unit,
      status: m.status,
      grades: m.grades.map((g) => this.gradeView(g)),
    };
  }

  private gradeView(g: {
    id: string;
    name: string;
    cleanliness: string;
  }): Record<string, unknown> {
    return { id: g.id, name: g.name, cleanliness: g.cleanliness };
  }
}
