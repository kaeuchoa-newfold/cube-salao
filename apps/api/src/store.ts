import type { Database } from '@cubo/core';
import { createCatalog, createSeed, fillEmptyCatalog } from './seed.ts';
import { HttpError } from './http.ts';
import { fileBackend } from './backend-file.ts';
import { mysqlBackend, mysqlConfigured } from './backend-mysql.ts';

/**
 * Persistência. O domínio trabalha num modelo em memória (síncrono); as mudanças
 * marcadas com persist() são gravadas por flush(), que o servidor chama antes de
 * responder cada requisição. Assim o cliente só recebe sucesso depois da gravação.
 *
 * Backend: MySQL quando DATABASE_URL ou DB_HOST estão definidos; senão, arquivo JSON.
 * Como o estado fica em memória, rode uma única réplica.
 */

export interface Snapshot {
  db: Database;
  /** Sessões do painel: hash do token → expiração (ms). */
  sessions: Map<string, number>;
}

export interface Backend {
  name: string;
  load(): Promise<{ db: Database | null; sessions: Map<string, number> }>;
  save(snapshot: Snapshot): Promise<void>;
  ping(): Promise<void>;
}

let backend: Backend;
let db: Database;
let sessions = new Map<string, number>();
let dirty = false;
let chain: Promise<void> = Promise.resolve();

const isProduction = () => process.env.NODE_ENV === 'production';

/** Produção começa só com o catálogo do site (o login do admin vem do ambiente); desenvolvimento, com demonstração. */
const initialDatabase = (): Database => (isProduction() ? createCatalog() : createSeed());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function initStore(): Promise<void> {
  backend = mysqlConfigured() ? mysqlBackend() : fileBackend();
  console.log(`Persistência: ${backend.name}`);
  for (let attempt = 1; ; attempt++) {
    try {
      const loaded = await backend.load();
      sessions = loaded.sessions;
      if (loaded.db) {
        db = loaded.db;
        if (isProduction() && fillEmptyCatalog(db)) {
          dirty = true;
          await flush();
          console.log(`Catálogo vazio: ${db.services.length} serviços e ${db.professionals.length} profissionais gravados.`);
        }
      } else {
        db = initialDatabase();
        dirty = true;
        await flush();
        console.log(
          isProduction()
            ? `Banco vazio: catálogo gravado (${db.services.length} serviços, ${db.professionals.length} profissionais), sem dados de demonstração.`
            : `Banco vazio: dados de demonstração gravados (${db.appointments.length} agendamentos).`,
        );
      }
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt >= 5) throw new Error(`Não foi possível carregar os dados após ${attempt} tentativas: ${msg}`);
      console.warn(`Falha ao carregar os dados (tentativa ${attempt}/5): ${msg}. Nova tentativa em ${attempt * 2}s.`);
      await sleep(attempt * 2000);
    }
  }
}

export function getDb(): Database {
  return db;
}

export function getSessions(): Map<string, number> {
  return sessions;
}

/** Marca que houve mudança; a gravação acontece no próximo flush(). */
export function persist(): void {
  dirty = true;
}

/** Grava as mudanças pendentes. Gravações ficam em fila, nunca em paralelo. */
export async function flush(): Promise<void> {
  if (dirty) {
    dirty = false;
    chain = chain.then(() => backend.save({ db, sessions }));
  }
  try {
    await chain;
  } catch (err) {
    // Memória e banco divergiram: recarrega o que está gravado e devolve o erro.
    chain = Promise.resolve();
    const loaded = await backend.load().catch(() => null);
    if (loaded?.db) {
      db = loaded.db;
      sessions = loaded.sessions;
    }
    throw err;
  }
}

/** Recria os dados de demonstração. Recusado em produção, onde apagaria os dados reais. */
export async function reset(): Promise<Database> {
  if (isProduction()) throw new HttpError(403, 'Reset com dados de demonstração não é permitido com NODE_ENV=production.');
  db = createSeed();
  dirty = true;
  await flush();
  return db;
}

export async function ping(): Promise<string> {
  await backend.ping();
  return backend.name.split(' ')[0];
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
