import { getNairobiToday } from './daily-cycle';
import type { EventItem } from './types';

export type EffectiveEventStatus = 'upcoming' | 'past' | 'cancelled';

/**
 * Classifies an event automatically using East Africa Time (EAT, UTC+3).
 * - Cancelled events always stay 'cancelled' (never treated as completed).
 * - Multi-day events stay 'upcoming' until their end_date passes.
 * - Single-day events move to 'past' after their event_date passes.
 */
export function getEffectiveEventStatus(
  event: Pick<EventItem, 'event_date' | 'end_date' | 'status'>,
  todayEat?: string
): EffectiveEventStatus {
  if (event.status === 'cancelled') return 'cancelled';
  const today = todayEat || getNairobiToday();
  const cutoff = (event.end_date || event.event_date || '').slice(0, 10);
  if (!cutoff) return event.status || 'upcoming';
  return cutoff < today ? 'past' : 'upcoming';
}

export function formatEventDateRange(startDate: string, endDate?: string | null): string {
  const s = (startDate || '').slice(0, 10);
  const e = (endDate || '').slice(0, 10);
  if (!s) return 'Date TBA';
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Africa/Nairobi',
    });
  };
  if (e && e !== s) return `${fmt(s)} – ${fmt(e)} (EAT)`;
  return `${fmt(s)} (EAT)`;
}

export function formatEatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Nairobi',
  })} EAT`;
}
