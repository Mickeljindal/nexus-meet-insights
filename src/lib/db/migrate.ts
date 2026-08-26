import type { Pool, RowDataPacket } from "mysql2/promise";

/**
 * Versioned SQL migrations.
 *
 * Migrations are applied automatically the first time the app touches the DB
 * (see pool.ts), so on Kloudbean you just point the app at the empty MariaDB
 * it provisions — the tables build themselves on first request. Each migration
 * runs once and is recorded in `schema_migrations`; an advisory lock ensures
 * only one process migrates even under PM2 clustering.
 *
 * To evolve the schema later: append a new entry with the next number. Never
 * edit an already-shipped migration — add a new one.
 */

interface Migration {
  name: string;
  statements: string[];
}

const MIGRATIONS: Migration[] = [
  {
    name: "0001_init",
    statements: [
      `CREATE TABLE IF NOT EXISTS users (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        stripe_customer_id VARCHAR(255) NULL,
        is_admin TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

      `CREATE TABLE IF NOT EXISTS auth_sessions (
        id CHAR(64) NOT NULL PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_sessions_user (user_id),
        CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

      `CREATE TABLE IF NOT EXISTS subscriptions (
        user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
        stripe_subscription_id VARCHAR(255) NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'none',
        plan VARCHAR(20) NOT NULL DEFAULT 'free',
        current_period_end DATETIME NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_subs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

      `CREATE TABLE IF NOT EXISTS activity_log (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NULL,
        type VARCHAR(50) NOT NULL,
        detail VARCHAR(500) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_activity_created (created_at),
        INDEX idx_activity_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    ],
  },
];

/** Applies any pending migrations. Idempotent and safe to call on every boot. */
export async function runMigrations(pool: Pool): Promise<void> {
  const conn = await pool.getConnection();
  try {
    // Advisory lock: only one worker migrates at a time.
    await conn.query("SELECT GET_LOCK('kivora_migrate', 30)");
    try {
      await conn.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
          name VARCHAR(191) NOT NULL PRIMARY KEY,
          applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      );
      const [rows] = await conn.query<RowDataPacket[]>("SELECT name FROM schema_migrations");
      const applied = new Set(rows.map((r) => String(r["name"])));

      for (const migration of MIGRATIONS) {
        if (applied.has(migration.name)) continue;
        for (const statement of migration.statements) {
          await conn.query(statement);
        }
        await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [migration.name]);
      }
    } finally {
      await conn.query("SELECT RELEASE_LOCK('kivora_migrate')");
    }
  } finally {
    conn.release();
  }
}
