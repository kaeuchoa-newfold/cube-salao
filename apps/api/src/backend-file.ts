import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Backend, Snapshot } from './store.ts';

/** Backend de desenvolvimento: um arquivo JSON. Sessões não são gravadas. */
export function fileBackend(): Backend {
  const path = process.env.CUBO_DB ?? resolve(dirname(fileURLToPath(import.meta.url)), '../data/db.json');
  return {
    name: `arquivo (${path})`,
    async load() {
      if (!existsSync(path)) return { db: null, sessions: new Map() };
      return { db: JSON.parse(readFileSync(path, 'utf8')), sessions: new Map() };
    },
    async save({ db }: Snapshot) {
      mkdirSync(dirname(path), { recursive: true });
      const tmp = `${path}.tmp`;
      writeFileSync(tmp, JSON.stringify(db, null, 2));
      renameSync(tmp, path); // gravação atômica
    },
    async ping() {},
  };
}
