import {
  addDays,
  addMinutes,
  availableSlots,
  toDateISO,
  type Appointment,
  type Database,
  type Payment,
  type PaymentMethod,
  type Professional,
  type Service,
  type SiteContent,
} from '@cubo/core';

/** Gerador pseudoaleatório determinístico, para o seed ser reproduzível. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const weekdays = (days: number[], start: string, end: string) => days.map((weekday) => ({ weekday, start, end }));

const professionals: Professional[] = [
  { id: 'pro-lia', name: 'Lia Moraes', role: 'Hair stylist', active: true, workingHours: weekdays([2, 3, 4, 5, 6], '09:00', '18:00') },
  { id: 'pro-caio', name: 'Caio Nunes', role: 'Colorista', active: true, workingHours: weekdays([2, 3, 4, 5, 6], '10:00', '19:00') },
  { id: 'pro-bia', name: 'Bia Tavares', role: 'Nail designer', active: true, workingHours: weekdays([1, 2, 3, 4, 5, 6], '09:00', '17:00') },
  { id: 'pro-rui', name: 'Rui Okada', role: 'Barbeiro', active: true, workingHours: weekdays([2, 3, 4, 5, 6], '11:00', '20:00') },
];

const services: Service[] = [
  { id: 'svc-corte', categoryId: 'cat-cabelo', name: 'Corte autoral', description: 'Consulta de visagismo, lavagem, corte e finalização.', durationMin: 60, price: 18000, professionalIds: ['pro-lia', 'pro-caio'], active: true },
  { id: 'svc-escova', categoryId: 'cat-cabelo', name: 'Escova modelada', description: 'Lavagem com tratamento rápido e escova com volume ou liso.', durationMin: 45, price: 9000, professionalIds: ['pro-lia', 'pro-caio'], active: true },
  { id: 'svc-coloracao', categoryId: 'cat-cor', name: 'Coloração global', description: 'Cor de raiz às pontas com produtos sem amônia.', durationMin: 120, price: 32000, professionalIds: ['pro-caio'], active: true },
  { id: 'svc-mechas', categoryId: 'cat-cor', name: 'Mechas iluminadas', description: 'Técnica à mão livre para um clareamento natural e luminoso.', durationMin: 180, price: 58000, professionalIds: ['pro-caio'], active: true },
  { id: 'svc-mao', categoryId: 'cat-unhas', name: 'Manicure', description: 'Cutilagem, lixamento e esmaltação tradicional.', durationMin: 45, price: 6000, professionalIds: ['pro-bia'], active: true },
  { id: 'svc-gel', categoryId: 'cat-unhas', name: 'Esmaltação em gel', description: 'Acabamento de longa duração com cura em cabine LED.', durationMin: 60, price: 11000, professionalIds: ['pro-bia'], active: true },
  { id: 'svc-barba', categoryId: 'cat-barba', name: 'Barba completa', description: 'Toalha quente, navalha e hidratação.', durationMin: 30, price: 7000, professionalIds: ['pro-rui'], active: true },
  { id: 'svc-corte-masc', categoryId: 'cat-barba', name: 'Corte masculino', description: 'Corte na tesoura ou máquina, com finalização.', durationMin: 45, price: 9000, professionalIds: ['pro-rui'], active: true },
];

const names = ['Marina Costa', 'Pedro Alves', 'Júlia Ramos', 'Rafael Lima', 'Camila Duarte', 'Lucas Prado', 'Helena Souza', 'Tiago Melo', 'Sofia Cardoso', 'André Batista', 'Larissa Rocha', 'Bruno Faria'];

/**
 * Categorias fixas: o painel não cria categorias, e todo serviço precisa de uma.
 */
const categories = () => [
  { id: 'cat-cabelo', name: 'Cabelo' },
  { id: 'cat-cor', name: 'Cor' },
  { id: 'cat-unhas', name: 'Unhas' },
  { id: 'cat-barba', name: 'Barba' },
];

const siteContent = (): SiteContent => ({
  heroTitle: 'Beleza com forma própria.',
  heroSubtitle: 'Cabelo, cor, unhas e barba num espaço pensado para o essencial. Agende em menos de um minuto.',
  aboutTitle: 'Um salão em quatro lados',
  aboutText:
    'O CUBO nasceu da ideia de que um bom atendimento tem estrutura: escuta, técnica, cuidado e tempo. Cada serviço é feito por quem é especialista nele, com horário respeitado e produtos escolhidos a dedo.',
  highlights: [
    { title: 'Escuta', text: 'Toda visita começa com uma conversa sobre o que você quer — e o que combina com você.' },
    { title: 'Técnica', text: 'Profissionais especialistas, em formação contínua.' },
    { title: 'Cuidado', text: 'Produtos veganos e sem amônia sempre que possível.' },
    { title: 'Tempo', text: 'Horário marcado é horário cumprido. Sem filas, sem encaixes.' },
  ],
  address: 'Rua Augusta, 1500 — Consolação, São Paulo',
  phone: '(11) 3000-0000',
  instagram: '@cubo.salao',
  openingHoursText: 'Seg 9h–17h · Ter a Sáb 9h–20h',
  heroImageUrl: '',
  paymentPolicy: { allowOnSite: true, depositPercent: 100, cancellationHours: 24 },
});

/**
 * Catálogo do site do cliente: textos, serviços e a equipe que os atende (sem
 * profissional com horário não há horário para agendar, e o painel não cadastra
 * profissionais). Sem agendamentos, pagamentos nem estoque.
 */
export function createCatalog(): Database {
  return {
    categories: categories(),
    services: structuredClone(services),
    professionals: structuredClone(professionals),
    appointments: [],
    payments: [],
    products: [],
    stockMovements: [],
    content: siteContent(),
  };
}

/** Produção: um banco sem serviços nem equipe recebe o catálogo; nada já cadastrado é tocado. */
export function fillEmptyCatalog(db: Database): boolean {
  if (db.services.length || db.professionals.length) return false;
  const catalog = createCatalog();
  for (const c of catalog.categories) if (!db.categories.some((x) => x.id === c.id)) db.categories.push(c);
  db.services = catalog.services;
  db.professionals = catalog.professionals;
  if (!db.content.heroTitle) db.content = { ...catalog.content, paymentPolicy: db.content.paymentPolicy };
  return true;
}

/** Dados de demonstração, só para desenvolvimento. */
export function createSeed(today = new Date()): Database {
  const rand = rng(42);
  const todayISO = toDateISO(today);
  const appointments: Appointment[] = [];
  const payments: Payment[] = [];
  const nowIso = new Date().toISOString();
  let n = 0;

  // 45 dias para trás e 14 para frente.
  for (let offset = -45; offset <= 14; offset++) {
    const date = addDays(todayISO, offset);
    const perDay = offset > 7 ? 2 : offset > 0 ? 5 : 7;
    for (let i = 0; i < perDay; i++) {
      const service = services[Math.floor(rand() * services.length)];
      const slots = availableSlots({ date, service, professionals, appointments });
      if (!slots.length) continue;
      const slot = slots[Math.floor(rand() * slots.length)];
      n++;
      const id = `apt-${n}`;
      const past = offset < 0;
      const roll = rand();
      const status: Appointment['status'] = past
        ? roll < 0.08 ? 'cancelled' : roll < 0.12 ? 'no_show' : 'completed'
        : offset === 0 ? (roll < 0.5 ? 'confirmed' : 'scheduled')
        : roll < 0.06 ? 'cancelled' : 'scheduled';
      const name = names[Math.floor(rand() * names.length)];
      const method: PaymentMethod = rand() < 0.5 ? 'pix' : rand() < 0.7 ? 'credit_card' : 'on_site';
      const paymentStatus: Payment['status'] =
        status === 'cancelled' ? (rand() < 0.5 ? 'refunded' : 'cancelled')
        : status === 'no_show' ? 'approved'
        : past ? (rand() < 0.04 ? 'rejected' : 'approved')
        : method === 'on_site' ? 'pending'
        : rand() < 0.85 ? 'approved' : 'pending';
      const created = new Date(today.getTime() + (offset - 3) * 86400000).toISOString();
      const paymentId = `pay-${n}`;
      const history: Payment['history'] = [{ status: 'pending', at: created }];
      if (paymentStatus !== 'pending') {
        if (paymentStatus === 'refunded') history.push({ status: 'approved', at: created });
        history.push({ status: paymentStatus, at: created });
      }
      payments.push({
        id: paymentId,
        appointmentId: id,
        amount: service.price,
        method,
        status: paymentStatus,
        provider: 'mock',
        providerRef: `MOCK-${100000 + n}`,
        history,
        createdAt: created,
        updatedAt: created,
      });
      appointments.push({
        id,
        code: `CB${String(1000 + n)}`,
        serviceId: service.id,
        professionalId: slot.professionalId,
        date,
        start: slot.start,
        end: addMinutes(slot.start, service.durationMin),
        customer: { name, email: `${name.split(' ')[0].toLowerCase()}@exemplo.com`, phone: '(11) 9' + String(Math.floor(10000000 + rand() * 89999999)) },
        status,
        price: service.price,
        paymentId,
        createdAt: created,
        updatedAt: nowIso,
      });
    }
  }

  return {
    categories: categories(),
    services,
    professionals,
    appointments,
    payments,
    products: [
      { id: 'prd-1', name: 'Shampoo reconstrutor 1L', sku: 'SH-001', category: 'insumo', unit: 'un', quantity: 6, minQuantity: 4, cost: 8900 },
      { id: 'prd-2', name: 'Máscara de hidratação 500g', sku: 'MS-002', category: 'insumo', unit: 'un', quantity: 2, minQuantity: 3, cost: 12900 },
      { id: 'prd-3', name: 'Pó descolorante 500g', sku: 'PD-003', category: 'insumo', unit: 'un', quantity: 5, minQuantity: 2, cost: 9900 },
      { id: 'prd-4', name: 'Oxidante 20 vol 900ml', sku: 'OX-004', category: 'insumo', unit: 'un', quantity: 1, minQuantity: 3, cost: 3900 },
      { id: 'prd-5', name: 'Esmalte em gel — Nude', sku: 'EG-005', category: 'insumo', unit: 'un', quantity: 12, minQuantity: 5, cost: 4500 },
      { id: 'prd-6', name: 'Óleo finalizador CUBO 60ml', sku: 'RV-006', category: 'revenda', unit: 'un', quantity: 18, minQuantity: 6, cost: 3500 },
      { id: 'prd-7', name: 'Pomada modeladora 80g', sku: 'RV-007', category: 'revenda', unit: 'un', quantity: 4, minQuantity: 5, cost: 2800 },
      { id: 'prd-8', name: 'Lâminas descartáveis (cx)', sku: 'LM-008', category: 'insumo', unit: 'un', quantity: 9, minQuantity: 2, cost: 2400 },
    ],
    stockMovements: [
      { id: 'mov-1', productId: 'prd-2', type: 'out', quantity: 2, reason: 'Uso em atendimentos', at: new Date(today.getTime() - 2 * 86400000).toISOString() },
      { id: 'mov-2', productId: 'prd-6', type: 'in', quantity: 12, reason: 'Compra — fornecedor', at: new Date(today.getTime() - 5 * 86400000).toISOString() },
      { id: 'mov-3', productId: 'prd-4', type: 'out', quantity: 3, reason: 'Uso em atendimentos', at: new Date(today.getTime() - 1 * 86400000).toISOString() },
    ],
    content: siteContent(),
  };
}
