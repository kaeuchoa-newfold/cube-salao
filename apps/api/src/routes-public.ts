import { HttpError, required, type Router } from './http.ts';
import { getDb, persist } from './store.ts';
import {
  cancelAppointment,
  createBooking,
  findAppointment,
  findPayment,
  gateway,
  publicAppointmentView,
  setPaymentStatus,
  slotsFor,
} from './domain.ts';

/** Rotas do site do cliente: só leitura do catálogo e o fluxo de agendamento. */
export function publicRoutes(r: Router) {
  r.get('/api/public/catalog', () => {
    const db = getDb();
    return {
      content: db.content,
      categories: db.categories,
      services: db.services.filter((s) => s.active),
      professionals: db.professionals.filter((p) => p.active).map(({ id, name, role }) => ({ id, name, role })),
    };
  });

  r.get('/api/public/availability', ({ query }) => {
    const serviceId = required(query.get('serviceId'), 'serviceId é obrigatório');
    const date = required(query.get('date'), 'date é obrigatório');
    return slotsFor(serviceId, date, query.get('professionalId') ?? undefined);
  });

  r.post('/api/public/bookings', async ({ body }) => {
    const { appointment, payment } = createBooking(body ?? {}, { source: 'site' });
    let pixCode: string | undefined;
    if (payment.method !== 'on_site') {
      const charge = await gateway.createCharge(payment);
      payment.providerRef = charge.providerRef;
      pixCode = charge.pixCode;
      persist();
    }
    return { ...publicAppointmentView(appointment), pixCode };
  });

  r.get('/api/public/bookings/:code', ({ params }) => publicAppointmentView(findAppointment(params.code)));

  r.post('/api/public/bookings/:code/cancel', ({ params }) => {
    const appt = findAppointment(params.code);
    cancelAppointment(appt, { enforcePolicy: true });
    return publicAppointmentView(appt);
  });

  /** Pagamento com cartão (simulado). */
  r.post('/api/public/payments/:id/card', async ({ params, body }) => {
    const payment = findPayment(params.id);
    if (payment.method !== 'credit_card') throw new HttpError(400, 'Pagamento não é por cartão');
    if (payment.status !== 'pending') throw new HttpError(409, 'Pagamento já processado');
    const result = await gateway.chargeCard(payment, body ?? {});
    if (result.status !== 'pending') setPaymentStatus(payment, result.status, result.note);
    else payment.history.push({ status: 'pending', at: new Date().toISOString(), note: result.note });
    persist();
    return publicAppointmentView(findAppointment(payment.appointmentId));
  });

  /**
   * Trocar o método de um pagamento recusado ou pendente (ex.: tentar outro cartão ou Pix).
   * Recusado é final, então cria uma nova cobrança pendente para o mesmo agendamento.
   */
  r.post('/api/public/payments/:id/retry', async ({ params, body }) => {
    const old = findPayment(params.id);
    const appt = findAppointment(old.appointmentId);
    const method = body?.method ?? old.method;
    if (!['pix', 'credit_card', 'on_site'].includes(method)) throw new HttpError(400, 'Método inválido');
    if (old.status === 'approved') throw new HttpError(409, 'Pagamento já aprovado');
    if (old.status === 'pending') setPaymentStatus(old, 'cancelled', 'Substituído por nova tentativa');
    const now = new Date().toISOString();
    const fresh = { ...old, id: `${old.id}-r${Date.now().toString(36)}`, method, status: 'pending' as const, history: [{ status: 'pending' as const, at: now }], createdAt: now, updatedAt: now };
    if (method === 'on_site') fresh.amount = appt.price;
    getDb().payments.push(fresh);
    appt.paymentId = fresh.id;
    let pixCode: string | undefined;
    if (method !== 'on_site') {
      const charge = await gateway.createCharge(fresh);
      fresh.providerRef = charge.providerRef;
      pixCode = charge.pixCode;
    }
    persist();
    return { ...publicAppointmentView(appt), pixCode };
  });

  /** Simula a confirmação do Pix que, na integração real, chega por webhook do provedor. */
  r.post('/api/public/payments/:id/pix/simulate', ({ params }) => {
    const payment = findPayment(params.id);
    if (payment.method !== 'pix') throw new HttpError(400, 'Pagamento não é Pix');
    setPaymentStatus(payment, 'approved', 'Pix recebido (simulado)');
    return publicAppointmentView(findAppointment(payment.appointmentId));
  });
}
