import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { formatDateLong, formatDuration, formatMoney, PAYMENT_METHOD_LABEL } from '@cubo/core';
import { AppointmentBadge, Button, ErrorState, PaymentBadge, Skeleton, TextInput, useAsync, useToast } from '@cubo/ui';
import { api, getReservation, type Reservation as R } from '../api';
import { useCatalog } from '../catalog';

function icsFor(r: R, address: string) {
  const dt = (t: string) => `${r.date.replace(/-/g, '')}T${t.replace(':', '')}00`;
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CUBO//Agendamento//PT', 'BEGIN:VEVENT',
    `UID:${r.code}@cubo`, `DTSTART:${dt(r.start)}`, `DTEND:${dt(r.end)}`,
    `SUMMARY:CUBO — ${r.service.name}`, `LOCATION:${address}`, `DESCRIPTION:Reserva ${r.code} com ${r.professional.name}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
}

export function Reservation() {
  const { code = '' } = useParams();
  const location = useLocation();
  const toast = useToast();
  const { content } = useCatalog();
  const nav = (location.state ?? {}) as { pixCode?: string; fresh?: boolean };
  const [pixCode, setPixCode] = useState(nav.pixCode);
  const { data: r, error, loading, reload, setData } = useAsync(() => getReservation(code), [code]);
  const [busy, setBusy] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function act(name: string, fn: () => Promise<R>, okMsg?: string) {
    setBusy(name);
    try {
      const next = await fn();
      setData(next);
      if (next.pixCode) setPixCode(next.pixCode);
      if (okMsg) toast(okMsg);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Erro', { error: true });
    } finally {
      setBusy('');
    }
  }

  if (loading && !r) return <div className="wrap page-pad confirm"><Skeleton h={48} w="60%" /><Skeleton h={200} /></div>;
  if (error) return <div className="wrap page-pad">{error.message.includes('não encontrado') ? <ErrorState text="Não encontramos essa reserva. Confira o código." /> : <ErrorState text={error.message} onRetry={reload} />}<Link to="/reserva" className="btn btn--ghost">Buscar outra reserva</Link></div>;
  if (!r) return null;

  const pay = r.payment;
  const cancelled = r.status === 'cancelled';
  const pixPending = pay?.method === 'pix' && pay.status === 'pending';
  const rejected = pay?.status === 'rejected';
  const title = cancelled ? 'Reserva cancelada' : pixPending ? 'Falta só o Pix' : rejected ? 'Pagamento não aprovado' : nav.fresh ? 'Tudo certo.' : 'Sua reserva';

  return (
    <div className="wrap page-pad confirm">
      <div className="confirm__head">
        <span className="eyebrow">Reserva {r.code}</span>
        <h1 className="display-lg">{title}</h1>
        {!cancelled && !pixPending && !rejected && (
          <p className="lead">{r.customerName.split(' ')[0]}, te esperamos <span style={{ textTransform: 'lowercase' }}>{formatDateLong(r.date)}</span>, às {r.start}.</p>
        )}
      </div>

      <div className="confirm__grid">
        <div className="ticket">
          <div className="ticket__row"><span className="eyebrow">Serviço</span><strong>{r.service.name}</strong><span className="muted">{formatDuration(r.service.durationMin)}</span></div>
          <div className="ticket__row"><span className="eyebrow">Profissional</span><strong>{r.professional.name}</strong><span className="muted">{r.professional.role}</span></div>
          <div className="ticket__row"><span className="eyebrow">Quando</span><strong style={{ textTransform: 'capitalize' }}>{formatDateLong(r.date)}</strong><span className="muted num">{r.start} – {r.end}</span></div>
          <div className="ticket__row"><span className="eyebrow">Onde</span><strong>{content.address}</strong></div>
          <div className="ticket__row ticket__row--status">
            <span className="eyebrow">Status</span>
            <AppointmentBadge status={r.status} />
          </div>
          {pay && (
            <div className="ticket__row ticket__row--status">
              <span className="eyebrow">Pagamento</span>
              <span><PaymentBadge status={pay.status} /> <span className="muted">· {PAYMENT_METHOD_LABEL[pay.method]} · <span className="num">{formatMoney(pay.amount)}</span></span></span>
              {pay.note && pay.status !== 'approved' && <span className="muted">{pay.note}</span>}
            </div>
          )}
        </div>

        <div className="confirm__side">
          {pixPending && !cancelled && (
            <div className="pix">
              <span className="eyebrow">Pix copia e cola</span>
              <div className="pix__qr" aria-hidden><div /></div>
              {pixCode ? (
                <>
                  <code className="pix__code">{pixCode}</code>
                  <Button variant="ghost" block onClick={() => navigator.clipboard.writeText(pixCode).then(() => toast('Código copiado'))}>Copiar código</Button>
                </>
              ) : (
                <Button variant="ghost" block loading={busy === 'pix'} onClick={() => act('pix', () => api.post<R>(`/public/payments/${pay!.id}/retry`, { method: 'pix' }))}>Gerar novo código</Button>
              )}
              <p className="muted" style={{ fontSize: 13 }}>Assim que o pagamento cair, sua reserva é confirmada.</p>
              <Button block loading={busy === 'sim'} onClick={() => act('sim', () => api.post<R>(`/public/payments/${pay!.id}/pix/simulate`), 'Pagamento confirmado')}>
                Simular pagamento (teste)
              </Button>
            </div>
          )}

          {rejected && !cancelled && (
            <div className="pix">
              <p>{pay?.note ?? 'O pagamento foi recusado.'} Seu horário segue reservado — tente de novo:</p>
              <Button block loading={busy === 'pix'} onClick={() => act('pix', () => api.post<R>(`/public/payments/${pay!.id}/retry`, { method: 'pix' }))}>Pagar com Pix</Button>
            </div>
          )}

          {!cancelled && !pixPending && !rejected && (
            <a className="btn btn--ghost btn--block" href={icsFor(r, content.address)} download={`cubo-${r.code}.ics`}>Adicionar à agenda</a>
          )}

          <p className="muted confirm__help">Guarde o código <strong className="num">{r.code}</strong> para consultar ou cancelar. Enviamos os detalhes para o seu e-mail.</p>

          {!cancelled && r.status !== 'completed' && (
            confirmCancel ? (
              <div className="confirm-cancel">
                <p>Cancelar esta reserva?{pay?.status === 'approved' && ' O valor pago será estornado.'}</p>
                <div className="row">
                  <Button variant="danger" size="sm" loading={busy === 'cancel'} onClick={() => act('cancel', () => api.post<R>(`/public/bookings/${r.code}/cancel`), 'Reserva cancelada').then(() => setConfirmCancel(false))}>Sim, cancelar</Button>
                  <Button variant="quiet" size="sm" onClick={() => setConfirmCancel(false)}>Manter</Button>
                </div>
              </div>
            ) : (
              <Button variant="quiet" size="sm" onClick={() => setConfirmCancel(true)}>Cancelar reserva</Button>
            )
          )}
          {cancelled && <Link to="/agendar" className="btn btn--block">Agendar novamente</Link>}
        </div>
      </div>
    </div>
  );
}

export function FindReservation() {
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) navigate(`/reserva/${code.trim().toUpperCase()}`);
  };
  return (
    <div className="wrap page-pad find">
      <span className="eyebrow">Minha reserva</span>
      <h1 className="display-md">Consulte ou cancele</h1>
      <form onSubmit={submit} className="find__form">
        <TextInput label="Código da reserva" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex.: CB1A2B3" hint="Está no e-mail de confirmação." />
        <Button type="submit" arrow disabled={!code.trim()}>Buscar</Button>
      </form>
    </div>
  );
}
