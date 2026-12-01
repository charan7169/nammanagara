import { api, isNetworkError } from '../api/client';
import { getOfflineQueue, saveOfflineQueue } from './storage';
import type { QueuedAction } from '../types';

export async function enqueueOfflineAction(
  type: QueuedAction['type'],
  dedupeKey: string,
  payload: Record<string, unknown>
): Promise<QueuedAction[]> {
  const queue = await getOfflineQueue();
  const filtered = queue.filter((item) => item.dedupeKey !== dedupeKey);
  const next: QueuedAction[] = [
    ...filtered,
    {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type,
      dedupeKey,
      payload,
      createdAt: new Date().toISOString(),
      attempts: 0,
    },
  ];
  await saveOfflineQueue(next);
  return next;
}

export async function flushOfflineQueue(): Promise<{
  processed: number;
  remaining: number;
}> {
  const queue = await getOfflineQueue();
  if (queue.length === 0) {
    return { processed: 0, remaining: 0 };
  }

  const remaining: QueuedAction[] = [];
  let processed = 0;

  for (const item of queue) {
    try {
      if (item.type === 'location') {
        await api.post('/driver/location', item.payload);
      } else if (item.type === 'task_status') {
        const { taskId, status, latitude, longitude, notes } = item.payload as {
          taskId: string;
          status: string;
          latitude?: number;
          longitude?: number;
          notes?: string;
        };
        await api.patch(`/driver/tasks/${taskId}/status`, {
          status,
          ...(latitude !== undefined && longitude !== undefined
            ? { latitude, longitude }
            : {}),
          ...(notes ? { notes } : {}),
        });
      } else if (item.type === 'task_complete') {
        const { taskId, photoUri, photoName, photoType, latitude, longitude, notes } =
          item.payload as {
            taskId: string;
            photoUri: string;
            photoName: string;
            photoType: string;
            latitude: number;
            longitude: number;
            notes?: string;
          };

        const formData = new FormData();
        formData.append('photos', {
          uri: photoUri,
          name: photoName,
          type: photoType,
        } as unknown as Blob);
        formData.append('latitude', String(latitude));
        formData.append('longitude', String(longitude));
        if (notes) {
          formData.append('notes', notes);
        }

        await api.post(`/driver/tasks/${taskId}/complete`, formData);
      }

      processed += 1;
    } catch (err) {
      if (isNetworkError(err)) {
        remaining.push({ ...item, attempts: item.attempts + 1 });
      }
      // Drop non-network 4xx errors (e.g., already completed/transitioned) to avoid blocking queue
    }
  }

  await saveOfflineQueue(remaining);
  return { processed, remaining: remaining.length };
}
