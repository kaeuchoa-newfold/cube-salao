import type { AppointmentStatus, PaymentMethod, StockMovementType } from './types.ts';

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Agendado',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  no_show: 'Não compareceu',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  credit_card: 'Cartão de crédito',
  on_site: 'No salão',
};

export const STOCK_MOVEMENT_LABEL: Record<StockMovementType, string> = {
  in: 'Entrada',
  out: 'Saída',
  adjust: 'Ajuste',
};
