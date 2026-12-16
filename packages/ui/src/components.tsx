import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { APPOINTMENT_STATUS_LABEL, PAYMENT_STATUS_LABEL, type AppointmentStatus, type PaymentStatus } from '@cubo/core';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Logo({ href = '/', suffix }: { href?: string; suffix?: string }) {
  return (
    <a className="cubo-logo" href={href} aria-label="CUBO — início">
      <span className="cubo-logo__mark" aria-hidden />
      CUBO
      {suffix && <span className="muted" style={{ letterSpacing: '0.14em', fontWeight: 400, fontSize: 12 }}>{suffix}</span>}
    </a>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'quiet' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  loading?: boolean;
  arrow?: boolean;
};

export function Button({ variant = 'primary', size = 'md', block, loading, arrow, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      className={cx('btn', variant !== 'primary' && `btn--${variant}`, size !== 'md' && `btn--${size}`, block && 'btn--block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner" aria-label="Carregando" /> : children}
      {arrow && !loading && <span className="btn__arrow" aria-hidden>→</span>}
    </button>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string, describedBy?: string) => ReactNode;
}

export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const descId = hint || error ? `${id}-desc` : undefined;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      {children(id, descId)}
      {error ? <span id={descId} className="field__error">{error}</span> : hint && <span id={descId} className="field__hint">{hint}</span>}
    </div>
  );
}

type WithLabel = { label: string; hint?: string; error?: string };

export function TextInput({ label, hint, error, ...rest }: WithLabel & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, d) => <input id={id} className="input" aria-describedby={d} aria-invalid={!!error || undefined} {...rest} />}
    </Field>
  );
}

export function TextArea({ label, hint, error, ...rest }: WithLabel & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, d) => <textarea id={id} className="textarea" aria-describedby={d} aria-invalid={!!error || undefined} {...rest} />}
    </Field>
  );
}

export function Select({ label, hint, error, children, ...rest }: WithLabel & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, d) => (
        <select id={id} className="select" aria-describedby={d} {...rest}>
          {children}
        </select>
      )}
    </Field>
  );
}

const PAYMENT_TONE: Record<PaymentStatus, string> = { pending: 'warn', approved: 'ok', rejected: 'err', cancelled: 'muted', refunded: 'muted' };
const APPT_TONE: Record<AppointmentStatus, string> = { scheduled: 'muted', confirmed: 'ok', completed: '', cancelled: 'err', no_show: 'warn' };

export function Badge({ tone, solid, children }: { tone?: string; solid?: boolean; children: ReactNode }) {
  return <span className={cx('badge', tone && `badge--${tone}`, solid && 'badge--solid')}>{children}</span>;
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONE[status]} solid={status === 'approved'}>{PAYMENT_STATUS_LABEL[status]}</Badge>;
}

export function AppointmentBadge({ status }: { status: AppointmentStatus }) {
  return <Badge tone={APPT_TONE[status]} solid={status === 'confirmed' || status === 'completed'}>{APPOINTMENT_STATUS_LABEL[status]}</Badge>;
}

export function Spinner({ label = 'Carregando' }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label} />;
}

export function Skeleton({ h = 16, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden />;
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="state">
      <div className="state__mark" aria-hidden />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ text = 'Não foi possível carregar.', onRetry }: { text?: string; onRetry?: () => void }) {
  return (
    <div className="state state--error" role="alert">
      <div className="state__mark" aria-hidden />
      <h3>Algo saiu do lugar</h3>
      <p>{text}</p>
      {onRetry && <Button variant="ghost" size="sm" onClick={onRetry}>Tentar de novo</Button>}
    </div>
  );
}

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [onClose]);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheet__head">
          <h2>{title}</h2>
          <Button variant="quiet" size="sm" onClick={onClose} aria-label="Fechar">✕</Button>
        </div>
        <div className="sheet__body">{children}</div>
        {footer && <div className="sheet__foot">{footer}</div>}
      </div>
    </>
  );
}

interface Toast { id: number; text: string; error?: boolean }
const ToastCtx = createContext<(text: string, opts?: { error?: boolean }) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, opts?: { error?: boolean }) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, error: opts?.error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('toast', t.error && 'toast--err')}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
