import { createApi } from '@cubo/ui';
import type { PaymentMethod, PaymentStatus, Professional, Service, ServiceCategory, SiteContent, Slot } from '@cubo/core';

export const api = createApi();

export interface Catalog {
  content: SiteContent;
  categories: ServiceCategory[];
  services: Service[];
  professionals: Pick<Professional, 'id' | 'name' | 'role'>[];
}

export interface Reservation {
  code: string;
  date: string;
  start: string;
  end: string;
  status: 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  price: number;
  customerName: string;
  service: Service;
  professional: Pick<Professional, 'id' | 'name' | 'role'>;
  payment?: { id: string; amount: number; method: PaymentMethod; status: PaymentStatus; note?: string };
  pixCode?: string;
}

export const getCatalog = () => api.get<Catalog>('/public/catalog');
export const getSlots = (serviceId: string, date: string, professionalId?: string) =>
  api.get<Slot[]>(`/public/availability?serviceId=${serviceId}&date=${date}${professionalId ? `&professionalId=${professionalId}` : ''}`);
export const getReservation = (code: string) => api.get<Reservation>(`/public/bookings/${encodeURIComponent(code)}`);
