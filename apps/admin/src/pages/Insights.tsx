import { useState } from 'react';
import { addDays, formatDate, formatPercent, toDateISO, type Insights as I } from '@cubo/core';
import { ErrorState, Skeleton, TextInput, useAsync } from '@cubo/ui';
import { api } from '../api';
import { BarList, Columns, delta, Metric, money, PageHead } from '../kit';

const PRESETS = [
  { label: '7 dias', days: 7 },
  { label: '30 dias', days: 30 },
  { label: '90 dias', days: 90 },
];

export function Insights() {
  const today = toDateISO(new Date());
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const span = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(span - 1));
  const cur = useAsync(() => api.get<I>(`/admin/insights?from=${from}&to=${to}`), [from, to]);
  const prev = useAsync(() => api.get<I>(`/admin/insights?from=${prevFrom}&to=${prevTo}`), [prevFrom, prevTo]);
  const hint = `vs. ${span} dias anteriores`;

  return (
    <div className="pad">
      <PageHead eyebrow="Indicadores" title="Insights" />
      <div className="toolbar">
        <div className="seg">
          {PRESETS.map((p) => (
            <button key={p.days} className={span === p.days && to === today ? 'is-on' : ''} onClick={() => { setTo(today); setFrom(addDays(today, -(p.days - 1))); }}>{p.label}</button>
          ))}
        </div>
        <div className="row range">
          <TextInput label="De" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          <TextInput label="Até" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </div>
      </div>

      {cur.error && <ErrorState text={cur.error.message} onRetry={cur.reload} />}
      {cur.loading && !cur.data && <Skeleton h={420} />}
      {cur.data && (() => {
        const c = cur.data;
        const p = prev.data;
        return (
          <>
            <section className="metrics">
              <Metric label="Faturamento" value={money(c.revenue)} delta={p ? delta(c.revenue, p.revenue) : undefined} hint={hint} />
              <Metric label="Atendimentos" value={c.appointmentsCount} delta={p ? delta(c.appointmentsCount, p.appointmentsCount) : undefined} hint={hint} />
              <Metric label="Ticket médio" value={money(c.averageTicket)} delta={p ? delta(c.averageTicket, p.averageTicket) : undefined} hint={hint} />
              <Metric label="Ocupação da agenda" value={formatPercent(c.occupancyRate)} delta={p ? delta(c.occupancyRate, p.occupancyRate) : undefined} hint={hint} />
            </section>

            <section className="panel">
              <div className="panel__head"><h2>Evolução do faturamento</h2><span className="muted">{formatDate(from)} – {formatDate(to)}</span></div>
              <Columns height={220} data={c.revenueByDay.map((d) => ({ label: formatDate(d.date, { day: '2-digit', month: '2-digit' }), value: d.revenue, title: `${d.date}: ${money(d.revenue)} · ${d.count} atendimentos` }))} />
            </section>

            <div className="dash-grid dash-grid--2">
              <section className="panel">
                <div className="panel__head"><h2>Serviços mais vendidos</h2></div>
                {c.topServices.length ? <BarList items={c.topServices.map((s) => ({ label: s.name, value: s.count, sub: money(s.revenue) }))} format={(v) => `${v}×`} /> : <p className="muted">Sem dados no período.</p>}
              </section>
              <section className="panel">
                <div className="panel__head"><h2>Desempenho por profissional</h2></div>
                {c.byProfessional.length ? <BarList items={c.byProfessional.map((s) => ({ label: s.name, value: s.revenue, sub: `${s.count} atendimentos` }))} format={money} /> : <p className="muted">Sem dados no período.</p>}
              </section>
            </div>

            <section className="panel">
              <div className="panel__head"><h2>Desempenho geral</h2></div>
              <div className="kv-grid">
                <div><span className="eyebrow">Concluídos</span><span className="num kv">{c.completedCount}</span></div>
                <div><span className="eyebrow">Cancelados</span><span className="num kv">{c.cancelledCount}</span></div>
                <div><span className="eyebrow">Taxa de cancelamento</span><span className="num kv">{formatPercent(c.cancelledCount / Math.max(1, c.appointmentsCount + c.cancelledCount))}</span></div>
                <div><span className="eyebrow">Faturamento / dia</span><span className="num kv">{money(Math.round(c.revenue / span))}</span></div>
              </div>
            </section>
          </>
        );
      })()}
    </div>
  );
}
