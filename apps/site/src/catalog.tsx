import { createContext, useContext, type ReactNode } from 'react';
import { ErrorState, Spinner, useAsync } from '@cubo/ui';
import { getCatalog, type Catalog } from './api';

const Ctx = createContext<Catalog | null>(null);

/** Carrega o catálogo uma vez e disponibiliza para todas as páginas do site. */
export function CatalogProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useAsync(getCatalog, []);
  if (error) return <div className="wrap"><ErrorState text={error.message} onRetry={reload} /></div>;
  if (!data) return <div className="boot"><Spinner /></div>;
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export function useCatalog() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCatalog fora do CatalogProvider');
  return c;
}
