import {
  addMinutes,
  availableSlots,
  canTransition,
  onlineAmount,
  toDateISO,
  toMinutes,
  type Appointment,
  type Customer,
  type Payment,
  type PaymentMethod,
  type PaymentStatus,
} from '@cubo/core';
import { HttpError } from './http.ts';
import { getDb, newId, persist } from './store.ts';
import { mockGateway } from './gateway.ts';
import { notify } from './notify.ts';

export const gateway = mockGateway;

export function findService(id: string) {
  const s = getDb().services.find((x) => x.id === id);
  if (!s) throw new HttpError(404, 'Serviço não encontrado');
  return s;
}

export function findAppointment(id: string) {
  const a = getDb().appointments.find((x) => x.id === id || x.code === id);
  if (!a) throw new HttpError(404, 'Agendamento não encontrado');
  return a;
}

export function findPayment(id: string) {
  const p = getDb().payments.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'Pagamento não encontrado');
  return p;
}

/** Horários livres; hoje, só a partir de agora. */
export function slotsFor(serviceId: string, date: string, professionalId?: string, ignoreAppointmentId?: string) {
  const db = getDb();
  const service = findService(serviceId);
  const now = new Date();
  const today = toDateISO(now);
  if (date < today) return [];
  return availableSlots({
    date,
    service,
    professionals: db.professionals.filter((p) => !professionalId || p.id === professionalId),
    appointments: db.appointments,
    notBeforeMin: date === today ? now.getHours() * 60 + now.getMinutes() + 30 : undefined,
    ignoreAppointmentId,
  });
}

function validateCustomer(c: Partial<Customer> | undefined): Customer {
  const name = c?.name?.trim();
  const email = c?.email?.trim();
  const phone = c?.phone?.trim();
  if (!name || name.length < 2) throw new HttpError(400, 'Informe o nome');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Informe um e-mail válido');
  if (!phone || phone.replace(/\D/g, '').length < 10) throw new HttpError(400, 'Informe um telefone válido');
  return { name, email, phone };
}

export interface BookingInput {
  serviceId: string;
  professionalId?: string | null;
  date: string;
  start: string;
  customer: Partial<Customer>;
  notes?: string;
  paymentMethod?: PaymentMethod;
  /** Admin pode marcar sem cobrança online. */
  status?: Appointment['status'];
}

export function createBooking(input: BookingInput, opts: { source: 'site' | 'admin' }) {
  const db = getDb();
  const service = findService(input.serviceId);
  if (!service.active) throw new HttpError(400, 'Serviço indisponível');
  const customer = validateCustomer(input.customer);
  const slot = slotsFor(service.id, input.date, input.professionalId ?? undefined).find((s) => s.start === input.start);
  if (!slot) throw new HttpError(409, 'Este horário acabou de ser ocupado. Escolha outro, por favor.');

  const method: PaymentMethod = input.paymentMethod ?? 'on_site';
  if (opts.source === 'site' && method === 'on_site' && !db.content.paymentPolicy.allowOnSite)
    throw new HttpError(400, 'O pagamento antecipado é obrigatório');

  const now = new Date().toISOString();
  const id = newId('apt');
  const appointment: Appointment = {
    id,
    code: `CB${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    serviceId: service.id,
    professionalId: slot.professionalId,
    date: input.date,
    start: slot.start,
    end: addMinutes(slot.start, service.durationMin),
    customer,
    notes: input.notes?.trim() || undefined,
    status: input.status ?? 'scheduled',
    price: service.price,
    createdAt: now,
    updatedAt: now,
  };
  const amount = method === 'on_site' ? service.price : onlineAmount(service.price, db.content.paymentPolicy.depositPercent);
  const payment: Payment = {
    id: newId('pay'),
    appointmentId: id,
    amount,
    method,
    status: 'pending',
    provider: gateway.name,
    providerRef: '',
    history: [{ status: 'pending', at: now }],
    createdAt: now,
    updatedAt: now,
  };
  appointment.paymentId = payment.id;
  db.appointments.push(appointment);
  db.payments.push(payment);
  persist();
  notify('booked', appointment);
  return { appointment, payment };
}

export function setPaymentStatus(payment: Payment, status: PaymentStatus, note?: string) {
  if (payment.status === status) return payment;
  if (!canTransition(payment.status, status))
    throw new HttpError(409, `Não é possível mudar de "${payment.status}" para "${status}"`);
  const at = new Date().toISOString();
  payment.status = status;
  payment.updatedAt = at;
  payment.history.push({ status, at, note });
  const appt = getDb().appointments.find((a) => a.id === payment.appointmentId);
  if (appt && status === 'approved' && appt.status === 'scheduled') {
    appt.status = 'confirmed';
    appt.updatedAt = at;
    notify('confirmed', appt);
  }
  persist();
  return payment;
}

export function cancelAppointment(appt: Appointment, opts: { enforcePolicy: boolean }) {
  const db = getDb();
  if (appt.status === 'cancelled') return appt;
  if (appt.status === 'completed') throw new HttpError(409, 'Atendimento já concluído');
  if (opts.enforcePolicy) {
    const startsAt = new Date(`${appt.date}T${appt.start}:00`).getTime();
    const limit = db.content.paymentPolicy.cancellationHours * 3600000;
    if (startsAt - Date.now() < limit)
      throw new HttpError(409, `Cancelamentos online só até ${db.content.paymentPolicy.cancellationHours}h antes. Fale com o salão.`);
  }
  appt.status = 'cancelled';
  appt.updatedAt = new Date().toISOString();
  const payment = db.payments.find((p) => p.id === appt.paymentId);
  if (payment) {
    if (payment.status === 'pending') setPaymentStatus(payment, 'cancelled', 'Agendamento cancelado');
    else if (payment.status === 'approved') setPaymentStatus(payment, 'refunded', 'Estorno por cancelamento');
  }
  persist();
  notify('cancelled', appt);
  return appt;
}

export function reschedule(appt: Appointment, date: string, start: string, professionalId?: string) {
  if (appt.status === 'cancelled' || appt.status === 'completed')
    throw new HttpError(409, 'Não é possível reagendar este atendimento');
  const service = findService(appt.serviceId);
  const slot = slotsFor(service.id, date, professionalId ?? appt.professionalId, appt.id).find((s) => s.start === start);
  if (!slot) throw new HttpError(409, 'Horário indisponível');
  appt.date = date;
  appt.start = slot.start;
  appt.end = addMinutes(slot.start, service.durationMin);
  appt.professionalId = slot.professionalId;
  appt.updatedAt = new Date().toISOString();
  persist();
  notify('rescheduled', appt);
  return appt;
}

export function publicAppointmentView(appt: Appointment) {
  const db = getDb();
  const payment = db.payments.find((p) => p.id === appt.paymentId);
  return {
    code: appt.code,
    date: appt.date,
    start: appt.start,
    end: appt.end,
    status: appt.status,
    price: appt.price,
    customerName: appt.customer.name,
    service: db.services.find((s) => s.id === appt.serviceId),
    professional: db.professionals.find((p) => p.id === appt.professionalId),
    payment: payment && {
      id: payment.id,
      amount: payment.amount,
      method: payment.method,
      status: payment.status,
      note: payment.history.at(-1)?.note,
    },
    sortKey: toMinutes(appt.start),
  };
}
