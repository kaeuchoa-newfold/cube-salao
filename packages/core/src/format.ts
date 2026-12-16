import type { DateISO } from './types.ts';
import { parseDateISO } from './time.ts';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatMoney(cents: number): string {
  return brl.format(cents / 100);
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export function formatDate(d: DateISO, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }): string {
  return parseDateISO(d).toLocaleDateString('pt-BR', opts);
}

export function formatDateLong(d: DateISO): string {
  return formatDate(d, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatPercent(v: number): string {
  return `${Math.round(v * 100)}%`;
}
