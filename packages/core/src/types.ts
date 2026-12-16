/** Modelo de domínio compartilhado entre API, site do cliente e painel admin. */

export type ID = string;

/** Valores monetários sempre em centavos (inteiros), para evitar erros de ponto flutuante. */
export type Cents = number;

/** Data ISO `YYYY-MM-DD`. */
export type DateISO = string;
/** Horário `HH:mm`. */
export type TimeHM = string;

export interface ServiceCategory {
  id: ID;
  name: string;
}

export interface Service {
  id: ID;
  categoryId: ID;
  name: string;
  description: string;
  durationMin: number;
  price: Cents;
  /** Profissionais habilitados a executar o serviço. */
  professionalIds: ID[];
  active: boolean;
  imageUrl?: string;
}

export interface WorkingHours {
  /** 0 = domingo ... 6 = sábado */
  weekday: number;
  start: TimeHM;
  end: TimeHM;
}

export interface Professional {
  id: ID;
  name: string;
  role: string;
  workingHours: WorkingHours[];
  active: boolean;
}

export type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export interface Customer {
  name: string;
  email: string;
  phone: string;
}

export interface Appointment {
  id: ID;
  /** Código curto exibido ao cliente na confirmação. */
  code: string;
  serviceId: ID;
  professionalId: ID;
  date: DateISO;
  start: TimeHM;
  end: TimeHM;
  customer: Customer;
  notes?: string;
  status: AppointmentStatus;
  price: Cents;
  paymentId?: ID;
  createdAt: string;
  updatedAt: string;
}

/**
 * Estados de pagamento definidos antes da integração real (ver docs/pagamentos.md).
 * Espelham os status do Mercado Pago de forma simplificada.
 */
export type PaymentStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'refunded';

export type PaymentMethod = 'pix' | 'credit_card' | 'on_site';

export interface PaymentEvent {
  status: PaymentStatus;
  at: string;
  note?: string;
}

export interface Payment {
  id: ID;
  appointmentId: ID;
  amount: Cents;
  method: PaymentMethod;
  status: PaymentStatus;
  /** Identificador no provedor (simulado enquanto não há integração real). */
  providerRef: string;
  provider: 'mock' | 'mercadopago';
  history: PaymentEvent[];
  createdAt: string;
  updatedAt: string;
}

export type ProductUnit = 'un' | 'ml' | 'g';

export interface Product {
  id: ID;
  name: string;
  sku: string;
  category: 'revenda' | 'insumo';
  unit: ProductUnit;
  quantity: number;
  minQuantity: number;
  cost: Cents;
}

export type StockMovementType = 'in' | 'out' | 'adjust';

export interface StockMovement {
  id: ID;
  productId: ID;
  type: StockMovementType;
  quantity: number;
  reason: string;
  at: string;
}

export interface SiteContent {
  heroTitle: string;
  heroSubtitle: string;
  aboutTitle: string;
  aboutText: string;
  highlights: { title: string; text: string }[];
  address: string;
  phone: string;
  instagram: string;
  openingHoursText: string;
  heroImageUrl: string;
  /** Regras de pagamento do estabelecimento. */
  paymentPolicy: {
    allowOnSite: boolean;
    /** Percentual cobrado antecipadamente (0–100). 100 = pagamento integral online. */
    depositPercent: number;
    cancellationHours: number;
  };
}

export interface Database {
  categories: ServiceCategory[];
  services: Service[];
  professionals: Professional[];
  appointments: Appointment[];
  payments: Payment[];
  products: Product[];
  stockMovements: StockMovement[];
  content: SiteContent;
}
