import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

type Database = PgliteDatabase<typeof schema>;

type DbBundle = {
  client: PGlite;
  db: Database;
};

const globalForDb = globalThis as unknown as {
  __gestao360Db?: Promise<DbBundle>;
  __gestao360MigracoesDev?: string;
};

function resolveDataDir() {
  const dir = process.env.DATABASE_DIR ?? ".data/gestao360";
  return path.isAbsolute(dir) ? dir : path.resolve(/* turbopackIgnore: true */ process.cwd(), dir);
}

function resolveMigrationsDir() {
  return path.resolve(process.cwd(), "src/db/migrations");
}

async function runMigrations(client: PGlite) {
  await client.exec(
    `CREATE TABLE IF NOT EXISTS _migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());`,
  );
  const dir = resolveMigrationsDir();
  if (!fs.existsSync(dir)) return;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const already = await client.query<{ id: string }>(`SELECT id FROM _migrations WHERE id = $1`, [file]);
    if (already.rows.length > 0) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await client.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query(`INSERT INTO _migrations (id) VALUES ($1)`, [file]);
    });
  }
}

async function init(): Promise<DbBundle> {
  const dataDir = resolveDataDir();
  fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  const client = new PGlite(dataDir);
  await client.waitReady;
  await runMigrations(client);
  const db = drizzle(client, { schema });
  return { client, db };
}

export async function getDb(): Promise<DbBundle> {
  // O hot reload conserva a conexão. Ao adicionar uma migração, aplique-a
  // antes de servir páginas com o novo esquema, sem abrir outro PGlite.
  if (process.env.NODE_ENV === "development") {
    const assinatura = fs.readdirSync(resolveMigrationsDir()).filter((arquivo) => arquivo.endsWith(".sql")).sort().join("|");
    const anterior = globalForDb.__gestao360Db;
    if (anterior && assinatura !== globalForDb.__gestao360MigracoesDev) {
      globalForDb.__gestao360Db = anterior.then(async (bundle) => {
        try {
          await runMigrations(bundle.client);
          return bundle;
        } catch (error) {
          globalForDb.__gestao360Db = anterior;
          globalForDb.__gestao360MigracoesDev = undefined;
          throw error;
        }
      });
    }
    globalForDb.__gestao360MigracoesDev = assinatura;
  }
  if (!globalForDb.__gestao360Db) {
    globalForDb.__gestao360Db = init().catch((error) => {
      globalForDb.__gestao360Db = undefined;
      throw error;
    });
  }
  return globalForDb.__gestao360Db;
}

/** Executa SQL parametrizado e devolve as linhas tipadas. */
export async function rawRows<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const { client } = await getDb();
  const result = await client.query<T>(text, params);
  return result.rows;
}

export type { Database };
export { schema };
