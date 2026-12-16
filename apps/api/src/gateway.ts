import type { Payment, PaymentStatus } from '@cubo/core';

/**
 * Contrato do provedor de pagamentos. Hoje só existe o MockGateway; a integração
 * com o Mercado Pago entra como outra implementação deste contrato (ver docs/pagamentos.md).
 */
export interface PaymentGateway {
  name: Payment['provider'];
  /** Cria a cobrança no provedor. Pix devolve o código copia-e-cola. */
  createCharge(payment: Payment): Promise<{ providerRef: string; pixCode?: string }>;
  /** Processa um cartão e devolve o status final. */
  chargeCard(payment: Payment, card: CardInput): Promise<{ status: PaymentStatus; note?: string }>;
  refund(payment: Payment): Promise<{ status: PaymentStatus }>;
}

export interface CardInput {
  number: string;
  holder: string;
  expiry: string;
  cvv: string;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Regras do mock: cartão terminado em 0002 é recusado; em 0003, fica pendente (análise). */
export const mockGateway: PaymentGateway = {
  name: 'mock',
  async createCharge(payment) {
    await delay(200);
    const providerRef = `MOCK-${payment.id.toUpperCase()}`;
    return {
      providerRef,
      pixCode: payment.method === 'pix' ? `00020126580014BR.GOV.BCB.PIX0136cubo-${payment.id}5204000053039865802BR5904CUBO6009SAO PAULO` : undefined,
    };
  },
  async chargeCard(_payment, card) {
    await delay(700);
    const digits = card.number.replace(/\D/g, '');
    if (digits.length < 13) return { status: 'rejected', note: 'Número de cartão inválido' };
    if (digits.endsWith('0002')) return { status: 'rejected', note: 'Pagamento recusado pelo emissor' };
    if (digits.endsWith('0003')) return { status: 'pending', note: 'Pagamento em análise' };
    return { status: 'approved' };
  },
  async refund() {
    await delay(200);
    return { status: 'refunded' };
  },
};
