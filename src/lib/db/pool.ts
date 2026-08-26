import type { Pool } from "mysql2/promise";

/**
 * MySQL/MariaDB connection pool for Kloudbean.
 *
 * The driver is imported dynamically so it never lands in the client bundle,
 * and the pool is created lazily on first use. Schema is ensured once per
 * process. Configure via env (see .env.example):
 *   DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
 */

let poolPromise: Promise<Pool> | null = null;
let schemaReady = false;

export function dbConfigured(): boolean {
  return Boolean(process.env["DB_HOST"] && process.env["DB_NAME"]);
}

export async function getPool(): Promise<Pool> {
  if (!poolPromise) {
    poolPromise = (async () => {
      const mysql = await import("mysql2/promise");
      return mysql.createPool({
        host: process.env["DB_HOST"] ?? "127.0.0.1",
        port: Number(process.env["DB_PORT"] ?? 3306),
        user: process.env["DB_USER"] ?? "",
        password: process.env["DB_PASSWORD"] ?? "",
        database: process.env["DB_NAME"] ?? "",
        connectionLimit: 10,
        waitForConnections: true,
        enableKeepAlive: true,
      });
    })();
  }
  const pool = await poolPromise;
  if (!schemaReady) {
    const { runMigrations } = await import("./migrate");
    await runMigrations(pool);
    schemaReady = true;
  }
  return pool;
}
