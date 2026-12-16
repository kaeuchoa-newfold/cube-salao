import { Link } from 'react-router-dom';
import { formatDateLong, formatPercent, PAYMENT_METHOD_LABEL, type Insights, type Payment, type Product } from '@cubo/core';
import { AppointmentBadge, EmptyState, ErrorState, PaymentBadge, Skeleton, useAsync } from '@cubo/ui';
import { api, type AdminAppointment } from '../api';
import { useData } from '../data';
import { BarList, Columns, delta, Metric, money, PageHead } from '../kit';

interface DashboardData {
  date: string;
  today: Insights;
  month: Insights;
  previousMonth: Insights;
  last30: Insights;
  todayAppointments: AdminAppointment[];
  lowStock: Product[];
  payments: Payment[];
}

export function Dashboard() {
  const { serviceName, proName } = useData();
  const { data, error, loading, reload } = useAsync(() => api.get<DashboardData>('/admin/dashboard'), []);

  if (error) return <div className="pad"><ErrorState text={error.message} onRetry={reload} /></div>;
  if (loading || !data) return <div className="pad grid-gap"><Skeleton h={56} w="40%" /><div className="metrics">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={110} />)}</div><Skeleton h={260} /></div>;

  const { month, previousMonth, last30, today } = data;
  const now = new Date();
  const nextUp = data.todayAppointments.find((a) => a.status !== 'cancelled' && a.end > `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);

  return (
    <div className="pad">
      <PageHead eyebrow={formatDateLong(data.date)} title="Visão geral" />

      <section className="metrics">
        <Metric label="Faturamento no mês" value={money(month.revenue)} delta={delta(month.revenue, previousMonth.revenue)} />
        <Metric label="Atendimentos no mês" value={month.appointmentsCount} delta={delta(month.appointmentsCount, previousMonth.appointmentsCount)} />
        <Metric label="Ticket médio" value={money(month.averageTicket)} delta={delta(month.averageTicket, previousMonth.averageTicket)} />
        <Metric label="Ocupação (30 dias)" value={formatPercent(last30.occupancyRate)} hint={`${last30.cancelledCount} cancelamentos`} />
      </section>

      <div className="dash-grid">
        <section className="panel panel--wide">
          <div className="panel__head">
            <h2>Hoje <span className="muted num">{today.appointmentsCount}</span></h2>
            <Link to="/agenda" className="btn btn--quiet btn--sm">Abrir agenda →</Link>
          </div>
          {nextUp && (
            <div className="next-up">
              <span className="eyebrow">Próximo</span>
              <strong className="num">{nextUp.start}</strong>
              <span>{nextUp.customer.name} · {serviceName(nextUp.serviceId)} · {proName(nextUp.professionalId)}</span>
            </div>
          )}
          {data.todayAppointments.length === 0 ? (
            <EmptyState title="Agenda livre hoje" text="Nenhum atendimento marcado para hoje." />
          ) : (
            <table className="table">
              <thead><tr><th>Hora</th><th>Cliente</th><th>Serviço</th><th>Profissional</th><th>Status</th></tr></thead>
              <tbody>
                {data.todayAppointments.map((a) => (
                  <tr key={a.id} className={a.status === 'cancelled' ? 'is-dim' : ''}>
                    <td className="num">{a.start}</td>
                    <td>{a.customer.name}</td>
                    <td>{serviceName(a.serviceId)}</td>
                    <td className="muted">{proName(a.professionalId)}</td>
                    <td><AppointmentBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <div className="panel__head"><h2>Mais realizados</h2><span className="muted">30 dias</span></div>
          <BarList items={last30.topServices.slice(0, 5).map((s) => ({ label: s.name, value: s.count, sub: money(s.revenue) }))} />
        </section>

        <section className="panel panel--wide">
          <div className="panel__head">
            <h2>Faturamento diário</h2>
            <Link to="/insights" className="btn btn--quiet btn--sm">Insights →</Link>
          </div>
          <Columns data={last30.revenueByDay.map((d) => ({ label: d.date.slice(8), value: d.revenue, title: `${d.date}: ${money(d.revenue)} · ${d.count} atendimentos` }))} />
        </section>

        <section className="panel">
          <div className="panel__head"><h2>Atenção</h2></div>
          <div className="attention">
            <div>
              <span className="eyebrow">Estoque baixo</span>
              {data.lowStock.length === 0 ? <p className="muted">Tudo abastecido.</p> : (
                <ul className="plain">
                  {data.lowStock.map((p) => <li key={p.id}><span>{p.name}</span><span className="num badge badge--err">{p.quantity}</span></li>)}
                </ul>
              )}
              <Link to="/estoque" className="linklike">Ver estoque</Link>
            </div>
            <div>
              <span className="eyebrow">Pagamentos pendentes · {today.pendingPayments}</span>
              {data.payments.length === 0 ? <p className="muted">Nenhum pendente.</p> : (
                <ul className="plain">
                  {data.payments.map((p) => <li key={p.id}><span>{PAYMENT_METHOD_LABEL[p.method]} · <span className="num">{money(p.amount)}</span></span><PaymentBadge status={p.status} /></li>)}
                </ul>
              )}
              <Link to="/pagamentos" className="linklike">Ver pagamentos</Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
