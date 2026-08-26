import { createServerFn } from "@tanstack/react-start";
import type { Pool, RowDataPacket } from "mysql2/promise";

/**
 * Admin-only server functions. Every one calls requireAdmin() first, so access
 * is enforced on the server regardless of what the client shows. Admin status
 * comes from users.is_admin OR the ADMIN_EMAILS env allowlist (which is how you
 * bootstrap the first admin without touching the DB).
 */

async function requireAdmin(): Promise<{ pool: Pool; adminId: number }> {
  const { dbConfigured } = await import("../db/pool");
  if (!dbConfigured()) throw new Error("Database is not configured.");
  const { getSessionUser } = await import("./session");
  const user = await getSessionUser();
  if (!user || !user.isAdmin) throw new Error("Not authorized.");
  const { getPool } = await import("../db/pool");
  return { pool: await getPool(), adminId: user.id };
}

export interface AdminStats {
  totalUsers: number;
  proUsers: number;
  signupsThisWeek: number;
  activeSessions: number;
  mrrUsd: number;
}

export const getAdminStats = createServerFn().handler(async (): Promise<AdminStats> => {
  const { pool } = await requireAdmin();
  const [[users]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM users");
  const [[pro]] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM subscriptions WHERE status IN ('active','trialing')",
  );
  const [[week]] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM users WHERE created_at >= (NOW() - INTERVAL 7 DAY)",
  );
  const [[sessions]] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM auth_sessions WHERE expires_at > NOW()",
  );
  const proUsers = Number(pro?.["n"] ?? 0);
  return {
    totalUsers: Number(users?.["n"] ?? 0),
    proUsers,
    signupsThisWeek: Number(week?.["n"] ?? 0),
    activeSessions: Number(sessions?.["n"] ?? 0),
    mrrUsd: proUsers * 19,
  };
});

export interface AdminUser {
  id: number;
  email: string;
  plan: string;
  status: string;
  isAdmin: boolean;
  createdAt: string;
}

export const listUsers = createServerFn()
  .validator((data: { search?: string; limit?: number }) => data)
  .handler(async ({ data }): Promise<AdminUser[]> => {
    const { pool } = await requireAdmin();
    const limit = Math.min(Math.max(data.limit ?? 100, 1), 500);
    const search = (data.search ?? "").trim();
    const where = search ? "WHERE u.email LIKE ?" : "";
    const params = search ? [`%${search}%`, limit] : [limit];
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.email, u.is_admin, u.created_at,
              COALESCE(s.plan, 'free') AS plan, COALESCE(s.status, 'none') AS status
         FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
         ${where}
         ORDER BY u.created_at DESC
         LIMIT ?`,
      params,
    );
    return rows.map((r) => ({
      id: Number(r["id"]),
      email: String(r["email"]),
      plan: String(r["plan"]),
      status: String(r["status"]),
      isAdmin: Number(r["is_admin"]) === 1,
      createdAt: new Date(r["created_at"]).toISOString(),
    }));
  });

export const setUserPlan = createServerFn({ method: "POST" })
  .validator((data: { userId: number; plan: "pro" | "free" }) => data)
  .handler(async ({ data }) => {
    const { pool, adminId } = await requireAdmin();
    const status = data.plan === "pro" ? "active" : "none";
    await pool.query(
      `INSERT INTO subscriptions (user_id, status, plan) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), plan = VALUES(plan)`,
      [data.userId, status, data.plan],
    );
    const { logActivity } = await import("./activity");
    await logActivity(pool, adminId, "admin.set_plan", `user ${data.userId} -> ${data.plan}`);
    return { ok: true };
  });

export const setUserAdmin = createServerFn({ method: "POST" })
  .validator((data: { userId: number; isAdmin: boolean }) => data)
  .handler(async ({ data }) => {
    const { pool, adminId } = await requireAdmin();
    await pool.query("UPDATE users SET is_admin = ? WHERE id = ?", [
      data.isAdmin ? 1 : 0,
      data.userId,
    ]);
    const { logActivity } = await import("./activity");
    await logActivity(
      pool,
      adminId,
      "admin.set_admin",
      `user ${data.userId} -> ${data.isAdmin ? "admin" : "member"}`,
    );
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .validator((data: { userId: number }) => data)
  .handler(async ({ data }) => {
    const { pool, adminId } = await requireAdmin();
    if (data.userId === adminId) throw new Error("You can't delete your own admin account.");
    await pool.query("DELETE FROM users WHERE id = ?", [data.userId]);
    const { logActivity } = await import("./activity");
    await logActivity(pool, adminId, "admin.delete_user", `user ${data.userId}`);
    return { ok: true };
  });

export interface ActivityItem {
  id: number;
  email: string | null;
  type: string;
  detail: string | null;
  createdAt: string;
}

export const listActivity = createServerFn()
  .validator((data: { limit?: number }) => data)
  .handler(async ({ data }): Promise<ActivityItem[]> => {
    const { pool } = await requireAdmin();
    const limit = Math.min(Math.max(data.limit ?? 50, 1), 200);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.id, a.type, a.detail, a.created_at, u.email
         FROM activity_log a LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.created_at DESC LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({
      id: Number(r["id"]),
      email: r["email"] ? String(r["email"]) : null,
      type: String(r["type"]),
      detail: r["detail"] ? String(r["detail"]) : null,
      createdAt: new Date(r["created_at"]).toISOString(),
    }));
  });
