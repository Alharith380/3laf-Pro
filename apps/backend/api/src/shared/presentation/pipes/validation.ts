import { PipeTransform, Injectable } from '@nestjs/common';
import { ZodType } from 'zod';
import { DomainError } from '../../domain/domain-error';

/** Zod validation pipe — transforms to DomainError-compatible 400. */
@Injectable()
export class ValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown): unknown {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'بيانات غير صالحة',
        result.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      );
    }
    return result.data;
  }
}
