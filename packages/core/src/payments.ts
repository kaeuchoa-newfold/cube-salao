import type { PaymentStatus } from './types.ts';

/** Transições permitidas entre estados de pagamento. */
export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['refunded'],
  rejected: [],
  cancelled: [],
  refunded: [],
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: 'Pendente',
  approved: 'Aprovado',
  rejected: 'Recusado',
  cancelled: 'Cancelado',
  refunded: 'Estornado',
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

export function isFinal(status: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[status].length === 0;
}

/** Valor a cobrar online dado o preço e o percentual de sinal. */
export function onlineAmount(price: number, depositPercent: number): number {
  const pct = Math.min(100, Math.max(0, depositPercent));
  return Math.round((price * pct) / 100);
}
