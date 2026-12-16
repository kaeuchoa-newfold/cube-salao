import type { DateISO, TimeHM } from './types.ts';

export function toMinutes(t: TimeHM): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(min: number): TimeHM {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutes(t: TimeHM, min: number): TimeHM {
  return fromMinutes(toMinutes(t) + min);
}

/** Converte Date local em `YYYY-MM-DD` sem passar por UTC. */
export function toDateISO(d: Date): DateISO {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseDateISO(s: DateISO): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: DateISO, days: number): DateISO {
  const d = parseDateISO(s);
  d.setDate(d.getDate() + days);
  return toDateISO(d);
}

export function weekday(s: DateISO): number {
  return parseDateISO(s).getDay();
}

/** Segunda-feira da semana da data. */
export function startOfWeek(s: DateISO): DateISO {
  const wd = weekday(s);
  return addDays(s, wd === 0 ? -6 : 1 - wd);
}

export function overlaps(aStart: TimeHM, aEnd: TimeHM, bStart: TimeHM, bEnd: TimeHM): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}
