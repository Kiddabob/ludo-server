const { createHash, createHmac } = require("node:crypto");
const Stripe = require("stripe");
const { LUDO_BRIDGE_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID } = process.env;
const stripe = STRIPE_SECRET_KEY && new Stripe(STRIPE_SECRET_KEY);
const configured = Boolean(LUDO_BRIDGE_KEY?.length >= 32 && stripe && STRIPE_WEBHOOK_SECRET && STRIPE_PRICE_ID);
const enabled = configured && process.env.LUDO_CHECKOUT_ENABLED === "true";

function accountHash(sub) {
  return createHash("sha256").update("kiddabob-ludo:" + sub).digest("hex");
}

async function bridge(data) {
  const body = JSON.stringify(data);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", LUDO_BRIDGE_KEY).update(timestamp + "." + body).digest("hex");
  const response = await fetch("https://kiddabob.co.uk/ludo-support.php", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { "Content-Type": "application/json", "X-Ludo-Time": String(timestamp), "X-Ludo-Signature": signature },
    body
  });
  if (!response.ok) throw new Error("Supporter storage unavailable", { cause: response.status });
  const { unlocked, founder } = await response.json();
  if (typeof unlocked !== "boolean") throw new Error("Invalid supporter response");
  return { unlocked, founder: unlocked && Number.isInteger(founder) && founder >= 1 && founder <= 100 ? founder : null };
}

async function membership(sub) {
  if (!LUDO_BRIDGE_KEY) return { unlocked: false, founder: null };
  return bridge({ action: "check", account: accountHash(sub) });
}

async function checkStorage() {
  if (!LUDO_BRIDGE_KEY || LUDO_BRIDGE_KEY.length < 32) {
    console.warn("Ludo storage: signing key missing or too short");
    return;
  }
  try {
    await membership("storage-health-check");
    console.log("Ludo storage: signed database read succeeded");
  } catch (error) {
    const reason = Number.isInteger(error.cause) ? "HTTP " + error.cause : "connection or response error";
    console.error("Ludo storage: signed database read failed (" + reason + ")");
  }
}

async function getSupportPrice() {
  const price = await stripe.prices.retrieve(STRIPE_PRICE_ID);
  if (!price.livemode || !price.custom_unit_amount || !price.active ||
      price.currency !== "gbp" || price.type !== "one_time") throw new Error("Invalid supporter price");
  return price;
}

async function checkStripePrice() {
  if (!stripe || !STRIPE_PRICE_ID) return;
  try {
    await getSupportPrice();
    console.log("Ludo Stripe: live GBP custom price verified");
  } catch {
    console.error("Ludo Stripe: live price check failed");
  }
}

async function fulfill(session, price, save = async data => (await bridge(data)).unlocked) {
  if (session.metadata?.product !== "ludo-dice" || session.mode !== "payment" ||
      session.payment_status !== "paid" || !(session.amount_total > 0) ||
      session.currency !== "gbp" || !/^[a-f0-9]{64}$/.test(session.client_reference_id) ||
      session.line_items?.data.length !== 1 || session.line_items.data[0]?.price?.id !== price) return false;
  const saved = await save({ action: "grant", account: session.client_reference_id,
    checkout: session.id, amount: session.amount_total, currency: session.currency });
  if (!saved) throw new Error("Unlock not confirmed");
  return true;
}

function checkoutOptions(sub, priceId, origin) {
  return {
    allowed_payment_method_types: ["card"],
    mode: "payment", client_reference_id: accountHash(sub), metadata: { product: "ludo-dice" },
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: origin + "/?support=received", cancel_url: origin + "/"
  };
}

async function support(request, response, path, user, origin) {
  const done = (status, data = {}) => {
    response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify(data));
  };
  if (!configured || request.method !== "POST") return done(404);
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
        if (session.payment_status === "paid" && !await fulfill(session, STRIPE_PRICE_ID)) return done(503);
      }
      return done(200);
    }
    if (!enabled || !user || request.headers.origin !== origin) return done(403);
    if (user.owner || (await membership(user.sub)).unlocked) return done(409);
    const price = await getSupportPrice();
    const session = await stripe.checkout.sessions.create(checkoutOptions(user.sub, price.id, origin));
    done(200, { url: session.url });
  } catch { done(503); }
}
module.exports = { enabled, membership, fulfill, support, checkStorage, checkStripePrice, checkoutOptions };
