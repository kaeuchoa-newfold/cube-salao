import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database } from '@cubo/core';
import { createSeed } from './seed.ts';

const DB_PATH = process.env.CUBO_DB ?? resolve(dirname(fileURLToPath(import.meta.url)), '../data/db.json');

let db: Database;

export function load(): Database {
  if (!existsSync(DB_PATH)) {
    db = createSeed();
    persist();
  } else {
    db = JSON.parse(readFileSync(DB_PATH, 'utf8')) as Database;
  }
  return db;
}

export function reset(): Database {
  db = createSeed();
  persist();
  return db;
}

export function getDb(): Database {
  return db ?? load();
}

/** Grava de forma atômica (arquivo temporário + rename). */
export function persist(): void {
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const tmp = `${DB_PATH}.tmp`;
  writeFileSync(tmp, JSON.stringify(db, null, 2));
  renameSync(tmp, DB_PATH);
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
