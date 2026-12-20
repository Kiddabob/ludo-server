const { Pool } = require("pg");
const Stripe = require("stripe");
const { DATABASE_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID } = process.env;
const pool = DATABASE_URL && new Pool({ connectionString: DATABASE_URL, max: 4, connectionTimeoutMillis: 5000 });
const stripe = STRIPE_SECRET_KEY && new Stripe(STRIPE_SECRET_KEY);
const enabled = Boolean(pool && stripe && STRIPE_WEBHOOK_SECRET && STRIPE_PRICE_ID);

async function unlocked(sub) {
  if (!pool) return false;
  const result = await pool.query("SELECT 1 FROM ludo_supporters WHERE google_sub=$1", [sub]);
  return result.rowCount > 0;
}

async function fulfill(session, price, db) {
  if (session.metadata?.product !== "ludo-dice" || session.mode !== "payment" ||
      session.payment_status !== "paid" || !(session.amount_total > 0) ||
      !session.client_reference_id || session.line_items?.data[0]?.price?.id !== price) return false;
  await db.query(`INSERT INTO ludo_supporters (google_sub, checkout_id, amount, currency)
    VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
    [session.client_reference_id, session.id, session.amount_total, session.currency]);
  return true;
}

async function support(request, response, path, user, origin) {
  const done = (status, data = {}) => {
    response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify(data));
  };
  if (!enabled || request.method !== "POST") return done(404);
  try {
    if (path === "/api/stripe/webhook") {
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 524288) return done(413);
        chunks.push(chunk);
      }
      let event;
      try {
        event = stripe.webhooks.constructEvent(Buffer.concat(chunks), request.headers["stripe-signature"], STRIPE_WEBHOOK_SECRET);
      } catch { return done(400); }
      if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)
          && event.data.object.metadata?.product === "ludo-dice") {
        const session = await stripe.checkout.sessions.retrieve(event.data.object.id, { expand: ["line_items"] });
        await fulfill(session, STRIPE_PRICE_ID, pool);
      }
      return done(200);
    }
    if (!user || request.headers.origin !== origin) return done(403);
    if (user.owner || await unlocked(user.sub)) return done(409);
    const price = await stripe.prices.retrieve(STRIPE_PRICE_ID);
    if (!price.custom_unit_amount || !price.active || price.type !== "one_time") return done(503);
    const session = await stripe.checkout.sessions.create({
      mode: "payment", client_reference_id: user.sub, metadata: { product: "ludo-dice" },
      line_items: [{ price: price.id, quantity: 1 }],
      success_url: origin + "/?support=received", cancel_url: origin + "/"
    });
    done(200, { url: session.url });
  } catch { done(503); }
}
module.exports = { enabled, unlocked, fulfill, support };
