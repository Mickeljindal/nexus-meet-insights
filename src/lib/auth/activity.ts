import type { Pool } from "mysql2/promise";

/** Records an activity event. Best-effort — never blocks the main flow. */
export async function logActivity(
  pool: Pool,
  userId: number | null,
  type: string,
  detail?: string,
): Promise<void> {
  try {
    await pool.query("INSERT INTO activity_log (user_id, type, detail) VALUES (?, ?, ?)", [
      userId,
      type,
      detail ?? null,
    ]);
  } catch {
    /* logging must never break the request */
  }
}

/** Emails granted admin via env (comma-separated ADMIN_EMAILS), lowercased. */
export function isAdminEmail(email: string): boolean {
  const list = (process.env["ADMIN_EMAILS"] ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}
