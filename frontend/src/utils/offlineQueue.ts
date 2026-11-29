import { apiRequest } from '../api/client';
import { QueuedTransactionPayload } from '../types';

const QUEUE_KEY = 'dukaanvoice_offline_queue';

export function getOfflineQueue(): QueuedTransactionPayload[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTransaction(payload: QueuedTransactionPayload): QueuedTransactionPayload[] {
  const queue = getOfflineQueue();
  if (!queue.some((item) => item.idempotency_key === payload.idempotency_key)) {
    queue.push(payload);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }
  return queue;
}

export async function syncOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining: QueuedTransactionPayload[] = [];
  let synced = 0;

  for (const item of queue) {
    try {
      await apiRequest('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          idempotency_key: item.idempotency_key,
          customer_name: item.customer_name,
          customer_id: item.customer_id,
          items: item.items,
          total: item.total,
          amount_paid: item.amount_paid,
          payment_status: item.payment_status,
          voice_record_id: item.voice_record_id,
          notes: item.notes,
        }),
      });
      synced += 1;
    } catch {
      remaining.push(item);
    }
  }

  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return { synced, remaining: remaining.length };
}
