import { createServerFn } from "@tanstack/react-start";
import type { RowDataPacket } from "mysql2/promise";

/**
 * Opens the Stripe Customer Billing Portal so a user can update their card,
 * view invoices or cancel — all handled by Stripe, no billing UI to maintain.
 */
export const createBillingPortalSession = createServerFn({ method: "POST" })
  .validator((data: { origin: string }) => data)
  .handler(async ({ data }) => {
    const key = process.env["STRIPE_SECRET_KEY"];
    if (!key) return { configured: false as const };

    const { dbConfigured } = await import("../db/pool");
    if (!dbConfigured()) return { configured: false as const };

    const { getSessionUser } = await import("../auth/session");
    const user = await getSessionUser();
    if (!user) return { needsAuth: true as const };

    const { getPool } = await import("../db/pool");
    const pool = await getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT stripe_customer_id FROM users WHERE id = ? LIMIT 1",
      [user.id],
    );
    const customerId = rows[0]?.["stripe_customer_id"];
    if (!customerId) return { noCustomer: true as const };

    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
    const origin = process.env["APP_URL"] || data.origin;
    const session = await stripe.billingPortal.sessions.create({
      customer: String(customerId),
      return_url: `${origin}/account`,
    });
    return { configured: true as const, url: session.url };
  });
