import type { Appointment, Database, DateISO, Payment } from './types.ts';
import { addDays, toMinutes } from './time.ts';
import { blocksAgenda, workingMinutes } from './availability.ts';

export interface Insights {
  from: DateISO;
  to: DateISO;
  revenue: number;
  appointmentsCount: number;
  completedCount: number;
  cancelledCount: number;
  averageTicket: number;
  occupancyRate: number;
  topServices: { serviceId: string; name: string; count: number; revenue: number }[];
  revenueByDay: { date: DateISO; revenue: number; count: number }[];
  byProfessional: { professionalId: string; name: string; count: number; revenue: number }[];
  pendingPayments: number;
}

const inRange = (d: DateISO, from: DateISO, to: DateISO) => d >= from && d <= to;

/** Faturamento reconhecido: pagamentos aprovados (estornos não contam). */
export function paidAmount(payments: Payment[]): number {
  return payments.filter((p) => p.status === 'approved').reduce((a, p) => a + p.amount, 0);
}

export function computeInsights(db: Database, from: DateISO, to: DateISO): Insights {
  const appts = db.appointments.filter((a) => inRange(a.date, from, to));
  const active = appts.filter(blocksAgenda);
  const paymentsByAppt = new Map(db.payments.map((p) => [p.appointmentId, p]));
  const apptRevenue = (a: Appointment) => {
    const p = paymentsByAppt.get(a.id);
    return p && p.status === 'approved' ? p.amount : 0;
  };

  const revenue = appts.reduce((acc, a) => acc + apptRevenue(a), 0);
  const paidCount = appts.filter((a) => apptRevenue(a) > 0).length;

  const days: DateISO[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);

  const revenueByDay = days.map((date) => {
    const list = appts.filter((a) => a.date === date);
    return { date, revenue: list.reduce((acc, a) => acc + apptRevenue(a), 0), count: list.filter(blocksAgenda).length };
  });

  const serviceMap = new Map<string, { count: number; revenue: number }>();
  const proMap = new Map<string, { count: number; revenue: number }>();
  for (const a of active) {
    const s = serviceMap.get(a.serviceId) ?? { count: 0, revenue: 0 };
    s.count++;
    s.revenue += apptRevenue(a);
    serviceMap.set(a.serviceId, s);
    const p = proMap.get(a.professionalId) ?? { count: 0, revenue: 0 };
    p.count++;
    p.revenue += apptRevenue(a);
    proMap.set(a.professionalId, p);
  }

  const totalWork = days.reduce(
    (acc, d) => acc + db.professionals.filter((p) => p.active).reduce((s, p) => s + workingMinutes(p, d), 0),
    0,
  );
  const booked = active.reduce((acc, a) => acc + toMinutes(a.end) - toMinutes(a.start), 0);

  return {
    from,
    to,
    revenue,
    appointmentsCount: active.length,
    completedCount: appts.filter((a) => a.status === 'completed').length,
    cancelledCount: appts.filter((a) => a.status === 'cancelled').length,
    averageTicket: paidCount ? Math.round(revenue / paidCount) : 0,
    occupancyRate: totalWork ? booked / totalWork : 0,
    topServices: [...serviceMap.entries()]
      .map(([serviceId, v]) => ({ serviceId, name: db.services.find((s) => s.id === serviceId)?.name ?? '—', ...v }))
      .sort((a, b) => b.count - a.count),
    byProfessional: [...proMap.entries()]
      .map(([professionalId, v]) => ({
        professionalId,
        name: db.professionals.find((p) => p.id === professionalId)?.name ?? '—',
        ...v,
      }))
      .sort((a, b) => b.revenue - a.revenue),
    revenueByDay,
    pendingPayments: db.payments.filter((p) => p.status === 'pending').length,
  };
}
