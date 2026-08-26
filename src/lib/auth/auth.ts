import { createServerFn } from "@tanstack/react-start";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";

/**
 * Auth + entitlement server functions. All Node-only modules (mysql2, crypto,
 * cookies) are imported lazily inside the handlers so they never reach the
 * client bundle.
 */

export interface Credentials {
  email: string;
  password: string;
}

export interface AuthState {
  user: { id: number; email: string; isAdmin: boolean } | null;
  plan: "free" | "pro";
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Current signed-in user and their plan (from the subscriptions table). */
export const getCurrentUser = createServerFn().handler(async (): Promise<AuthState> => {
  const { dbConfigured } = await import("../db/pool");
  if (!dbConfigured()) return { user: null, plan: "free" };

  const { getSessionUser } = await import("./session");
  const user = await getSessionUser();
  if (!user) return { user: null, plan: "free" };

  const { getPool } = await import("../db/pool");
  const pool = await getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT status FROM subscriptions WHERE user_id = ? LIMIT 1",
    [user.id],
  );
  const status = rows[0]?.["status"];
  const plan = status === "active" || status === "trialing" ? "pro" : "free";
  return { user, plan };
});

export const signUp = createServerFn({ method: "POST" })
  .validator((data: Credentials) => data)
  .handler(async ({ data }): Promise<AuthState> => {
    const email = data.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new Error("Please enter a valid email address.");
    if (data.password.length < 8) throw new Error("Password must be at least 8 characters.");

    const { getPool } = await import("../db/pool");
    const { hashPassword } = await import("./password");
    const { createSession } = await import("./session");
    const pool = await getPool();

    const [existing] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (existing.length > 0) throw new Error("An account with that email already exists.");

    const [res] = await pool.query<ResultSetHeader>(
      "INSERT INTO users (email, password_hash) VALUES (?, ?)",
      [email, hashPassword(data.password)],
    );
    const userId = res.insertId;
    await pool.query(
      "INSERT INTO subscriptions (user_id, status, plan) VALUES (?, 'none', 'free')",
      [userId],
    );
    await createSession(userId);

    const { logActivity, isAdminEmail } = await import("./activity");
    await logActivity(pool, userId, "signup", email);
    return { user: { id: userId, email, isAdmin: isAdminEmail(email) }, plan: "free" };
  });

export const signIn = createServerFn({ method: "POST" })
  .validator((data: Credentials) => data)
  .handler(async ({ data }): Promise<AuthState> => {
    const email = data.email.trim().toLowerCase();
    const { getPool } = await import("../db/pool");
    const { verifyPassword } = await import("./password");
    const { createSession } = await import("./session");
    const pool = await getPool();

    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT id, email, password_hash, is_admin FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    const row = rows[0];
    if (!row || !verifyPassword(data.password, String(row["password_hash"]))) {
      throw new Error("Email or password is incorrect.");
    }
    const userId = Number(row["id"]);
    await createSession(userId);

    const [subRows] = await pool.query<RowDataPacket[]>(
      "SELECT status FROM subscriptions WHERE user_id = ? LIMIT 1",
      [userId],
    );
    const status = subRows[0]?.["status"];
    const plan = status === "active" || status === "trialing" ? "pro" : "free";

    const { logActivity, isAdminEmail } = await import("./activity");
    await logActivity(pool, userId, "signin", email);
    const isAdmin = Number(row["is_admin"]) === 1 || isAdminEmail(String(row["email"]));
    return { user: { id: userId, email: String(row["email"]), isAdmin }, plan };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { dbConfigured } = await import("../db/pool");
  if (dbConfigured()) {
    const { destroySession } = await import("./session");
    await destroySession();
  }
  return { ok: true };
});

/**
 * Pulls the latest subscription status from Stripe for the signed-in user and
 * writes it to the DB. Called after Checkout returns; also a reasonable manual
 * "refresh" until a Stripe webhook is added for real-time updates.
 */
export const syncSubscription = createServerFn({ method: "POST" }).handler(async () => {
  const { dbConfigured } = await import("../db/pool");
  if (!dbConfigured()) return { plan: "free" as const };

  const { getSessionUser } = await import("./session");
  const user = await getSessionUser();
  if (!user) return { plan: "free" as const };

  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) return { plan: "free" as const };

  const { getPool } = await import("../db/pool");
  const pool = await getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT stripe_customer_id FROM users WHERE id = ? LIMIT 1",
    [user.id],
  );
  const customerId = rows[0]?.["stripe_customer_id"];
  if (!customerId) return { plan: "free" as const };

  const { default: Stripe } = await import("stripe");
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  const subs = await stripe.subscriptions.list({ customer: String(customerId), limit: 1 });
  const sub = subs.data[0];
  const status = sub?.status ?? "none";
  const plan = status === "active" || status === "trialing" ? "pro" : "free";

  await pool.query(
    `INSERT INTO subscriptions (user_id, stripe_subscription_id, status, plan)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stripe_subscription_id = VALUES(stripe_subscription_id),
       status = VALUES(status), plan = VALUES(plan)`,
    [user.id, sub?.id ?? null, status, plan],
  );
  return { plan };
});
