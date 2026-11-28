import { PipeTransform, Injectable } from '@nestjs/common';
import { Weight } from '../../domain/weight.vo';
import { Money } from '../../domain/money.vo';

/** Coerces integer body fields into Weight / Money value objects. */
@Injectable()
export class MoneyWeightPipe implements PipeTransform {
  transform(value: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = { ...value };
    for (const [key, raw] of Object.entries(out)) {
      if (raw === null || raw === undefined) continue;
      if (key.endsWith('WeightKg') || key.endsWith('weightKg')) {
        out[key] = Weight.fromKg(raw as number).kg;
      } else if (key.endsWith('Cents')) {
        out[key] = Money.fromCents(raw as number).cents;
      }
    }
    return out;
  }
}
