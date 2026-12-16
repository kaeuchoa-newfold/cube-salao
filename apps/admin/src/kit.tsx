import type { ReactNode } from 'react';
import { formatMoney } from '@cubo/core';

/** Peças de layout do painel. */
export function PageHead({ eyebrow, title, actions }: { eyebrow?: string; title: string; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </header>
  );
}

export function Metric({ label, value, delta, hint }: { label: string; value: ReactNode; delta?: number; hint?: string }) {
  return (
    <div className="metric">
      <span className="metric__label">{label}</span>
      <span className="metric__value num">{value}</span>
      {delta !== undefined && Number.isFinite(delta) && (
        <span className={`metric__delta ${delta >= 0 ? 'up' : 'down'}`}>
          {delta >= 0 ? '↑' : '↓'} {Math.abs(Math.round(delta * 100))}% {hint ?? 'vs. mês anterior'}
        </span>
      )}
      {delta === undefined && hint && <span className="metric__delta">{hint}</span>}
    </div>
  );
}

export const delta = (cur: number, prev: number) => (prev ? (cur - prev) / prev : NaN);

/** Barras horizontais simples — sem biblioteca de gráficos. */
export function BarList({ items, format = (v) => String(v) }: { items: { label: string; value: number; sub?: string }[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="barlist">
      {items.map((i) => (
        <li key={i.label}>
          <div className="barlist__top"><span>{i.label}</span><span className="num">{format(i.value)}</span></div>
          <div className="barlist__track"><div className="barlist__bar" style={{ width: `${(i.value / max) * 100}%` }} /></div>
          {i.sub && <span className="barlist__sub muted">{i.sub}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Colunas verticais por dia, com tooltip nativo. */
export function Columns({ data, height = 180 }: { data: { label: string; value: number; title: string }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = Math.ceil(data.length / 8);
  return (
    <div className="columns" style={{ height }} role="img" aria-label="Faturamento por dia">
      {data.map((d, i) => (
        <div className="columns__col" key={i} title={d.title}>
          <div className="columns__bar" style={{ height: `${(d.value / max) * 100}%` }} />
          <span className="columns__label">{i % step === 0 ? d.label : ''}</span>
        </div>
      ))}
    </div>
  );
}

export const money = (v: number) => formatMoney(v);
