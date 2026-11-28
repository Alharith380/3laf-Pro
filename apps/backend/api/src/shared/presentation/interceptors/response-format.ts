import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { jsonSafe } from '../../domain/json-safe';

/**
 * Response envelope — contract fixed as {success, data, meta, error}.
 * `meta` is present ONLY for list responses (the service returns {data, meta}).
 * X-Request-Id is set on every response.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const requestId =
      (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
    res.setHeader('X-Request-Id', requestId);

    return next.handle().pipe(
      map((body: unknown) => {
        let envelope: Record<string, unknown>;
        if (body === undefined || body === null) {
          envelope = { success: true, data: null };
        } else if (isEnvelope(body)) {
          envelope = body as unknown as Record<string, unknown>;
        } else if (isListEnvelope(body)) {
          envelope = { success: true, data: body.data, meta: body.meta };
        } else {
          envelope = { success: true, data: body };
        }
        return jsonSafe(envelope);
      }),
    );
  }
}

interface Envelope {
  success: boolean;
  data?: unknown;
  meta?: unknown;
  error?: unknown;
}
interface ListEnvelope {
  data: unknown;
  meta: Record<string, unknown>;
}

const isEnvelope = (b: unknown): b is Envelope =>
  typeof b === 'object' && b !== null && 'success' in b;

const isListEnvelope = (b: unknown): b is ListEnvelope =>
  typeof b === 'object' &&
  b !== null &&
  'data' in b &&
  'meta' in b &&
  !('success' in b);
