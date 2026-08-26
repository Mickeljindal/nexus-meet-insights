import { createHash, randomBytes } from "node:crypto";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "../db/pool";

const COOKIE = "kivora_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export interface AuthUser {
  id: number;
  email: string;
  isAdmin: boolean;
}

/** Sessions are stored by the SHA-256 of the token, so a DB leak can't be replayed. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const id = hashToken(token);
  const expires = new Date(Date.now() + MAX_AGE_SEC * 1000);
  const pool = await getPool();
  await pool.query("INSERT INTO auth_sessions (id, user_id, expires_at) VALUES (?, ?, ?)", [
    id,
    userId,
    expires,
  ]);
  setCookie(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const id = hashToken(token);
  const pool = await getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT u.id AS id, u.email AS email, u.is_admin AS is_admin, s.expires_at AS expires_at
       FROM auth_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  if (new Date(row["expires_at"]).getTime() < Date.now()) {
    await pool.query("DELETE FROM auth_sessions WHERE id = ?", [id]);
    return null;
  }
  const { isAdminEmail } = await import("./activity");
  const email = String(row["email"]);
  return {
    id: Number(row["id"]),
    email,
    isAdmin: Number(row["is_admin"]) === 1 || isAdminEmail(email),
  };
}

export async function destroySession(): Promise<void> {
  const token = getCookie(COOKIE);
  if (token) {
    const pool = await getPool();
    await pool.query("DELETE FROM auth_sessions WHERE id = ?", [hashToken(token)]);
  }
  deleteCookie(COOKIE, { path: "/" });
}
