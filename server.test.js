const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { WebSocket } = require("ws");
const { server } = require("./server");

let url;
before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port;
});
after(() => server.close());

test("Ludo Checkout uses the current Stripe card filter and a private account reference", () => {
  const { checkoutOptions } = require("./support");
  const options = checkoutOptions("sample-user", "price_test", "https://example.com");
  assert.deepEqual(options.allowed_payment_method_types, ["card"]);
  assert.equal("payment_method_types" in options, false);
  assert.match(options.client_reference_id, /^[a-f0-9]{64}$/);
  assert.equal(options.metadata.product, "ludo-dice");
  assert.deepEqual(options.line_items, [{ price: "price_test", quantity: 1 }]);
});

test("supporter access requires a paid Ludo Checkout session for the configured price", async () => {
  const { fulfill } = require("./support");
  const session = { metadata: { product: "ludo-dice" }, id: "cs_test", mode: "payment",
    client_reference_id: "a".repeat(64), amount_total: 250, currency: "gbp", payment_status: "paid",
    line_items: { data: [{ price: { id: "price_test" } }] } };
  const writes = [];
  const db = values => writes.push(values);
  for (const change of [{ payment_status: "unpaid" }, { amount_total: 0 }, { client_reference_id: null },
    { metadata: {} }, { currency: "usd" }, { client_reference_id: "invalid" }, { line_items: { data: [] } }]) {
    assert.equal(await fulfill({ ...session, ...change }, "price_test", db), false);
  }
  assert.equal(await fulfill(session, "price_other", db), false);
  assert.equal(await fulfill(session, "price_test", db), true);
  assert.deepEqual(writes, [{ action: "grant", account: "a".repeat(64), checkout: "cs_test", amount: 250, currency: "gbp" }]);
  await assert.rejects(fulfill(session, "price_test", () => false), /not confirmed/);
});

test("Google login checks origin, keeps identity private and signs out", async t => {
  const { OAuth2Client } = require("google-auth-library");
  const { origin } = require("./auth");
  const endpoint = url + "/api/auth";
  const headers = { origin, "Content-Type": "application/json" };
  const login = { method: "POST", headers, body: JSON.stringify({ credential: "fixture" }) };
  assert.equal((await fetch(endpoint, { ...login, headers: {} })).status, 403);
  const { audience } = await (await fetch(endpoint)).json();
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async options => {
    assert.equal(options.audience, audience);
    assert.equal(options.idToken, "fixture");
    return { getPayload: () => ({ sub: "private-id", given_name: "PrivateName" }) };
  });
  const response = await fetch(endpoint, login);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).supporter, false);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  const session = { headers: { cookie, origin } };
  assert.equal((await (await fetch(endpoint, session)).json()).name, "PrivateName");
  const socket = new WebSocket(url.replace("http:", "ws:") + "/?room=LOGIN", session);
  t.after(() => socket.close(4000));
  await once(socket, "message");
  socket.send(JSON.stringify({ type: "join", host: true, sessionId: "guest-session", name: "Nickname" }));
  const [data] = await once(socket, "message");
  assert.match(String(data), /Nickname/);
  assert.doesNotMatch(String(data), /private-id|PrivateName|guest-session/);
  await fetch(endpoint, { ...session, method: "DELETE" });
  assert.equal((await (await fetch(endpoint, session)).json()).name, null);
});

test("music can seek to the end and restart at byte zero", async () => {
  const get = range => fetch(url + "/one-more-six.mp3", { headers: { Range: "bytes=" + range } });
  const tail = await get("-8");
  assert.equal(tail.status, 206);
  assert.equal((await tail.arrayBuffer()).byteLength, 8);
  const head = await get("0-15");
  assert.equal(head.status, 206);
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  assert.match(head.headers.get("content-range"), /^bytes 0-15\/\d+$/);
  assert.equal((await head.arrayBuffer()).byteLength, 16);
  assert.equal((await get("999999999-")).status, 416);
});

async function join(t, code, name, host = false, color = "#4285f4", colourDie = false) {
  const socket = new WebSocket(url.replace("http:", "ws:") + "/?room=" + code);
  t.after(() => socket.close(4000));
  const next = async () => JSON.parse((await once(socket, "message"))[0]);
  await next();
  const send = (type, data) => socket.send(JSON.stringify({ type, ...data }));
  send("join", { name, host, sessionId: "session-" + name, color, colourDie });
  const reply = await next();
  return { socket, next, send, reply };
}

test("only listed waiting rooms appear and only existing players can return after start", async t => {
  const find = async () => (await (await fetch(url + "/api/find-room")).json()).code;
  const host = await join(t, "FIND", "A", true);
  assert.equal(await find(), null);
  for (const listed of [true, false, true]) {
    host.send("listing", { listed });
    await host.next();
    assert.equal(await find(), listed ? "FIND" : null);
  }
  host.send("start");
  await host.next();
  assert.equal(await find(), null);
  assert.match((await join(t, "FIND", "B")).reply.message, /already started/);
  assert.equal((await join(t, "FIND", "A")).reply.state.phase, "playing");
});

test("host controls, reconnect, reset and handover", { timeout: 5000 }, async (t) => {
  const host = await join(t, "TABLE", "A", true, "#000000");
  const player = await join(t, "TABLE", "B");
  const seats = player.reply.state.seats;
  assert.equal(seats[0].isHost, true);
  assert(!JSON.stringify(player.reply).includes("session-"));
  const preview = await (await fetch(url + "/api/room/TABLE")).json();
  assert.deepEqual(Object.keys(preview.seats[0]).sort(), ["color", "type"]);
  player.send("start");
  player.send("reset");
  player.socket.close();
  const held = await host.next();
  assert.equal(held.state.phase, "lobby");
  assert(held.state.seats[1].disconnected);
  const back = await join(t, "TABLE", "B");
  assert.equal(back.reply.state.seats.filter(s => s.type === "human").length, 2);
  host.send("settings", { launchAssist: true });
  assert((await host.next()).state.settings.launchAssist);
  host.send("start");
  assert.equal((await host.next()).state.phase, "playing");
  host.send("reset");
  const reset = (await host.next()).state;
  assert.equal(reset.phase, "lobby");
  assert(reset.settings.launchAssist);
  assert.deepEqual(reset.seats, back.reply.state.seats);
  const handover = new Promise(resolve => {
    back.socket.on("message", data => {
      const { state } = JSON.parse(data);
      if (state.seats[0].type === "ai") resolve(state);
    });
  });
  host.socket.close(4000);
  assert((await handover).seats[1].isHost);
});

test("a preview or join cannot create an unknown room", async (t) => {
  assert.equal((await fetch(url + "/api/room/MISSING")).status, 404);
  assert.match((await join(t, "MISSING", "B")).reply.message, /not found/);
});

test("other players see the roller's chosen finish", { timeout: 5000 }, async (t) => {
  for (const colourDie of [false, true]) {
    const code = colourDie ? "COLOUR" : "CLASSIC";
    const host = await join(t, code, "A", true, "#000000", colourDie);
    const guest = await join(t, code, "B");
    host.send("start");
    await guest.next();
    host.send("roll");
    const { lastRoll } = (await guest.next()).state;
    assert.equal(lastRoll.color, colourDie ? "#000000" : "#ffffff");
  }
});

test("an AI roll has time to land before the next action", { timeout: 5500 }, async (t) => {
  const host = await join(t, "TIMING", "A", true);
  host.send("start");
  await host.next();
  const roll = (await host.next()).state;
  assert.equal(roll.rollId, 1);
  let early = false;
  host.socket.once("message", () => { early = true; });
  await new Promise(resolve => setTimeout(resolve, 1750));
  assert.equal(early, false);
});
