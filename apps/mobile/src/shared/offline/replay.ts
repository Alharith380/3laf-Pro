import { apiRequest } from '@/shared/lib/http-client';
import { getQueue, removeQueuedMutation } from '@/shared/offline/queue';

export async function replayQueue(): Promise<{ replayed: number; failed: number }> {
  const queue = await getQueue();
  let replayed = 0;
  let failed = 0;
  for (const item of queue) {
    if (item.destructive) continue;
    try {
      await apiRequest(item.path, { method: item.method, body: item.body, idempotencyKey: item.idempotencyKey });
      await removeQueuedMutation(item.id);
      replayed += 1;
    } catch {
      failed += 1;
      break;
    }
  }
  return { replayed, failed };
}
