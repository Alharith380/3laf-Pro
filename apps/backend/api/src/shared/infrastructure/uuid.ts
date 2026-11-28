import { randomUUID } from 'crypto';
import { IdGenerator } from '../application/ports/id-generator';

export class UuidGenerator implements IdGenerator {
  next(prefix?: string): string {
    const id = randomUUID().replace(/-/g, '');
    return prefix ? `${prefix}_${id}` : id;
  }
}
