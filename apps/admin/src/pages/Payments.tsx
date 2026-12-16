import { useMemo, useState } from 'react';
import { formatDate, formatMoney, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, PAYMENT_TRANSITIONS, paidAmount, type Payment, type PaymentStatus } from '@cubo/core';
import { Button, EmptyState, ErrorState, PaymentBadge, Sheet, Skeleton, useAsync, useToast } from '@cubo/ui';
import { api } from '../api';
import { useData } from '../data';
import { Metric, PageHead } from '../kit';

type Row = Payment & { appointment?: { id: string; code: string; date: string; start: string; customer: { name: string }; serviceId: string } };
const FILTERS: (PaymentStatus | '')[] = ['', 'pending', 'approved', 'rejected', 'cancelled', 'refunded'];
const ACTION_LABEL: Partial<Record<PaymentStatus, string>> = { approved: 'Marcar como pago', rejected: 'Marcar como recusado', cancelled: 'Cancelar cobrança', refunded: 'Estornar' };

export function Payments() {
  const { serviceName } = useData();
  const toast = useToast();
  const [status, setStatus] = useState<PaymentStatus | ''>('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Row | null>(null);
  const [busy, setBusy] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.get<Row[]>('/admin/payments'), []);

  const rows = useMemo(
    () => (data ?? []).filter((p) => (!status || p.status === status) && (!q || p.appointment?.customer.name.toLowerCase().includes(q.toLowerCase()) || p.appointment?.code.toLowerCase().includes(q.toLowerCase()))),
    [data, status, q],
  );
  const counts = useMemo(() => {
    const c: Record<string, number> = { '': data?.length ?? 0 };
    for (const p of data ?? []) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [data]);

  async function transition(p: Row, to: PaymentStatus) {
    setBusy(to);
    try {
      await api.post(`/admin/payments/${p.id}/status`, { status: to });
      toast(`Pagamento ${PAYMENT_STATUS_LABEL[to].toLowerCase()}`);
      setSelected(null);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Erro', { error: true });
    } finally {
      setBusy('');
    }
  }

  const all = data ?? [];
  return (
    <div className="pad">
      <PageHead eyebrow="Financeiro" title="Pagamentos" />
      {loading && !data && <Skeleton h={400} />}
      {error && <ErrorState text={error.message} onRetry={reload} />}
      {data && (
        <>
          <section className="metrics">
            <Metric label="Recebido (total)" value={formatMoney(paidAmount(all))} />
            <Metric label="A receber" value={formatMoney(all.filter((p) => p.status === 'pending').reduce((a, p) => a + p.amount, 0))} hint={`${counts.pending ?? 0} pendentes`} />
            <Metric label="Estornado" value={formatMoney(all.filter((p) => p.status === 'refunded').reduce((a, p) => a + p.amount, 0))} hint={`${counts.refunded ?? 0} estornos`} />
            <Metric label="Taxa de recusa" value={`${Math.round(((counts.rejected ?? 0) / Math.max(1, all.length)) * 100)}%`} hint="sobre todas as cobranças" />
          </section>

          <div className="toolbar">
            <div className="seg" role="tablist" aria-label="Status">
              {FILTERS.map((f) => (
                <button key={f || 'all'} role="tab" aria-selected={status === f} className={status === f ? 'is-on' : ''} onClick={() => setStatus(f)}>
                  {f ? PAYMENT_STATUS_LABEL[f] : 'Todos'} <span className="num muted">{counts[f] ?? 0}</span>
                </button>
              ))}
            </div>
            <input className="input input--sm" type="search" placeholder="Buscar cliente ou código" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          </div>

          {rows.length === 0 ? <EmptyState title="Nenhum pagamento" text="Nada com esses filtros." /> : (
            <table className="table table--hover">
              <thead><tr><th>Data</th><th>Cliente</th><th>Serviço</th><th>Método</th><th className="r">Valor</th><th>Status</th></tr></thead>
              <tbody>
                {rows.slice(0, 200).map((p) => (
                  <tr key={p.id} onClick={() => setSelected(p)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(p)}>
                    <td className="num muted">{formatDate(p.createdAt.slice(0, 10))}</td>
                    <td>{p.appointment?.customer.name ?? '—'} <span className="muted num">#{p.appointment?.code}</span></td>
                    <td>{p.appointment ? serviceName(p.appointment.serviceId) : '—'}</td>
                    <td className="muted">{PAYMENT_METHOD_LABEL[p.method]}</td>
                    <td className="num r">{formatMoney(p.amount)}</td>
                    <td><PaymentBadge status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rows.length > 200 && <p className="muted">Mostrando 200 de {rows.length}. Use os filtros para refinar.</p>}
        </>
      )}

      {selected && (
        <Sheet
          title={`Pagamento · ${formatMoney(selected.amount)}`}
          onClose={() => setSelected(null)}
          footer={PAYMENT_TRANSITIONS[selected.status].length ? PAYMENT_TRANSITIONS[selected.status].map((to) => (
            <Button key={to} variant={to === 'approved' ? 'primary' : to === 'refunded' || to === 'rejected' ? 'danger' : 'ghost'} loading={busy === to} onClick={() => transition(selected, to)}>{ACTION_LABEL[to]}</Button>
          )) : undefined}
        >
          <div className="row"><PaymentBadge status={selected.status} /><span className="muted">{PAYMENT_METHOD_LABEL[selected.method]} · {selected.provider === 'mock' ? 'Provedor simulado' : 'Mercado Pago'}</span></div>
          <dl className="details">
            <div><dt>Cliente</dt><dd>{selected.appointment?.customer.name}</dd></div>
            <div><dt>Reserva</dt><dd className="num">#{selected.appointment?.code} · {selected.appointment && formatDate(selected.appointment.date)} {selected.appointment?.start}</dd></div>
            <div><dt>Referência</dt><dd className="num muted">{selected.providerRef || '—'}</dd></div>
          </dl>
          <div>
            <span className="eyebrow">Histórico</span>
            <ol className="history">
              {[...selected.history].reverse().map((h, i) => (
                <li key={i}><PaymentBadge status={h.status} /><span className="muted num">{new Date(h.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>{h.note && <span>{h.note}</span>}</li>
              ))}
            </ol>
          </div>
          {!PAYMENT_TRANSITIONS[selected.status].length && <p className="muted">Status final — sem ações disponíveis.</p>}
        </Sheet>
      )}
    </div>
  );
}
