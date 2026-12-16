import { reset } from './store.ts';

const db = reset();
console.log(`Banco recriado: ${db.appointments.length} agendamentos, ${db.payments.length} pagamentos.`);
