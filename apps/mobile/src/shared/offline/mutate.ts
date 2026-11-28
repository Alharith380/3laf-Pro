import { apiRequest, ApiError } from '@/shared/lib/http-client';
import { enqueueMutation } from '@/shared/offline/queue';

export class OfflineQueuedError extends Error {
  readonly code = 'OFFLINE_QUEUED';
  constructor() {
    super('تم حفظ العملية في قائمة الانتظار');
    this.name = 'OfflineQueuedError';
  }
}

export async function mutateOrQueue<T>(input: { path: string; method: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: Record<string, unknown>; idempotencyKey: string }): Promise<T> {
  try {
    return await apiRequest<T>(input.path, { method: input.method, body: input.body, idempotencyKey: input.idempotencyKey });
  } catch (error) {
    if (error instanceof ApiError || !(error instanceof TypeError)) throw error;
    await enqueueMutation({
      id: input.idempotencyKey,
      method: input.method,
      path: input.path,
      body: input.body ?? {},
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
      destructive: false,
    });
    throw new OfflineQueuedError();
  }
}
