import { useMemo, useState } from 'react';
import {
  addDays,
  APPOINTMENT_STATUS_LABEL,
  formatDate,
  formatDateLong,
  formatDuration,
  formatMoney,
  parseDateISO,
  PAYMENT_METHOD_LABEL,
  startOfWeek,
  toDateISO,
  toMinutes,
  type PaymentMethod,
  type Slot,
} from '@cubo/core';
import { AppointmentBadge, Button, EmptyState, ErrorState, PaymentBadge, Select, Sheet, Skeleton, TextArea, TextInput, useAsync, useToast } from '@cubo/ui';
import { api, type AdminAppointment } from '../api';
import { useData } from '../data';
import { PageHead } from '../kit';

type View = 'day' | 'week' | 'month';
const DAY_START = 8 * 60;
const DAY_END = 21 * 60;
const PX_PER_MIN = 1.1;

function rangeOf(view: View, date: string): [string, string] {
  if (view === 'day') return [date, date];
  if (view === 'week') {
    const s = startOfWeek(date);
    return [s, addDays(s, 6)];
  }
  const first = date.slice(0, 8) + '01';
  const s = startOfWeek(first);
  return [s, addDays(s, 41)];
}

export function Agenda() {
  const { professionals, serviceName, proName } = useData();
  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(toDateISO(new Date()));
  const [pro, setPro] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AdminAppointment | null>(null);
  const [creating, setCreating] = useState<{ date: string; professionalId?: string } | null>(null);
  const [from, to] = rangeOf(view, date);
  const { data, error, loading, reload } = useAsync(
    () => api.get<AdminAppointment[]>(`/admin/appointments?from=${from}&to=${to}${query ? `&q=${encodeURIComponent(query)}` : ''}`),
    [from, to, query],
  );
  const appts = useMemo(() => (data ?? []).filter((a) => !pro || a.professionalId === pro), [data, pro]);
  const visiblePros = professionals.filter((p) => p.active && (!pro || p.id === pro));

  const shift = (dir: number) => {
    if (view === 'day') setDate(addDays(date, dir));
    else if (view === 'week') setDate(addDays(date, dir * 7));
    else {
      const d = parseDateISO(date);
      d.setDate(1);
      d.setMonth(d.getMonth() + dir);
      setDate(toDateISO(d));
    }
  };

  const title =
    view === 'day' ? formatDateLong(date)
    : view === 'week' ? `${formatDate(from)} – ${formatDate(to)}`
    : parseDateISO(date).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  const onSaved = () => {
    setSelected(null);
    setCreating(null);
    reload();
  };

  return (
    <div className="pad">
      <PageHead eyebrow="Agenda" title={title} actions={<Button onClick={() => setCreating({ date })}>Novo agendamento</Button>} />

      <div className="toolbar">
        <div className="seg" role="tablist" aria-label="Visualização">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
              {{ day: 'Dia', week: 'Semana', month: 'Mês' }[v]}
            </button>
          ))}
        </div>
        <div className="row">
          <Button variant="ghost" size="sm" onClick={() => shift(-1)} aria-label="Anterior">←</Button>
          <Button variant="ghost" size="sm" onClick={() => setDate(toDateISO(new Date()))}>Hoje</Button>
          <Button variant="ghost" size="sm" onClick={() => shift(1)} aria-label="Próximo">→</Button>
        </div>
        <select className="select select--sm" value={pro} onChange={(e) => setPro(e.target.value)} aria-label="Profissional">
          <option value="">Todos os profissionais</option>
          {professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input className="input input--sm" type="search" placeholder="Buscar cliente ou código" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar" />
        <div className="legend">
          <span><i className="lg lg--scheduled" /> Agendado</span>
          <span><i className="lg lg--confirmed" /> Confirmado</span>
          <span><i className="lg lg--completed" /> Concluído</span>
        </div>
      </div>

      {error && <ErrorState text={error.message} onRetry={reload} />}
      {loading && !data && <Skeleton h={480} />}
      {data && (
        <>
          {view === 'day' && (
            <Timeline
              columns={visiblePros.map((p) => ({ key: p.id, label: p.name, sub: p.role, items: appts.filter((a) => a.professionalId === p.id && a.date === date) }))}
              onPick={setSelected}
              onEmpty={(key) => setCreating({ date, professionalId: key })}
              label={(a) => serviceName(a.serviceId)}
              isToday={date === toDateISO(new Date())}
            />
          )}
          {view === 'week' && (
            <Timeline
              columns={Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({
                key: d,
                label: parseDateISO(d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
                sub: formatDate(d),
                items: appts.filter((a) => a.date === d),
                today: d === toDateISO(new Date()),
              }))}
              onPick={setSelected}
              onEmpty={(key) => setCreating({ date: key })}
              label={(a) => `${proName(a.professionalId).split(' ')[0]} · ${serviceName(a.serviceId)}`}
            />
          )}
          {view === 'month' && <Month from={from} month={date.slice(0, 7)} appts={appts} onDay={(d) => { setDate(d); setView('day'); }} />}
          {view !== 'month' && appts.length === 0 && !query && <p className="muted" style={{ marginTop: 'var(--s-4)' }}>Nenhum agendamento neste período. Clique num horário vazio para criar.</p>}
          {query && appts.length === 0 && <EmptyState title="Nada encontrado" text={`Nenhum agendamento para “${query}” neste período.`} />}
        </>
      )}

      {selected && <AppointmentSheet appt={selected} onClose={() => setSelected(null)} onSaved={onSaved} />}
      {creating && <NewAppointmentSheet initial={creating} onClose={() => setCreating(null)} onSaved={onSaved} />}
    </div>
  );
}

interface Col { key: string; label: string; sub?: string; items: AdminAppointment[]; today?: boolean }

function Timeline({ columns, onPick, onEmpty, label, isToday }: { columns: Col[]; onPick: (a: AdminAppointment) => void; onEmpty: (key: string) => void; label: (a: AdminAppointment) => string; isToday?: boolean }) {
  const hours: number[] = [];
  for (let m = DAY_START; m < DAY_END; m += 60) hours.push(m);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const height = (DAY_END - DAY_START) * PX_PER_MIN;
  return (
    <div className="timeline" style={{ ['--cols' as string]: columns.length }}>
      <div className="timeline__head">
        <div />
        {columns.map((c) => (
          <div key={c.key} className={`timeline__colhead ${c.today ? 'is-today' : ''}`}>
            <strong>{c.label}</strong>{c.sub && <span className="muted">{c.sub}</span>}
          </div>
        ))}
      </div>
      <div className="timeline__body" style={{ height }}>
        <div className="timeline__hours">
          {hours.map((m) => <span key={m} style={{ top: (m - DAY_START) * PX_PER_MIN }} className="num">{String(m / 60).padStart(2, '0')}:00</span>)}
        </div>
        {columns.map((c) => (
          <div key={c.key} className="timeline__col" onClick={(e) => e.target === e.currentTarget && onEmpty(c.key)} title="Clique para agendar">
            {hours.map((m) => <div key={m} className="timeline__line" style={{ top: (m - DAY_START) * PX_PER_MIN }} />)}
            {c.items.map((a) => {
              const top = (toMinutes(a.start) - DAY_START) * PX_PER_MIN;
              const h = (toMinutes(a.end) - toMinutes(a.start)) * PX_PER_MIN;
              return (
                <button key={a.id} className={`event event--${a.status}`} style={{ top, height: h }} onClick={() => onPick(a)}>
                  <span className="event__time num">{a.start}</span>
                  <span className="event__name">{a.customer.name}</span>
                  {h > 44 && <span className="event__sub">{label(a)}</span>}
                </button>
              );
            })}
            {(isToday || c.today) && nowMin > DAY_START && nowMin < DAY_END && <div className="timeline__now" style={{ top: (nowMin - DAY_START) * PX_PER_MIN }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

function Month({ from, month, appts, onDay }: { from: string; month: string; appts: AdminAppointment[]; onDay: (d: string) => void }) {
  const today = toDateISO(new Date());
  return (
    <div className="month">
      {['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d) => <div key={d} className="month__wd eyebrow">{d}</div>)}
      {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((d) => {
        const list = appts.filter((a) => a.date === d && a.status !== 'cancelled');
        const out = !d.startsWith(month);
        return (
          <button key={d} className={`month__cell ${out ? 'is-out' : ''} ${d === today ? 'is-today' : ''}`} onClick={() => onDay(d)}>
            <span className="month__n num">{Number(d.slice(8))}</span>
            {list.length > 0 && (
              <>
                <span className="month__count num">{list.length}</span>
                <span className="month__bar" style={{ width: `${Math.min(100, list.length * 10)}%` }} />
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SlotPicker({ serviceId, date, professionalId, ignore, value, onChange }: { serviceId: string; date: string; professionalId?: string; ignore?: string; value: string; onChange: (s: Slot | null) => void }) {
  const { data, loading, error } = useAsync(
    () => (serviceId && date ? api.get<Slot[]>(`/admin/availability?serviceId=${serviceId}&date=${date}${professionalId ? `&professionalId=${professionalId}` : ''}${ignore ? `&ignore=${ignore}` : ''}`) : Promise.resolve([])),
    [serviceId, date, professionalId, ignore],
  );
  const seen = new Set<string>();
  const slots = (data ?? []).filter((s) => (seen.has(s.start) ? false : (seen.add(s.start), true)));
  return (
    <div className="field">
      <span className="field__label">Horário</span>
      {loading ? <Skeleton h={40} /> : error ? <span className="field__error">{error.message}</span> : slots.length === 0 ? <span className="field__hint">Sem horários livres nesta data.</span> : (
        <div className="slot-grid">
          {slots.map((s) => (
            <button type="button" key={s.start} className={`slot-chip num ${value === s.start ? 'is-on' : ''}`} onClick={() => onChange(s)}>{s.start}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function AppointmentSheet({ appt, onClose, onSaved }: { appt: AdminAppointment; onClose: () => void; onSaved: () => void }) {
  const { serviceName, proName, professionals, services } = useData();
  const toast = useToast();
  const [mode, setMode] = useState<'view' | 'reschedule' | 'cancel'>('view');
  const [date, setDate] = useState(appt.date);
  const [proId, setProId] = useState(appt.professionalId);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notes, setNotes] = useState(appt.notes ?? '');
  const [busy, setBusy] = useState(false);
  const service = services.find((s) => s.id === appt.serviceId);
  const closed = appt.status === 'cancelled' || appt.status === 'completed';

  async function patch(body: object, msg: string) {
    setBusy(true);
    try {
      await api.patch(`/admin/appointments/${appt.id}`, body);
      toast(msg);
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Erro', { error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={appt.customer.name}
      onClose={onClose}
      footer={
        mode === 'reschedule' ? (
          <>
            <Button variant="quiet" onClick={() => setMode('view')}>Voltar</Button>
            <Button disabled={!slot} loading={busy} onClick={() => patch({ date, start: slot!.start, professionalId: proId }, 'Reagendado')}>Confirmar novo horário</Button>
          </>
        ) : mode === 'cancel' ? (
          <>
            <Button variant="quiet" onClick={() => setMode('view')}>Manter</Button>
            <Button variant="danger" loading={busy} onClick={() => patch({ status: 'cancelled' }, 'Agendamento cancelado')}>Cancelar atendimento</Button>
          </>
        ) : !closed ? (
          <>
            <Button variant="quiet" onClick={() => setMode('cancel')}>Cancelar</Button>
            <Button variant="ghost" onClick={() => setMode('reschedule')}>Reagendar</Button>
            {appt.status === 'scheduled' && <Button loading={busy} onClick={() => patch({ status: 'confirmed' }, 'Confirmado')}>Confirmar</Button>}
            {appt.status === 'confirmed' && <Button loading={busy} onClick={() => patch({ status: 'completed' }, 'Atendimento concluído')}>Concluir</Button>}
          </>
        ) : undefined
      }
    >
      <div className="row"><AppointmentBadge status={appt.status} /><span className="muted num">#{appt.code}</span></div>

      {mode === 'view' && (
        <>
          <dl className="details">
            <div><dt>Serviço</dt><dd>{serviceName(appt.serviceId)} <span className="muted">· {formatDuration(service?.durationMin ?? 0)}</span></dd></div>
            <div><dt>Profissional</dt><dd>{proName(appt.professionalId)}</dd></div>
            <div><dt>Quando</dt><dd style={{ textTransform: 'capitalize' }}>{formatDateLong(appt.date)} · <span className="num">{appt.start}–{appt.end}</span></dd></div>
            <div><dt>Valor</dt><dd className="num">{formatMoney(appt.price)}</dd></div>
            <div><dt>Pagamento</dt><dd>{appt.payment ? <><PaymentBadge status={appt.payment.status} /> <span className="muted">· {PAYMENT_METHOD_LABEL[appt.payment.method]} · {formatMoney(appt.payment.amount)}</span></> : '—'}</dd></div>
            <div><dt>Telefone</dt><dd><a href={`tel:${appt.customer.phone}`}>{appt.customer.phone}</a></dd></div>
            <div><dt>E-mail</dt><dd><a href={`mailto:${appt.customer.email}`}>{appt.customer.email}</a></dd></div>
          </dl>
          <TextArea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          {notes !== (appt.notes ?? '') && <Button variant="ghost" size="sm" loading={busy} onClick={() => patch({ notes }, 'Observações salvas')}>Salvar observações</Button>}
          {appt.status === 'confirmed' && <Button variant="quiet" size="sm" onClick={() => patch({ status: 'no_show' }, 'Marcado como não compareceu')}>Marcar como não compareceu</Button>}
        </>
      )}

      {mode === 'reschedule' && (
        <>
          <TextInput label="Nova data" type="date" value={date} min={toDateISO(new Date())} onChange={(e) => { setDate(e.target.value); setSlot(null); }} />
          <Select label="Profissional" value={proId} onChange={(e) => { setProId(e.target.value); setSlot(null); }}>
            {professionals.filter((p) => service?.professionalIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <SlotPicker serviceId={appt.serviceId} date={date} professionalId={proId} ignore={appt.id} value={slot?.start ?? ''} onChange={setSlot} />
        </>
      )}

      {mode === 'cancel' && (
        <p className="notice notice--err">
          O horário será liberado.{' '}
          {appt.payment?.status === 'approved' ? `O pagamento de ${formatMoney(appt.payment.amount)} será estornado.` : appt.payment?.status === 'pending' ? 'A cobrança pendente será cancelada.' : ''}
        </p>
      )}

      {closed && <p className="muted">Atendimento {APPOINTMENT_STATUS_LABEL[appt.status].toLowerCase()} — sem ações disponíveis.</p>}
    </Sheet>
  );
}

function NewAppointmentSheet({ initial, onClose, onSaved }: { initial: { date: string; professionalId?: string }; onClose: () => void; onSaved: () => void }) {
  const { services, professionals } = useData();
  const toast = useToast();
  const [serviceId, setServiceId] = useState(services.find((s) => s.active && (!initial.professionalId || s.professionalIds.includes(initial.professionalId)))?.id ?? '');
  const [proId, setProId] = useState(initial.professionalId ?? '');
  const [date, setDate] = useState(initial.date);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '' });
  const [method, setMethod] = useState<PaymentMethod>('on_site');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const service = services.find((s) => s.id === serviceId);
  const pros = professionals.filter((p) => service?.professionalIds.includes(p.id));

  async function save() {
    setBusy(true);
    setError('');
    try {
      await api.post('/admin/appointments', { serviceId, professionalId: slot?.professionalId, date, start: slot?.start, customer, notes, paymentMethod: method, status: 'confirmed' });
      toast('Agendamento criado');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Novo agendamento" onClose={onClose} footer={<><Button variant="quiet" onClick={onClose}>Cancelar</Button><Button disabled={!slot} loading={busy} onClick={save}>Agendar</Button></>}>
      <Select label="Serviço" value={serviceId} onChange={(e) => { setServiceId(e.target.value); setProId(''); setSlot(null); }}>
        {services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name} · {formatDuration(s.durationMin)} · {formatMoney(s.price)}</option>)}
      </Select>
      <Select label="Profissional" value={proId} onChange={(e) => { setProId(e.target.value); setSlot(null); }}>
        <option value="">Qualquer disponível</option>
        {pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </Select>
      <TextInput label="Data" type="date" value={date} min={toDateISO(new Date())} onChange={(e) => { setDate(e.target.value); setSlot(null); }} />
      <SlotPicker serviceId={serviceId} date={date} professionalId={proId || undefined} value={slot?.start ?? ''} onChange={setSlot} />
      <TextInput label="Cliente" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
      <div className="form-row">
        <TextInput label="Telefone" type="tel" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} />
        <TextInput label="E-mail" type="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} />
      </div>
      <Select label="Pagamento" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
        <option value="on_site">No salão</option>
        <option value="pix">Pix (link enviado ao cliente)</option>
        <option value="credit_card">Cartão (link enviado ao cliente)</option>
      </Select>
      <TextArea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      {error && <p className="notice notice--err" role="alert">{error}</p>}
    </Sheet>
  );
}
