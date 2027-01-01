import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

type Db = LibSQLDatabase<typeof schema>;

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL || "file:./storage/reversere.db";
  if (url.startsWith("file:")) {
    mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
  }
  const db = drizzle(createClient({ url }), { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
}

// Kept on globalThis so dev hot reloads reuse one connection.
const store = globalThis as typeof globalThis & { __reverseReDb?: Promise<Db> };

/** Opens the database and applies pending migrations on first use. */
export function getDb(): Promise<Db> {
  store.__reverseReDb ??= open().catch((error) => {
    store.__reverseReDb = undefined;
    throw error;
  });
  return store.__reverseReDb;
}
