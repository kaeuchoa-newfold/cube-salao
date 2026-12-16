import type { Appointment } from '@cubo/core';

/**
 * Ponto de extensão para notificações (e-mail, WhatsApp). Por enquanto só registra no log.
 */
export function notify(kind: 'booked' | 'confirmed' | 'cancelled' | 'rescheduled', a: Appointment) {
  console.log(`[notificação:${kind}] ${a.customer.name} <${a.customer.email}> — ${a.code} em ${a.date} ${a.start}`);
}
