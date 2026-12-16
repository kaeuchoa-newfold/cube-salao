import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';
import type { Database } from '@cubo/core';
import type { Backend, Snapshot } from './store.ts';

/**
 * Backend MySQL. Cada entidade é uma tabela com chave, colunas indexáveis
 * (data, status, profissional...) e o objeto completo numa coluna JSON.
 * A gravação compara com o último estado salvo e só envia as linhas que mudaram,
 * numa transação.
 */

type Entity = keyof Omit<Database, 'content'>;

interface TableDef {
  table: string;
  key: Entity;
  /** Colunas extras (além de id, position e data), para consultas e índices. */
  cols: (row: any) => Record<string, string | number | null>;
}

const TABLES: TableDef[] = [
  { table: 'categories', key: 'categories', cols: () => ({}) },
  { table: 'services', key: 'services', cols: (s) => ({ category_id: s.categoryId, active: s.active ? 1 : 0 }) },
  { table: 'professionals', key: 'professionals', cols: (p) => ({ active: p.active ? 1 : 0 }) },
  {
    table: 'appointments',
    key: 'appointments',
    cols: (a) => ({ code: a.code, date: a.date, start_time: a.start, professional_id: a.professionalId, status: a.status }),
  },
  { table: 'payments', key: 'payments', cols: (p) => ({ appointment_id: p.appointmentId, status: p.status, created_at: p.createdAt }) },
  { table: 'products', key: 'products', cols: () => ({}) },
  { table: 'stock_movements', key: 'stockMovements', cols: (m) => ({ product_id: m.productId, at: m.at }) },
];

const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE IF NOT EXISTS categories (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, data JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS services (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, category_id VARCHAR(64), active TINYINT(1) NOT NULL DEFAULT 1,
      data JSON NOT NULL, INDEX idx_services_category (category_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS professionals (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, active TINYINT(1) NOT NULL DEFAULT 1, data JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS appointments (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, code VARCHAR(16) NOT NULL, date DATE NOT NULL,
      start_time CHAR(5) NOT NULL, professional_id VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, data JSON NOT NULL,
      UNIQUE KEY uq_appointments_code (code), INDEX idx_appointments_date (date),
      INDEX idx_appointments_pro_date (professional_id, date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS payments (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, appointment_id VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL,
      created_at VARCHAR(32) NOT NULL, data JSON NOT NULL,
      INDEX idx_payments_appointment (appointment_id), INDEX idx_payments_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS products (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, data JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS stock_movements (
      id VARCHAR(64) PRIMARY KEY, position INT NOT NULL, product_id VARCHAR(64) NOT NULL, at VARCHAR(32) NOT NULL,
      data JSON NOT NULL, INDEX idx_stock_movements_product (product_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS site_content (
      id VARCHAR(16) PRIMARY KEY, data JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash CHAR(64) PRIMARY KEY, expires_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ],
];

/** Configuração a partir das variáveis do painel: DATABASE_URL ou DB_*. */
export function mysqlConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.startsWith('mysql') || process.env.DB_HOST);
}

/**
 * O MySQL 8.4 autentica com caching_sha2_password, que exige TLS (ou a chave RSA do
 * servidor) na primeira conexão. Por padrão conectamos com TLS sem validar o
 * certificado (rede privada da plataforma, certificado autoassinado). Se o servidor
 * não aceitar TLS, caímos para buscar a chave pública do servidor.
 */
function createPoolFromEnv(tls: boolean): Pool {
  const common = {
    connectionLimit: 5,
    waitForConnections: true,
    enableKeepAlive: true,
    timezone: 'Z' as const,
    ...(tls ? { ssl: { rejectUnauthorized: false } } : { allowPublicKeyRetrieval: true }),
  };
  if (process.env.DATABASE_URL?.startsWith('mysql')) return mysql.createPool({ uri: process.env.DATABASE_URL, ...common });
  return mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    database: process.env.DB_DATABASE,
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    ...common,
  });
}

const noTlsSupport = (err: unknown) => /secure connection|SSL/i.test(err instanceof Error ? err.message : '');

const fingerprint = (position: number, row: unknown) => `${position}|${JSON.stringify(row)}`;

export function mysqlBackend(): Backend {
  let pool = createPoolFromEnv(true);
  let tls = true;

  async function connect(): Promise<PoolConnection> {
    try {
      return await pool.getConnection();
    } catch (err) {
      if (!tls || !noTlsSupport(err)) throw err;
      console.warn('MySQL sem suporte a TLS; conectando sem TLS (chave pública do servidor).');
      await pool.end().catch(() => {});
      tls = false;
      pool = createPoolFromEnv(false);
      return pool.getConnection();
    }
  }
  /** Último estado gravado: tabela → id → impressão digital da linha. */
  const saved = new Map<string, Map<string, string>>();
  let savedContent = '';
  let savedSessions = new Map<string, number>();

  async function migrate(conn: PoolConnection) {
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version INT PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`);
    const [rows] = await conn.query<RowDataPacket[]>('SELECT version FROM schema_migrations');
    const done = new Set(rows.map((r) => Number(r.version)));
    for (const [i, statements] of MIGRATIONS.entries()) {
      const version = i + 1;
      if (done.has(version)) continue;
      for (const sql of statements) await conn.query(sql);
      await conn.query('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
      console.log(`MySQL: migração ${version} aplicada.`);
    }
  }

  return {
    name: `MySQL (${process.env.DB_HOST ?? 'DATABASE_URL'})`,

    async load() {
      const conn = await connect();
      try {
        // Trava para que réplicas subindo juntas não migrem ao mesmo tempo.
        await conn.query("SELECT GET_LOCK('cubo_migrations', 60)");
        await migrate(conn);
        await conn.query("SELECT RELEASE_LOCK('cubo_migrations')");

        const [content] = await conn.query<RowDataPacket[]>("SELECT data FROM site_content WHERE id = 'site'");
        if (!content.length) return { db: null, sessions: new Map() };

        const db: Partial<Database> = { content: content[0].data };
        savedContent = JSON.stringify(db.content);
        for (const t of TABLES) {
          const [rows] = await conn.query<RowDataPacket[]>(`SELECT id, position, data FROM ${t.table} ORDER BY position`);
          (db as any)[t.key] = rows.map((r) => r.data);
          saved.set(t.table, new Map(rows.map((r, i) => [r.id, fingerprint(i, r.data)])));
        }
        const [sess] = await conn.query<RowDataPacket[]>('SELECT token_hash, expires_at FROM admin_sessions WHERE expires_at > ?', [Date.now()]);
        const sessions = new Map(sess.map((s) => [String(s.token_hash), Number(s.expires_at)]));
        savedSessions = new Map(sessions);
        return { db: db as Database, sessions };
      } finally {
        conn.release();
      }
    },

    async save({ db, sessions }: Snapshot) {
      const pending: { table: string; upserts: Record<string, unknown>[]; deletes: string[]; next: Map<string, string> }[] = [];
      for (const t of TABLES) {
        const prev = saved.get(t.table) ?? new Map<string, string>();
        const next = new Map<string, string>();
        const upserts: Record<string, unknown>[] = [];
        (db[t.key] as { id: string }[]).forEach((row, position) => {
          const fp = fingerprint(position, row);
          next.set(row.id, fp);
          if (prev.get(row.id) !== fp) upserts.push({ id: row.id, position, ...t.cols(row), data: JSON.stringify(row) });
        });
        const deletes = [...prev.keys()].filter((id) => !next.has(id));
        if (upserts.length || deletes.length) pending.push({ table: t.table, upserts, deletes, next });
      }
      const contentJson = JSON.stringify(db.content);
      const contentChanged = contentJson !== savedContent;
      const sessionUpserts = [...sessions].filter(([h, exp]) => savedSessions.get(h) !== exp);
      const sessionDeletes = [...savedSessions.keys()].filter((h) => !sessions.has(h));
      if (!pending.length && !contentChanged && !sessionUpserts.length && !sessionDeletes.length) return;

      const conn = await connect();
      try {
        await conn.beginTransaction();
        for (const p of pending) {
          for (let i = 0; i < p.upserts.length; i += 500) {
            const chunk = p.upserts.slice(i, i + 500);
            const cols = Object.keys(chunk[0]);
            const placeholders = chunk.map(() => `(${cols.map(() => '?').join(', ')})`).join(', ');
            const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = VALUES(${c})`).join(', ');
            await conn.query(
              `INSERT INTO ${p.table} (${cols.join(', ')}) VALUES ${placeholders} ON DUPLICATE KEY UPDATE ${updates}`,
              chunk.flatMap((r) => cols.map((c) => r[c])),
            );
          }
          if (p.deletes.length) await conn.query(`DELETE FROM ${p.table} WHERE id IN (?)`, [p.deletes]);
        }
        if (contentChanged)
          await conn.query("INSERT INTO site_content (id, data) VALUES ('site', ?) ON DUPLICATE KEY UPDATE data = VALUES(data)", [contentJson]);
        for (const [hash, exp] of sessionUpserts)
          await conn.query('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?) ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)', [hash, exp]);
        if (sessionDeletes.length) await conn.query('DELETE FROM admin_sessions WHERE token_hash IN (?)', [sessionDeletes]);
        await conn.commit();
      } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
      } finally {
        conn.release();
      }
      // Só depois do commit o estado gravado é atualizado.
      for (const p of pending) saved.set(p.table, p.next);
      savedContent = contentJson;
      savedSessions = new Map(sessions);
    },

    async ping() {
      await pool.query('SELECT 1');
    },
  };
}
