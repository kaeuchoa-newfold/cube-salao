import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  addDays,
  formatDate,
  formatDateLong,
  formatDuration,
  formatMoney,
  onlineAmount,
  parseDateISO,
  toDateISO,
  toMinutes,
  type PaymentMethod,
  type Slot,
} from '@cubo/core';
import { ApiError, Button, EmptyState, ErrorState, Skeleton, TextArea, TextInput, useAsync } from '@cubo/ui';
import { api, getSlots, type Reservation } from '../api';
import { useCatalog } from '../catalog';

const STEPS = ['Serviço', 'Profissional', 'Data e horário', 'Seus dados', 'Pagamento'] as const;
const DAYS_AHEAD = 28;
const CUSTOMER_KEY = 'cubo:customer';

interface CustomerForm { name: string; email: string; phone: string; notes: string }

function maskPhone(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
const maskCard = (v: string) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
const maskExpiry = (v: string) => v.replace(/\D/g, '').slice(0, 4).replace(/(\d{2})(?=\d)/, '$1/');

function validateCustomer(c: CustomerForm) {
  const e: Partial<Record<keyof CustomerForm, string>> = {};
  if (c.name.trim().length < 2) e.name = 'Informe seu nome';
  if (!/^\S+@\S+\.\S+$/.test(c.email.trim())) e.email = 'E-mail inválido';
  if (c.phone.replace(/\D/g, '').length < 10) e.phone = 'Telefone com DDD';
  return e;
}

export function Booking() {
  const { services, professionals, categories, content } = useCatalog();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const preselected = services.find((s) => s.id === params.get('servico'));

  const [step, setStep] = useState(() => {
    if (!preselected) return 0;
    return professionals.filter((p) => preselected.professionalIds.includes(p.id)).length <= 1 ? 2 : 1;
  });
  const [serviceId, setServiceId] = useState(preselected?.id ?? '');
  const [professionalId, setProfessionalId] = useState<string>(''); // '' = sem preferência
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [customer, setCustomer] = useState<CustomerForm>(() => {
    const saved = localStorage.getItem(CUSTOMER_KEY);
    return { name: '', email: '', phone: '', notes: '', ...(saved ? JSON.parse(saved) : {}) };
  });
  const [touched, setTouched] = useState(false);
  const policy = content.paymentPolicy;
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [card, setCard] = useState({ number: '', holder: '', expiry: '', cvv: '' });
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');
  const [reservation, setReservation] = useState<Reservation | null>(null);

  const service = services.find((s) => s.id === serviceId);
  const eligiblePros = professionals.filter((p) => service?.professionalIds.includes(p.id));
  const professional = professionals.find((p) => p.id === (slot?.professionalId ?? professionalId));
  const errors = validateCustomer(customer);
  const locked = !!reservation; // reserva criada: escolhas anteriores ficam travadas

  // Se só um profissional faz o serviço, pula a etapa de escolha.
  const skipPro = eligiblePros.length <= 1;

  const go = (n: number) => {
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pickService = (id: string) => {
    setServiceId(id);
    setProfessionalId('');
    setSlot(null);
    const pros = professionals.filter((p) => services.find((s) => s.id === id)?.professionalIds.includes(p.id));
    go(pros.length <= 1 ? 2 : 1);
  };

  const amountOnline = service ? onlineAmount(service.price, policy.depositPercent) : 0;
  const isDeposit = policy.depositPercent < 100;

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    if (!service || !slot) return;
    setSubmitting(true);
    setPayError('');
    try {
      localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ name: customer.name, email: customer.email, phone: customer.phone }));
      let r = reservation;
      if (!r) {
        r = await api.post<Reservation>('/public/bookings', {
          serviceId: service.id,
          professionalId: slot.professionalId,
          date,
          start: slot.start,
          customer,
          notes: customer.notes,
          paymentMethod: method,
        });
        setReservation(r);
      } else if (r.payment && (r.payment.status === 'rejected' || r.payment.method !== method)) {
        r = await api.post<Reservation>(`/public/payments/${r.payment.id}/retry`, { method });
        setReservation(r);
      }
      if (method === 'credit_card' && r.payment) {
        const charged = await api.post<Reservation>(`/public/payments/${r.payment.id}/card`, card);
        setReservation(charged);
        if (charged.payment?.status === 'rejected') {
          setPayError(charged.payment.note ?? 'Pagamento recusado. Tente outro cartão ou pague com Pix.');
          return;
        }
        r = charged;
      }
      navigate(`/reserva/${r.code}`, { state: { pixCode: r.pixCode, fresh: true } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && !reservation) {
        setSlot(null);
        go(2);
      }
      setPayError(err instanceof Error ? err.message : 'Erro inesperado');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="booking wrap">
      <ol className="stepper" aria-label="Etapas do agendamento">
        {STEPS.map((label, i) => {
          if (i === 1 && skipPro && step !== 1) return null;
          const done = i < step;
          return (
            <li key={label} className={i === step ? 'is-current' : done ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
              <button type="button" disabled={!done || locked} onClick={() => go(i)}>
                <span className="num">{String(i + 1).padStart(2, '0')}</span> {label}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="booking__grid">
        <section className="booking__main" aria-live="polite">
          {step === 0 && (
            <>
              <h1 className="display-md">Escolha o serviço</h1>
              {categories.map((cat) => {
                const list = services.filter((s) => s.categoryId === cat.id);
                if (!list.length) return null;
                return (
                  <div key={cat.id} className="choice-group">
                    <span className="eyebrow">{cat.name}</span>
                    <div className="choices">
                      {list.map((s) => (
                        <button key={s.id} type="button" className={`choice ${s.id === serviceId ? 'is-selected' : ''}`} onClick={() => pickService(s.id)}>
                          <span className="choice__title">{s.name}</span>
                          <span className="choice__desc">{s.description}</span>
                          <span className="choice__meta"><span>{formatDuration(s.durationMin)}</span><span className="num">{formatMoney(s.price)}</span></span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {step === 1 && service && (
            <>
              <h1 className="display-md">Com quem?</h1>
              <div className="choices choices--compact">
                <button type="button" className={`choice ${professionalId === '' ? 'is-selected' : ''}`} onClick={() => { setProfessionalId(''); setSlot(null); go(2); }}>
                  <span className="choice__title">Sem preferência</span>
                  <span className="choice__desc">Mostramos todos os horários disponíveis.</span>
                </button>
                {eligiblePros.map((p) => (
                  <button key={p.id} type="button" className={`choice ${professionalId === p.id ? 'is-selected' : ''}`} onClick={() => { setProfessionalId(p.id); setSlot(null); go(2); }}>
                    <span className="choice__title">{p.name}</span>
                    <span className="choice__desc">{p.role}</span>
                  </button>
                ))}
              </div>
              <div className="booking__nav"><Button variant="quiet" onClick={() => go(0)}>← Voltar</Button></div>
            </>
          )}

          {step === 2 && service && (
            <DateTimeStep
              serviceId={service.id}
              professionalId={professionalId || undefined}
              date={date}
              slot={slot}
              onDate={(d) => { setDate(d); setSlot(null); }}
              onSlot={setSlot}
              onBack={() => go(skipPro ? 0 : 1)}
              onNext={() => go(3)}
              notice={payError && !reservation ? payError : ''}
            />
          )}

          {step === 3 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setTouched(true);
                if (!Object.keys(errors).length) go(4);
              }}
              noValidate
            >
              <h1 className="display-md">Seus dados</h1>
              <p className="muted step-sub">Usamos só para confirmar e lembrar você do horário.</p>
              <div className="form-grid">
                <TextInput label="Nome" autoComplete="name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} error={touched ? errors.name : undefined} />
                <TextInput label="E-mail" type="email" autoComplete="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} error={touched ? errors.email : undefined} />
                <TextInput label="Celular" type="tel" inputMode="tel" autoComplete="tel" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: maskPhone(e.target.value) })} error={touched ? errors.phone : undefined} placeholder="(11) 90000-0000" />
                <TextArea label="Observações (opcional)" value={customer.notes} onChange={(e) => setCustomer({ ...customer, notes: e.target.value })} placeholder="Alergias, referências, preferências…" rows={3} />
              </div>
              <div className="booking__nav">
                <Button type="button" variant="quiet" onClick={() => go(2)}>← Voltar</Button>
                <Button type="submit" arrow>Ir para pagamento</Button>
              </div>
            </form>
          )}

          {step === 4 && service && (
            <form onSubmit={submitPayment}>
              <h1 className="display-md">Pagamento</h1>
              <p className="muted step-sub">
                {isDeposit
                  ? `Cobramos ${policy.depositPercent}% agora para garantir o horário. O restante é pago no salão.`
                  : 'Pague agora e chegue só para o atendimento.'}{' '}
                Cancelamento gratuito até {policy.cancellationHours}h antes.
              </p>
              <div className="pay-methods" role="radiogroup" aria-label="Forma de pagamento">
                {([
                  ['pix', 'Pix', 'Aprovação na hora'],
                  ['credit_card', 'Cartão de crédito', 'Visa, Mastercard, Elo'],
                  ...(policy.allowOnSite ? [['on_site', 'Pagar no salão', 'Sem cobrança agora']] : []),
                ] as [PaymentMethod, string, string][]).map(([m, label, hint]) => (
                  <label key={m} className={`pay-method ${method === m ? 'is-selected' : ''}`}>
                    <input type="radio" name="method" value={m} checked={method === m} onChange={() => { setMethod(m); setPayError(''); }} />
                    <span className="pay-method__title">{label}</span>
                    <span className="pay-method__hint muted">{hint}</span>
                  </label>
                ))}
              </div>

              {method === 'credit_card' && (
                <div className="form-grid card-form">
                  <TextInput label="Número do cartão" inputMode="numeric" autoComplete="cc-number" value={card.number} onChange={(e) => setCard({ ...card, number: maskCard(e.target.value) })} placeholder="0000 0000 0000 0000" required />
                  <TextInput label="Nome impresso" autoComplete="cc-name" value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value.toUpperCase() })} required />
                  <div className="form-row">
                    <TextInput label="Validade" inputMode="numeric" autoComplete="cc-exp" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: maskExpiry(e.target.value) })} placeholder="MM/AA" required />
                    <TextInput label="CVV" inputMode="numeric" autoComplete="cc-csc" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })} required />
                  </div>
                  <p className="field__hint">Ambiente de testes: cartões terminados em 0002 são recusados.</p>
                </div>
              )}
              {method === 'pix' && <p className="notice">Na próxima tela você recebe o código Pix copia e cola. O horário fica reservado enquanto aguardamos o pagamento.</p>}
              {method === 'on_site' && <p className="notice">Você paga {formatMoney(service.price)} no dia, no salão.</p>}

              {payError && <p className="notice notice--err" role="alert" style={{ marginTop: 'var(--s-4)' }}>{payError}</p>}

              <div className="booking__nav">
                {!locked ? <Button type="button" variant="quiet" onClick={() => go(3)}>← Voltar</Button> : <span />}
                <Button type="submit" size="lg" loading={submitting} arrow>
                  {method === 'on_site' ? 'Confirmar agendamento' : `Pagar ${formatMoney(amountOnline)}`}
                </Button>
              </div>
            </form>
          )}
        </section>

        <Summary
          serviceName={service?.name}
          duration={service?.durationMin}
          price={service?.price}
          professional={professional?.name ?? (service && step > 1 ? 'Sem preferência' : undefined)}
          date={date}
          start={slot?.start}
          deposit={step === 4 && method !== 'on_site' && isDeposit ? amountOnline : undefined}
        />
      </div>
    </div>
  );
}

function Summary(p: { serviceName?: string; duration?: number; price?: number; professional?: string; date?: string; start?: string; deposit?: number }) {
  if (!p.serviceName) return <aside className="summary summary--empty" aria-label="Resumo"><span className="eyebrow">Resumo</span><p className="muted">Escolha um serviço para começar.</p></aside>;
  return (
    <aside className="summary" aria-label="Resumo do agendamento">
      <span className="eyebrow">Resumo</span>
      <dl>
        <div><dt>Serviço</dt><dd>{p.serviceName}<span className="muted"> · {formatDuration(p.duration!)}</span></dd></div>
        {p.professional && <div><dt>Profissional</dt><dd>{p.professional}</dd></div>}
        {p.date && <div><dt>Data</dt><dd style={{ textTransform: 'capitalize' }}>{formatDateLong(p.date)}{p.start && `, ${p.start}`}</dd></div>}
      </dl>
      <div className="summary__total">
        <span>Total</span>
        <span className="num">{formatMoney(p.price!)}</span>
      </div>
      {p.deposit !== undefined && <div className="summary__deposit muted"><span>Agora</span><span className="num">{formatMoney(p.deposit)}</span></div>}
    </aside>
  );
}

function DateTimeStep(props: {
  serviceId: string;
  professionalId?: string;
  date: string;
  slot: Slot | null;
  onDate: (d: string) => void;
  onSlot: (s: Slot) => void;
  onBack: () => void;
  onNext: () => void;
  notice?: string;
}) {
  const today = toDateISO(new Date());
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)), [today]);
  const date = props.date || days[0];
  useEffect(() => {
    if (!props.date) props.onDate(days[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { data, error, loading, reload } = useAsync(() => getSlots(props.serviceId, date, props.professionalId), [props.serviceId, date, props.professionalId]);

  // "Sem preferência": um horário por início, com o primeiro profissional livre.
  const slots = useMemo(() => {
    const seen = new Set<string>();
    return (data ?? []).filter((s) => (seen.has(s.start) ? false : (seen.add(s.start), true)));
  }, [data]);
  const periods = [
    ['Manhã', slots.filter((s) => toMinutes(s.start) < 12 * 60)],
    ['Tarde', slots.filter((s) => toMinutes(s.start) >= 12 * 60 && toMinutes(s.start) < 18 * 60)],
    ['Noite', slots.filter((s) => toMinutes(s.start) >= 18 * 60)],
  ] as const;

  return (
    <>
      <h1 className="display-md">Quando?</h1>
      {props.notice && <p className="notice notice--err" role="alert">{props.notice}</p>}
      <div className="days" role="listbox" aria-label="Datas">
        {days.map((d) => {
          const dt = parseDateISO(d);
          return (
            <button key={d} type="button" role="option" aria-selected={d === date} className={`day ${d === date ? 'is-selected' : ''}`} onClick={() => props.onDate(d)}>
              <span className="day__wd">{d === today ? 'Hoje' : dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
              <span className="day__n num">{dt.getDate()}</span>
              <span className="day__m">{formatDate(d, { month: 'short' }).replace('.', '')}</span>
            </button>
          );
        })}
      </div>

      <div className="slots-area">
        {loading && <div className="slots">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={44} />)}</div>}
        {error && <ErrorState text={error.message} onRetry={reload} />}
        {!loading && !error && slots.length === 0 && (
          <EmptyState title="Sem horários neste dia" text="Tente outra data ou outro profissional." />
        )}
        {!loading && !error && periods.map(([label, list]) =>
          list.length ? (
            <div key={label} className="slot-period">
              <span className="eyebrow">{label}</span>
              <div className="slots">
                {list.map((s) => (
                  <button key={s.start} type="button" className={`slot num ${props.slot?.start === s.start ? 'is-selected' : ''}`} onClick={() => props.onSlot(s)} aria-pressed={props.slot?.start === s.start}>
                    {s.start}
                  </button>
                ))}
              </div>
            </div>
          ) : null,
        )}
      </div>

      <div className="booking__nav">
        <Button variant="quiet" onClick={props.onBack}>← Voltar</Button>
        <Button disabled={!props.slot} onClick={props.onNext} arrow>Continuar</Button>
      </div>
    </>
  );
}
