import type { Appointment, DateISO, Professional, Service, TimeHM } from './types.ts';
import { addMinutes, fromMinutes, overlaps, toMinutes, weekday } from './time.ts';

export const SLOT_STEP_MIN = 30;

/** Agendamentos que ainda ocupam a agenda. */
export function blocksAgenda(a: Appointment): boolean {
  return a.status !== 'cancelled';
}

export interface Slot {
  start: TimeHM;
  end: TimeHM;
  professionalId: string;
}

interface SlotQuery {
  date: DateISO;
  service: Service;
  professionals: Professional[];
  appointments: Appointment[];
  /** Quando informado, ignora horários anteriores (ex.: hoje). Minutos desde 00:00. */
  notBeforeMin?: number;
  /** Ignora um agendamento específico (útil ao reagendar). */
  ignoreAppointmentId?: string;
}

/** Calcula os horários livres de cada profissional para um serviço numa data. */
export function availableSlots(q: SlotQuery): Slot[] {
  const wd = weekday(q.date);
  const slots: Slot[] = [];
  for (const pro of q.professionals) {
    if (!pro.active || !q.service.professionalIds.includes(pro.id)) continue;
    const busy = q.appointments.filter(
      (a) =>
        a.professionalId === pro.id &&
        a.date === q.date &&
        blocksAgenda(a) &&
        a.id !== q.ignoreAppointmentId,
    );
    for (const wh of pro.workingHours.filter((w) => w.weekday === wd)) {
      const endMin = toMinutes(wh.end);
      for (let m = toMinutes(wh.start); m + q.service.durationMin <= endMin; m += SLOT_STEP_MIN) {
        if (q.notBeforeMin !== undefined && m < q.notBeforeMin) continue;
        const start = fromMinutes(m);
        const end = addMinutes(start, q.service.durationMin);
        if (busy.some((a) => overlaps(start, end, a.start, a.end))) continue;
        slots.push({ start, end, professionalId: pro.id });
      }
    }
  }
  return slots.sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

/** Verifica se um horário específico está livre para o profissional. */
export function isSlotFree(q: SlotQuery & { start: TimeHM; professionalId: string }): boolean {
  return availableSlots({ ...q, professionals: q.professionals.filter((p) => p.id === q.professionalId) }).some(
    (s) => s.start === q.start,
  );
}

/** Minutos de trabalho disponíveis de um profissional numa data (para taxa de ocupação). */
export function workingMinutes(pro: Professional, date: DateISO): number {
  const wd = weekday(date);
  return pro.workingHours
    .filter((w) => w.weekday === wd)
    .reduce((acc, w) => acc + toMinutes(w.end) - toMinutes(w.start), 0);
}
