import { createContext, useContext, type ReactNode } from 'react';
import { ErrorState, Spinner, useAsync } from '@cubo/ui';
import { api, type Bootstrap } from './api';

interface Ctx extends Bootstrap {
  reload: () => void;
  serviceName: (id: string) => string;
  proName: (id: string) => string;
}

const DataCtx = createContext<Ctx | null>(null);

/** Cadastros base (serviços, profissionais, categorias) usados em todo o painel. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useAsync(() => api.get<Bootstrap>('/admin/bootstrap'), []);
  if (error) return <div className="pad"><ErrorState text={error.message} onRetry={reload} /></div>;
  if (!data) return <div className="boot"><Spinner /></div>;
  const value: Ctx = {
    ...data,
    reload,
    serviceName: (id) => data.services.find((s) => s.id === id)?.name ?? '—',
    proName: (id) => data.professionals.find((p) => p.id === id)?.name ?? '—',
  };
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export function useData() {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData fora do DataProvider');
  return c;
}
