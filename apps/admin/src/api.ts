import { createApi } from '@cubo/ui';
import { BASE } from './env';
import type { Appointment, Payment, Professional, Service, ServiceCategory } from '@cubo/core';

const TOKEN_KEY = 'cubo:admin-token';

export const session = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const api = createApi({
  getToken: session.get,
  onUnauthorized: () => {
    if (session.get()) {
      session.clear();
      window.location.assign(`${BASE}login?expirou=1`);
    }
  },
});

export interface Bootstrap {
  categories: ServiceCategory[];
  services: Service[];
  professionals: Professional[];
}

export type AdminAppointment = Appointment & { payment?: Payment };
