import { initStore, reset } from './store.ts';

await initStore();
const db = await reset();
console.log(`Banco recriado: ${db.appointments.length} agendamentos, ${db.payments.length} pagamentos.`);
process.exit(0);
