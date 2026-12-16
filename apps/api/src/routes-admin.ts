import {
  addDays,
  computeInsights,
  toDateISO,
  type Product,
  type Service,
  type SiteContent,
  type StockMovement,
} from '@cubo/core';
import { HttpError, required, type Router } from './http.ts';
import { login, logout, requireAdmin } from './auth.ts';
import { getDb, newId, persist, reset } from './store.ts';
import {
  cancelAppointment,
  createBooking,
  findAppointment,
  findPayment,
  gateway,
  reschedule,
  setPaymentStatus,
  slotsFor,
} from './domain.ts';

const pick = <T extends object>(src: any, keys: (keyof T)[]): Partial<T> =>
  Object.fromEntries(keys.filter((k) => src?.[k] !== undefined).map((k) => [k, src[k]])) as Partial<T>;

function validateService(s: Partial<Service>) {
  if (s.name !== undefined && !s.name.trim()) throw new HttpError(400, 'Nome é obrigatório');
  if (s.durationMin !== undefined && (!Number.isInteger(s.durationMin) || s.durationMin < 15 || s.durationMin % 15))
    throw new HttpError(400, 'Duração deve ser múltiplo de 15 minutos');
  if (s.price !== undefined && (!Number.isInteger(s.price) || s.price < 0)) throw new HttpError(400, 'Preço inválido');
}

/** Rotas do painel administrativo. Todas exigem sessão, exceto o login. */
export function adminRoutes(r: Router) {
  const A = requireAdmin;

  r.post('/api/admin/login', ({ body }) => login(body?.email, body?.password));
  r.post('/api/admin/logout', (ctx) => logout(ctx), A);
  r.post('/api/admin/reset', async () => (await reset(), { ok: true }), A);

  r.get('/api/admin/bootstrap', () => {
    const db = getDb();
    return { categories: db.categories, services: db.services, professionals: db.professionals };
  }, A);

  // Dashboard e insights
  r.get('/api/admin/dashboard', ({ query }) => {
    const db = getDb();
    const today = query.get('date') ?? toDateISO(new Date());
    const monthStart = today.slice(0, 8) + '01';
    const prevMonthEnd = addDays(monthStart, -1);
    const prevMonthStart = prevMonthEnd.slice(0, 8) + '01';
    const sameDayPrev = addDays(prevMonthStart, Number(today.slice(8)) - 1);
    const todayAppointments = db.appointments
      .filter((a) => a.date === today)
      .sort((a, b) => a.start.localeCompare(b.start));
    return {
      date: today,
      today: computeInsights(db, today, today),
      month: computeInsights(db, monthStart, today),
      previousMonth: computeInsights(db, prevMonthStart, sameDayPrev < prevMonthEnd ? sameDayPrev : prevMonthEnd),
      last30: computeInsights(db, addDays(today, -29), today),
      todayAppointments,
      lowStock: db.products.filter((p) => p.quantity <= p.minQuantity),
      payments: db.payments.filter((p) => p.status === 'pending').slice(-5),
    };
  }, A);

  r.get('/api/admin/insights', ({ query }) => {
    const to = query.get('to') ?? toDateISO(new Date());
    const from = query.get('from') ?? addDays(to, -29);
    if (from > to) throw new HttpError(400, 'Período inválido');
    return computeInsights(getDb(), from, to);
  }, A);

  // Agenda
  r.get('/api/admin/appointments', ({ query }) => {
    const from = query.get('from') ?? '0000';
    const to = query.get('to') ?? '9999';
    const q = query.get('q')?.toLowerCase();
    const db = getDb();
    return db.appointments
      .filter((a) => a.date >= from && a.date <= to)
      .filter((a) => !q || a.customer.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q))
      .map((a) => ({ ...a, payment: db.payments.find((p) => p.id === a.paymentId) }))
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  }, A);

  r.get('/api/admin/availability', ({ query }) =>
    slotsFor(
      required(query.get('serviceId'), 'serviceId é obrigatório'),
      required(query.get('date'), 'date é obrigatório'),
      query.get('professionalId') ?? undefined,
      query.get('ignore') ?? undefined,
    ), A);

  r.post('/api/admin/appointments', ({ body }) => createBooking(body ?? {}, { source: 'admin' }).appointment, A);

  r.patch('/api/admin/appointments/:id', ({ params, body }) => {
    const appt = findAppointment(params.id);
    if (body?.status === 'cancelled') return cancelAppointment(appt, { enforcePolicy: false });
    if (body?.date || body?.start || body?.professionalId)
      reschedule(appt, body.date ?? appt.date, body.start ?? appt.start, body.professionalId);
    if (body?.status) {
      if (!['scheduled', 'confirmed', 'completed', 'no_show'].includes(body.status)) throw new HttpError(400, 'Status inválido');
      if (appt.status === 'cancelled') throw new HttpError(409, 'Agendamento cancelado');
      appt.status = body.status;
    }
    if (body?.notes !== undefined) appt.notes = body.notes;
    appt.updatedAt = new Date().toISOString();
    persist();
    return appt;
  }, A);

  // Pagamentos
  r.get('/api/admin/payments', ({ query }) => {
    const db = getDb();
    const status = query.get('status');
    return db.payments
      .filter((p) => !status || p.status === status)
      .map((p) => {
        const a = db.appointments.find((x) => x.id === p.appointmentId);
        return { ...p, appointment: a && { id: a.id, code: a.code, date: a.date, start: a.start, customer: a.customer, serviceId: a.serviceId } };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, A);

  r.post('/api/admin/payments/:id/status', async ({ params, body }) => {
    const p = findPayment(params.id);
    const status = required(body?.status, 'status é obrigatório');
    if (status === 'refunded' && p.method !== 'on_site') await gateway.refund(p);
    return setPaymentStatus(p, status, body?.note ?? 'Alterado no painel');
  }, A);

  // Catálogo e conteúdo
  r.post('/api/admin/services', ({ body }) => {
    const data = pick<Service>(body, ['name', 'description', 'categoryId', 'durationMin', 'price', 'professionalIds', 'active']);
    validateService(data);
    const s: Service = {
      id: newId('svc'),
      name: required(data.name, 'Nome é obrigatório'),
      description: data.description ?? '',
      categoryId: required(data.categoryId, 'Categoria é obrigatória'),
      durationMin: required(data.durationMin, 'Duração é obrigatória'),
      price: required(data.price, 'Preço é obrigatório'),
      professionalIds: data.professionalIds ?? [],
      active: data.active ?? true,
    };
    getDb().services.push(s);
    persist();
    return s;
  }, A);

  r.put('/api/admin/services/:id', ({ params, body }) => {
    const s = getDb().services.find((x) => x.id === params.id);
    if (!s) throw new HttpError(404, 'Serviço não encontrado');
    const data = pick<Service>(body, ['name', 'description', 'categoryId', 'durationMin', 'price', 'professionalIds', 'active']);
    validateService(data);
    Object.assign(s, data);
    persist();
    return s;
  }, A);

  r.delete('/api/admin/services/:id', ({ params }) => {
    const db = getDb();
    if (db.appointments.some((a) => a.serviceId === params.id))
      throw new HttpError(409, 'Serviço tem agendamentos. Desative-o em vez de excluir.');
    db.services = db.services.filter((s) => s.id !== params.id);
    persist();
  }, A);

  r.get('/api/admin/content', () => getDb().content, A);
  r.put('/api/admin/content', ({ body }) => {
    const db = getDb();
    const data = pick<SiteContent>(body, ['heroTitle', 'heroSubtitle', 'aboutTitle', 'aboutText', 'highlights', 'address', 'phone', 'instagram', 'openingHoursText', 'heroImageUrl', 'paymentPolicy']);
    if (data.paymentPolicy) {
      const pct = Number(data.paymentPolicy.depositPercent);
      if (!(pct >= 0 && pct <= 100)) throw new HttpError(400, 'Percentual de sinal deve ficar entre 0 e 100');
    }
    db.content = { ...db.content, ...data };
    persist();
    return db.content;
  }, A);

  // Estoque
  r.get('/api/admin/products', () => getDb().products, A);
  r.post('/api/admin/products', ({ body }) => {
    const data = pick<Product>(body, ['name', 'sku', 'category', 'unit', 'quantity', 'minQuantity', 'cost']);
    const p: Product = {
      id: newId('prd'),
      name: required(data.name?.trim(), 'Nome é obrigatório'),
      sku: data.sku ?? '',
      category: data.category ?? 'insumo',
      unit: data.unit ?? 'un',
      quantity: Number(data.quantity ?? 0),
      minQuantity: Number(data.minQuantity ?? 0),
      cost: Number(data.cost ?? 0),
    };
    getDb().products.push(p);
    persist();
    return p;
  }, A);
  r.put('/api/admin/products/:id', ({ params, body }) => {
    const p = getDb().products.find((x) => x.id === params.id);
    if (!p) throw new HttpError(404, 'Produto não encontrado');
    Object.assign(p, pick<Product>(body, ['name', 'sku', 'category', 'unit', 'minQuantity', 'cost']));
    persist();
    return p;
  }, A);

  r.get('/api/admin/stock-movements', ({ query }) => {
    const productId = query.get('productId');
    return getDb()
      .stockMovements.filter((m) => !productId || m.productId === productId)
      .sort((a, b) => b.at.localeCompare(a.at));
  }, A);
  r.post('/api/admin/stock-movements', ({ body }) => {
    const db = getDb();
    const p = db.products.find((x) => x.id === body?.productId);
    if (!p) throw new HttpError(404, 'Produto não encontrado');
    const type = body?.type as StockMovement['type'];
    const qty = Number(body?.quantity);
    if (!['in', 'out', 'adjust'].includes(type)) throw new HttpError(400, 'Tipo inválido');
    if (!Number.isFinite(qty) || qty < 0 || (type !== 'adjust' && qty === 0)) throw new HttpError(400, 'Quantidade inválida');
    const next = type === 'in' ? p.quantity + qty : type === 'out' ? p.quantity - qty : qty;
    if (next < 0) throw new HttpError(409, `Saldo insuficiente (disponível: ${p.quantity})`);
    p.quantity = next;
    const m: StockMovement = { id: newId('mov'), productId: p.id, type, quantity: qty, reason: body?.reason?.trim() || '—', at: new Date().toISOString() };
    db.stockMovements.push(m);
    persist();
    return { product: p, movement: m };
  }, A);
}
