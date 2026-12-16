import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availableSlots, isSlotFree } from './availability.ts';
import { canTransition, onlineAmount } from './payments.ts';
import { startOfWeek, addDays } from './time.ts';
import type { Appointment, Professional, Service } from './types.ts';

const pro: Professional = {
  id: 'p1',
  name: 'Ana',
  role: 'Cabeleireira',
  active: true,
  workingHours: [{ weekday: 1, start: '09:00', end: '12:00' }],
};
const service: Service = {
  id: 's1',
  categoryId: 'c1',
  name: 'Corte',
  description: '',
  durationMin: 60,
  price: 10000,
  professionalIds: ['p1'],
  active: true,
};
const monday = '2026-12-14';

const appt = (start: string, end: string, status: Appointment['status'] = 'scheduled'): Appointment => ({
  id: `a-${start}`,
  code: 'X',
  serviceId: 's1',
  professionalId: 'p1',
  date: monday,
  start,
  end,
  customer: { name: '', email: '', phone: '' },
  status,
  price: 10000,
  createdAt: '',
  updatedAt: '',
});

test('gera slots dentro do expediente, respeitando a duração', () => {
  const slots = availableSlots({ date: monday, service, professionals: [pro], appointments: [] });
  assert.deepEqual(
    slots.map((s) => s.start),
    ['09:00', '09:30', '10:00', '10:30', '11:00'],
  );
});

test('exclui horários sobrepostos a agendamentos ativos', () => {
  const slots = availableSlots({ date: monday, service, professionals: [pro], appointments: [appt('10:00', '11:00')] });
  assert.deepEqual(
    slots.map((s) => s.start),
    ['09:00', '11:00'],
  );
});

test('agendamentos cancelados liberam o horário', () => {
  const free = isSlotFree({
    date: monday,
    service,
    professionals: [pro],
    appointments: [appt('10:00', '11:00', 'cancelled')],
    start: '10:00',
    professionalId: 'p1',
  });
  assert.equal(free, true);
});

test('sem expediente no dia, sem horários', () => {
  assert.equal(availableSlots({ date: addDays(monday, 1), service, professionals: [pro], appointments: [] }).length, 0);
});

test('transições de pagamento', () => {
  assert.equal(canTransition('pending', 'approved'), true);
  assert.equal(canTransition('approved', 'refunded'), true);
  assert.equal(canTransition('rejected', 'approved'), false);
  assert.equal(canTransition('refunded', 'approved'), false);
});

test('valor online por percentual de sinal', () => {
  assert.equal(onlineAmount(15000, 30), 4500);
  assert.equal(onlineAmount(15000, 150), 15000);
});

test('início da semana é segunda-feira', () => {
  assert.equal(startOfWeek('2026-12-20'), '2026-12-14');
  assert.equal(startOfWeek('2026-12-14'), '2026-12-14');
});
