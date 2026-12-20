const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { WebSocket, WebSocketServer } = require("ws");
const { auth, account, origin } = require("./auth");
const { support, checkStorage, checkStripePrice } = require("./support");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const rooms = new Map();
const RECONNECT_GRACE_MS = 15000;
const AI_TURN_DELAY_MS = 1100;
const ROLL_DELAY_MS = 2100;

const MIME_TYPES = {
  ".mp3": "audio/mpeg",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const players = [
  { id: "red", name: "Ruby", color: "#ea4335", start: 1, entry: 50, home: [52, 53, 54, 55, 56, 57] },
  { id: "blue", name: "Azure", color: "#4285f4", start: 14, entry: 11, home: [58, 59, 60, 61, 62, 63] },
  { id: "yellow", name: "Sunny", color: "#fbbc04", start: 27, entry: 24, home: [64, 65, 66, 67, 68, 69] },
  { id: "green", name: "Jade", color: "#34a853", start: 40, entry: 37, home: [70, 71, 72, 73, 74, 75] }
];

const HOME_ENTRY = 51;
const HOME_FINISH = 56;
const safeSquares = new Set([1, 9, 14, 22, 27, 35, 40, 48]);
const COLOR_DISTANCE_MINIMUM = 95;
const AI_FALLBACK_COLORS = [
  "#a142f4",
  "#00acc1",
  "#e91e63",
  "#ff6d00",
  "#7c4dff",
  "#00897b",
  "#c0ca33",
  "#8d6e63"
];

function createGame(roomCode) {
  return {
    roomCode,
    phase: "lobby",
    seats: players.map((player) => ({
      playerId: player.id,
      label: player.name,
      type: "ai",
      clientId: null,
      sessionId: null,
      disconnected: false,
      color: player.color
    })),
    hostSessionId: null,
    turn: 0,
    dice: null,
    rollId: 0,
    lastRoll: null,
    canRoll: true,
    winner: null,
    settings: {
      launchAssist: false
    },
    launchMisses: Object.fromEntries(players.map((player) => [player.id, 0])),
    log: ["Room created. Invite friends or let AI take the open seats."],
    tokens: Object.fromEntries(players.map((player) => [player.id, [-1, -1, -1, -1]]))
  };
}

function publicState({ hostSessionId, seats, ...game }) {
  const dynamicPlayers = players.map((player, index) => ({
    ...player,
    color: seats[index].color
  }));

  return {
    ...game,
    seats: seats.map(({ sessionId, ...seat }) => ({
      ...seat, isHost: Boolean(sessionId && sessionId === hostSessionId)
    })),
    players: dynamicPlayers,
    safeSquares: Array.from(safeSquares)
  };
}

function addLog(game, message) {
  game.log = [message, ...game.log].slice(0, 8);
}

function defaultColorForSeat(index) {
  return players[index]?.color || "#0b57d0";
}

function normalizeHexColor(value) {
  const color = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : null;
}

function hexToRgb(color) {
  const hex = color.replace("#", "");
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
}

function colorDistance(left, right) {
  const a = hexToRgb(left);
  const b = hexToRgb(right);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function colorIsAvailable(game, color, allowedSeatIndex = -1) {
  return game.seats.every((seat, index) => {
    if (index === allowedSeatIndex || seat.type !== "human") return true;
    return colorDistance(seat.color || defaultColorForSeat(index), color) >= COLOR_DISTANCE_MINIMUM;
  });
}

function colorConflicts(color, takenColors) {
  return takenColors.some((used) => colorDistance(used, color) < COLOR_DISTANCE_MINIMUM);
}

function openAiColorForSeat(index, takenColors) {
  const candidates = [defaultColorForSeat(index), ...AI_FALLBACK_COLORS];
  return candidates.find((color) => !colorConflicts(color, takenColors)) || defaultColorForSeat(index);
}

function refreshAiSeatColors(game) {
  const takenColors = game.seats
    .map((seat, index) => seat.type === "human" ? seat.color || defaultColorForSeat(index) : null)
    .filter(Boolean);

  game.seats.forEach((seat, index) => {
    if (seat.type === "human") return;
    seat.color = openAiColorForSeat(index, takenColors);
    takenColors.push(seat.color);
  });
}

function preferredSeatIndex(game, message, sessionId) {
  const existingSeatIndex = game.seats.findIndex((seat) => seat.sessionId === sessionId);
  if (existingSeatIndex >= 0) return existingSeatIndex;

  const hasRequestedSeat = message.seat !== null && message.seat !== undefined && message.seat !== "";
  const requested = hasRequestedSeat ? Number(message.seat) : NaN;
  if (Number.isInteger(requested) && requested >= 0 && requested < game.seats.length && game.seats[requested].type !== "human") {
    return requested;
  }

  const requestedColor = normalizeHexColor(message.color);
  if (requestedColor) {
    const matchingDefault = players.findIndex((player) => colorDistance(player.color, requestedColor) < 12);
    if (matchingDefault >= 0 && game.seats[matchingDefault].type !== "human") return matchingDefault;
  }

  return game.seats.findIndex((seat) => seat.type !== "human");
}

function currentSeat(game) {
  return game.seats[game.turn];
}

function isHumanTurn(game, clientId) {
  const seat = currentSeat(game);
  return seat && seat.type === "human" && seat.clientId === clientId && !seat.disconnected;
}

function isHostClient(game, clientId) {
  return game.seats.some((seat) => seat.clientId === clientId && seat.sessionId === game.hostSessionId);
}

function pathIndexFor(player, value) {
  if (value < 0 || value > HOME_FINISH) return null;
  if (value < HOME_ENTRY) return (player.start + value) % 52;
  return player.home[value - HOME_ENTRY];
}

function availableMoves(game, playerId, dice) {
  const player = players.find((item) => item.id === playerId);
  return game.tokens[playerId]
    .map((position, token) => {
      if (position === HOME_FINISH) return null;
      if (position === -1 && dice === 6) return { token, from: -1, to: 0, boardIndex: player.start };
      if (position >= 0 && position + dice <= HOME_FINISH) {
        return { token, from: position, to: position + dice, boardIndex: pathIndexFor(player, position + dice) };
      }
      return null;
    })
    .filter(Boolean);
}

function nextTurn(game, keepTurn = false) {
  if (!keepTurn) game.turn = (game.turn + 1) % players.length;
  game.dice = null;
  game.canRoll = true;
}

function hasNoLaunchedTokens(game, playerId) {
  return game.tokens[playerId].every((position) => position === -1);
}

function launchAssistToken(game, seat) {
  if (!game.settings?.launchAssist || !hasNoLaunchedTokens(game, seat.playerId)) return false;
  game.launchMisses[seat.playerId] = (game.launchMisses[seat.playerId] || 0) + 1;
  if (game.launchMisses[seat.playerId] < 6) return false;

  game.tokens[seat.playerId][0] = 0;
  game.launchMisses[seat.playerId] = 0;
  addLog(game, `${seat.label} received launch assist and entered token 1.`);
  return true;
}

function rollDice(game, clientId = null) {
  if (game.phase !== "playing" || game.winner || !game.canRoll) return;
  if (clientId && !isHumanTurn(game, clientId)) return;

  const seat = currentSeat(game);
  game.dice = 1 + Math.floor(Math.random() * 6);
  game.rollId += 1;
  game.lastRoll = {
    finish: seat.finish,
    color: seat.colourDie ? seat.color : "#ffffff",
    id: game.rollId,
    playerId: seat.playerId,
    value: game.dice
  };
  game.canRoll = false;
  addLog(game, `${seat.label} rolled a ${game.dice}.`);

  const moves = availableMoves(game, seat.playerId, game.dice);
  if (!moves.length) {
    const assisted = game.dice !== 6 && launchAssistToken(game, seat);
    if (!assisted) addLog(game, `${seat.label} has no legal move.`);
    nextTurn(game, game.dice === 6 || assisted);
  }
}

function captureTokens(game, moverId, boardIndex) {
  if (boardIndex === null || boardIndex > 51 || safeSquares.has(boardIndex)) return 0;
  let captured = 0;

  for (const player of players) {
    if (player.id === moverId) continue;
    game.tokens[player.id] = game.tokens[player.id].map((position) => {
      if (pathIndexFor(player, position) === boardIndex) {
        captured += 1;
        return -1;
      }
      return position;
    });
  }

  return captured;
}

function moveToken(game, clientId, token) {
  if (game.phase !== "playing" || game.winner || game.canRoll || game.dice === null) return;
  if (clientId && !isHumanTurn(game, clientId)) return;

  const seat = currentSeat(game);
  const moves = availableMoves(game, seat.playerId, game.dice);
  const move = moves.find((item) => item.token === token);
  if (!move) return;

  game.tokens[seat.playerId][token] = move.to;
  if (move.from === -1) game.launchMisses[seat.playerId] = 0;
  const captures = captureTokens(game, seat.playerId, move.boardIndex);
  const finished = move.to === HOME_FINISH;
  addLog(game, `${seat.label} moved token ${token + 1}${captures ? ` and captured ${captures}` : ""}.`);

  if (game.tokens[seat.playerId].every((position) => position === HOME_FINISH)) {
    game.winner = seat.playerId;
    game.phase = "finished";
    addLog(game, `${seat.label} wins the game.`);
    return;
  }

  nextTurn(game, game.dice === 6 || captures > 0 || finished);
}

function scheduleAi(room, justRolled = false) {
  const { game } = room;
  if (!room.clients.size || game.phase !== "playing" || currentSeat(game).type !== "ai") {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  } else if (!room.aiTimer) {
    room.aiTimer = setTimeout(() => aiMove(room), justRolled ? ROLL_DELAY_MS : AI_TURN_DELAY_MS);
  }
}

function aiMove(room) {
  room.aiTimer = null;
  const { game } = room;
  if (game.phase !== "playing" || game.winner || currentSeat(game).type !== "ai") return;

  if (game.canRoll) {
    rollDice(game);
    broadcast(room);
    scheduleAi(room, true);
    return;
  }

  const seat = currentSeat(game);
  const moves = availableMoves(game, seat.playerId, game.dice);
  if (!moves.length) return;

  const move = moves
    .map((item) => ({ ...item, score: scoreAiMove(game, seat.playerId, item) }))
    .sort((a, b) => b.score - a.score)[0];
  moveToken(game, null, move.token);
  broadcast(room);
  scheduleAi(room);
}

function scoreAiMove(game, playerId, move) {
  let score = move.to;
  if (move.to === HOME_FINISH) score += 100;
  if (move.from === -1) score += 18;
  if (safeSquares.has(move.boardIndex)) return score + 8;

  for (const player of players) {
    if (player.id === playerId) continue;
    if (game.tokens[player.id].some((position) => pathIndexFor(player, position) === move.boardIndex)) score += 35;
  }

  return score;
}

function startGame(game) {
  game.phase = "playing";
  game.turn = 0;
  game.dice = null;
  game.rollId = 0;
  game.lastRoll = null;
  game.canRoll = true;
  game.winner = null;
  game.launchMisses = Object.fromEntries(players.map((player) => [player.id, 0]));
  game.tokens = Object.fromEntries(players.map((player) => [player.id, [-1, -1, -1, -1]]));
  addLog(game, game.settings?.launchAssist
    ? "Game started with launch assist. A 6th failed launch attempt enters one token."
    : "Game started with classic launch rules. Roll a six to launch a token.");
}

function broadcast(room) {
  const message = JSON.stringify({ type: "state", state: publicState(room.game) });
  for (const socket of room.clients.values()) {
    if (socket.readyState === WebSocket.OPEN) socket.send(message);
  }
}

function releaseSeat(room, seat) {
  const { game } = room;
  const wasHost = game.hostSessionId === seat.sessionId;
  room.disconnectTimers.delete(seat.sessionId);
  addLog(game, `${seat.label} left the room.`);
  seat.label = players.find((player) => player.id === seat.playerId).name;
  seat.type = "ai";
  seat.colourDie = false;
  seat.finish = null;
  seat.sessionId = null;
  seat.disconnected = false;
  refreshAiSeatColors(game);
  if (wasHost) {
    const next = game.seats.find((item) => item.clientId);
    game.hostSessionId = next?.sessionId || null;
    if (next) addLog(game, `${next.label} is now the host.`);
  }
  if (!room.clients.size && !room.disconnectTimers.size) rooms.delete(game.roomCode);
  broadcast(room);
  scheduleAi(room);
}

function removeClient(room, clientId, left) {
  room.clients.delete(clientId);
  const seat = room.game.seats.find((item) => item.clientId === clientId);
  if (!seat) return;
  seat.clientId = null;
  if (left) return releaseSeat(room, seat);
  seat.disconnected = true;
  room.disconnectTimers.set(seat.sessionId, setTimeout(() => releaseSeat(room, seat), RECONNECT_GRACE_MS).unref());
  addLog(room.game, `${seat.label} disconnected. Holding their seat briefly.`);
  broadcast(room);
  scheduleAi(room);
}

function discoverable({ game }) {
  return game.listed && game.phase === "lobby" &&
    game.seats.some(s => s.clientId && s.sessionId === game.hostSessionId) &&
    game.seats.some(s => s.type === "ai");
}

function joinRoom(code, socket, clientId, message, user) {
  const guest = String(message.sessionId || "");
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guest)) throw new Error("Invalid session");
  const sessionId = user ? "google:" + user.sub : guest;
  let room = rooms.get(code);
  if (message.host) {
    if (room) throw new Error("Room code in use. Please try hosting again.");
    room = { game: createGame(code), clients: new Map(), disconnectTimers: new Map() };
  }
  if (!room) throw new Error("Room not found. Check the code with your host.");
  const { game } = room;
  if (!game.seats.some(s => s.sessionId === sessionId)) {
    if (game.phase !== "lobby") throw new Error("That match has already started.");
    if (message.discovered && !discoverable(room)) throw new Error("Room no longer available. Try Find a room again.");
  }
  const index = preferredSeatIndex(game, message, sessionId);
  const seat = game.seats[index];
  if (!seat) throw new Error("That room is full.");
  if (seat.sessionId === sessionId) {
    clearTimeout(room.disconnectTimers.get(sessionId));
    room.disconnectTimers.delete(sessionId);
    room.clients.get(seat.clientId)?.close(4001, "Reconnected elsewhere");
    room.clients.delete(seat.clientId);
    addLog(game, `${seat.label} reconnected.`);
  } else {
    const color = normalizeHexColor(message.color) || seat.color;
    if (!colorIsAvailable(game, color, index)) throw new Error("That colour is too close to another player.");
    seat.type = "human";
    seat.sessionId = sessionId;
    seat.color = color;
    seat.label = String(message.name || "").trim().slice(0, 18) || "Player";
    refreshAiSeatColors(game);
    addLog(game, `${seat.label} joined the room.`);
  }
  game.hostSessionId ||= sessionId;
  const founderDie = user?.founder && message.finish === "founder";
  seat.finish = user?.supporter && ["gilt", "frost", "obsidian", "galaxy", "crystal", "royal", "cyber", "rainbow", "molten"].includes(message.finish) ? message.finish : null;
  if (founderDie) seat.finish = "founder";
  seat.colourDie = Boolean(seat.finish) || message.colourDie === true;
  seat.clientId = clientId;
  seat.disconnected = false;
  room.clients.set(clientId, socket);
  rooms.set(code, room);
  broadcast(room);
  scheduleAi(room);
  return room;
}

function handleMessage(room, clientId, message) {
  const { game } = room;
  if (message.type === "roll" || message.type === "move") {
    if (!isHumanTurn(game, clientId) || game.phase !== "playing") return;
    if (message.type === "roll") {
      if (!game.canRoll) return;
      rollDice(game, clientId);
    } else {
      if (game.canRoll || !Number.isInteger(message.token)) return;
      moveToken(game, clientId, message.token);
    }
  } else {
    if (!isHostClient(game, clientId)) return;
    if (message.type === "listing" && game.phase === "lobby") {
      game.listed = message.listed === true;
    } else if (message.type === "settings" && game.phase === "lobby") {
      game.settings.launchAssist = Boolean(message.launchAssist);
      addLog(game, game.settings.launchAssist ? "Launch assist rule enabled." : "Classic launch rule enabled.");
    } else if (message.type === "start" && game.phase !== "playing") {
      startGame(game);
    } else if (message.type === "reset" && game.phase !== "lobby") {
      // Keep the same seat objects so pending reconnects still refer to this room.
      room.game = { ...createGame(game.roomCode), seats: game.seats,
        hostSessionId: game.hostSessionId, settings: game.settings, log: ["Back in the lobby."] };
    } else return;
  }
  broadcast(room);
  scheduleAi(room, message.type === "roll");
}

const diceModules = new Map([
  ["/three.module.min.js", "three/build/three.module.min.js"],
  ["/three.core.min.js", "three/build/three.core.min.js"],
  ["/cannon-es.js", "cannon-es/dist/cannon-es.js"]
]);

function serveFile(request, response) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400);
    response.end("Invalid request");
    return;
  }
  if (urlPath === "/api/auth") return auth(request, response);
  if (urlPath === "/api/checkout" || urlPath === "/api/stripe/webhook") {
    return support(request, response, urlPath, account(request), origin);
  }
  if (urlPath === "/api/find-room") {
    const open = Array.from(rooms.values()).filter(discoverable);
    const match = open[Math.floor(Math.random() * open.length)];
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return response.end(JSON.stringify({ code: match?.game.roomCode ?? null }));
  }
  if (urlPath.startsWith("/api/room/")) {
    const room = rooms.get(urlPath.split("/").pop().toUpperCase());
    response.writeHead(room ? 200 : 404, {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"
    });
    response.end(JSON.stringify(room ? {
      seats: room.game.seats.map(({ type, color }) => ({ type, color }))
    } : {}));
    return;
  }

  const safePath = urlPath === "/" ? "/index.html" : urlPath;
  const modulePath = diceModules.get(urlPath);
  const filePath = modulePath ? path.join(__dirname, "node_modules", modulePath) : path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!modulePath && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    const headers = { "Content-Type": MIME_TYPES[path.extname(filePath)] || "application/octet-stream" };
    if (headers["Content-Type"] === "audio/mpeg") {
      headers["Accept-Ranges"] = "bytes";
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(data.length - 1, Number(range[2])) : data.length - 1;
        if (start > end) {
          response.writeHead(416, { "Content-Range": "bytes */" + data.length });
          return response.end();
        }
        headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
        data = data.subarray(start, end + 1);
      }
      headers["Content-Length"] = data.length;
    }
    response.writeHead(headers["Content-Range"] ? 206 : 200, headers);
    response.end(data);
  });
}

const server = http.createServer(serveFile);
const sockets = new WebSocketServer({ server, maxPayload: 4096 });

sockets.on("connection", (socket, request) => {
  const code = new URL(request.url, "http://localhost").searchParams.get("room")?.toUpperCase();
  const clientId = crypto.randomUUID();
  let room;
  socket.on("error", () => socket.terminate());
  socket.on("close", (closeCode) => {
    if (room) removeClient(room, clientId, closeCode === 4000);
  });
  socket.send(JSON.stringify({ type: "hello", clientId }));
  socket.on("message", (data) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    try {
      const message = JSON.parse(data.toString());
      if (!room) {
        if (message.type !== "join" || !code || !/^[A-Z0-9]{1,8}$/.test(code)) throw new Error("Invalid room code.");
        const user = request.headers.origin === origin ? account(request) : null;
        room = joinRoom(code, socket, clientId, message, user);
      } else {
        handleMessage(room, clientId, message);
      }
    } catch (error) {
      socket.send(JSON.stringify({ type: "error", message: error instanceof SyntaxError ? "Invalid message." : error.message }));
    }
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    void checkStorage();
    void checkStripePrice();
    console.log(`Ludo Online Multiplayer running at http://localhost:${PORT}`);
  });
}

module.exports = {
  HOME_ENTRY,
  HOME_FINISH,
  availableMoves,
  colorDistance,
  createGame,
  pathIndexFor,
  players,
  refreshAiSeatColors,
  rollDice,
  server
};
