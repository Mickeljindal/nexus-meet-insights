import { createServerFn } from "@tanstack/react-start";
import type { RowDataPacket } from "mysql2/promise";

/**
 * Creates a Stripe Checkout Session for the signed-in user's Pro subscription.
 *
 * Server-side only: the secret key never reaches the browser, Stripe is loaded
 * lazily, and it's built with the fetch HTTP client so it runs on Node
 * (Kloudbean) or the edge. The Stripe customer is created once and stored on
 * the user row, so subscriptions stay tied to the account.
 *
 * Env (see .env.example): STRIPE_SECRET_KEY, STRIPE_PRICE_PRO, APP_URL
 */
export const createCheckoutSession = createServerFn({ method: "POST" })
  .validator((data: { origin: string }) => data)
  .handler(async ({ data }) => {
    const key = process.env["STRIPE_SECRET_KEY"];
    const price = process.env["STRIPE_PRICE_PRO"];
    if (!key || !price) return { configured: false as const };

    const { dbConfigured } = await import("../db/pool");
    if (!dbConfigured()) return { configured: false as const };

    const { getSessionUser } = await import("../auth/session");
    const user = await getSessionUser();
    if (!user) return { needsAuth: true as const };

    const { getPool } = await import("../db/pool");
    const pool = await getPool();

    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });

    // Reuse or create the Stripe customer for this account.
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT stripe_customer_id FROM users WHERE id = ? LIMIT 1",
      [user.id],
    );
    let customerId = rows[0]?.["stripe_customer_id"] as string | null | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { kivora_user_id: String(user.id) },
      });
      customerId = customer.id;
      await pool.query("UPDATE users SET stripe_customer_id = ? WHERE id = ?", [
        customerId,
        user.id,
      ]);
    }

    const origin = process.env["APP_URL"] || data.origin;
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: true,
      client_reference_id: String(user.id),
      success_url: `${origin}/pricing?upgrade=success`,
      cancel_url: `${origin}/pricing?upgrade=cancel`,
    });

    return { configured: true as const, url: session.url };
  });
