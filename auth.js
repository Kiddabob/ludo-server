const crypto = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");
const { enabled, membership } = require("./support");

const audience = "377115408540-jp881b34muah3ubo9od7jarnrtffnldu.apps.googleusercontent.com";
const origin = "https://ludo.kiddabob.co.uk";
const client = new OAuth2Client(audience);
const sessions = new Map();
const cookie = "__Host-ludo";
const lifetime = 86400;
const ownerDigest = "c767b422630f99c6a383732448956be447146f8da04fb573161631e1cf061ad6";

function ownsDice({ email, email_verified }) {
  if (email_verified !== true || typeof email !== "string") return false;
  return crypto.createHash("sha256").update(email.toLowerCase()).digest("hex") === ownerDigest;
}

function sessionKey(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)__Host-ludo=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function account(request) {
  const session = sessions.get(sessionKey(request));
  return session?.expires > Date.now() ? session : null;
}

setInterval(() => {
  for (const [key, session] of sessions) {
    if (session.expires <= Date.now()) sessions.delete(key);
  }
}, 3600000).unref();

async function auth(request, response) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json");
  function reply(status, name = null) {
    response.writeHead(status);
    response.end(JSON.stringify({ name, audience, supporter: Boolean(name && session?.supporter),
      founder: name ? session?.founder ?? null : null,
      checkout: Boolean(name && enabled && session?.storageReady) }));
  }
  let session = account(request);
  async function profile() {
    if (session) {
      try {
        const access = session.owner ? { unlocked: true, founder: "Owner" } : await membership(session.sub);
        session.supporter = access.unlocked;
        session.founder = access.founder;
        session.storageReady = true;
      } catch { session.storageReady = false; }
    }
    reply(200, session?.name);
  }
  if (request.method === "GET") return profile();
  if (request.headers.origin !== origin) return reply(403);
  const attrs = "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=";
  if (request.method === "DELETE") {
    sessions.delete(sessionKey(request));
    response.setHeader("Set-Cookie", cookie + "=" + attrs + "0");
    return reply(200);
  }
  if (request.method !== "POST" || request.headers["content-type"] !== "application/json") return reply(400);
  try {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 16384) return reply(413);
    }
    const { credential } = JSON.parse(body);
    if (typeof credential !== "string" || !credential) return reply(400);
    const ticket = await client.verifyIdToken({ idToken: credential, audience });
    const claims = ticket.getPayload();
    const { sub, given_name } = claims;
    if (!sub) return reply(401);
    const key = crypto.randomBytes(32).toString("hex");
    const name = given_name || "Google player";
    sessions.delete(sessionKey(request));
    session = { sub, name, owner: ownsDice(claims), expires: Date.now() + lifetime * 1000 };
    sessions.set(key, session);
    response.setHeader("Set-Cookie", cookie + "=" + key + attrs + lifetime);
    return profile();
  } catch {
    reply(401);
  }
}

module.exports = { auth, account, origin };
