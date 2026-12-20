const colors = {
  red: "#ea4335",
  blue: "#4285f4",
  yellow: "#fbbc04",
  green: "#34a853"
};
const defaultPalette = [
  { id: "red", label: "Red", color: colors.red, seat: 0 },
  { id: "blue", label: "Blue", color: colors.blue, seat: 1 },
  { id: "yellow", label: "Yellow", color: colors.yellow, seat: 2 },
  { id: "green", label: "Green", color: colors.green, seat: 3 }
];
const namedColours = [
  { name: "Black", color: "#000000" },
  { name: "Charcoal", color: "#263238" },
  { name: "Red", color: "#ea4335" },
  { name: "Rose", color: "#e91e63" },
  { name: "Coral", color: "#ff7043" },
  { name: "Orange", color: "#ff6d00" },
  { name: "Amber", color: "#fbbc04" },
  { name: "Gold", color: "#d9a300" },
  { name: "Lime", color: "#c0ca33" },
  { name: "Green", color: "#34a853" },
  { name: "Emerald", color: "#00c853" },
  { name: "Teal", color: "#00897b" },
  { name: "Cyan", color: "#00acc1" },
  { name: "Sky", color: "#42a5f5" },
  { name: "Blue", color: "#4285f4" },
  { name: "Indigo", color: "#5e35b1" },
  { name: "Violet", color: "#a142f4" },
  { name: "Purple", color: "#8e24aa" },
  { name: "Magenta", color: "#d81b60" },
  { name: "Brown", color: "#8d6e63" },
  { name: "Slate", color: "#607d8b" },
  { name: "Grey", color: "#777777" },
  { name: "White", color: "#ffffff" }
];
const HOME_ENTRY = 51;
const HOME_FINISH = 56;

const board = document.querySelector("#board");
let tokenLayer;
let refreshPawns;
const seatsEl = document.querySelector("#seats");
const logEl = document.querySelector("#log");
const turnLabel = document.querySelector("#turnLabel");
const diceValue = document.querySelector("#diceValue");
const rollButton = document.querySelector("#rollDice");
const startButton = document.querySelector("#startGame");
const launchAssistRule = document.querySelector("#launchAssistRule");
const listRoom = document.querySelector("#listRoom");
const findRoom = document.querySelector("#findRoom");
let discoveredCode = null;
const resetButton = document.querySelector("#resetGame");
const statusChip = document.querySelector("#connectionStatus");
const setupScreen = document.querySelector("#setupScreen");
const gameShell = document.querySelector("#gameShell");
const setupForm = document.querySelector("#setupForm");
const setupNameInput = document.querySelector("#setupName");
const setupRoomCodeInput = document.querySelector("#setupRoomCode");
const hostRoomButton = document.querySelector("#hostRoom");
const joinRoomButton = document.querySelector("#joinRoom");
const leaveRoomButton = document.querySelector("#leaveRoom");
const themeToggleButton = document.querySelector("#themeToggle");
const soundToggleButton = document.querySelector("#soundToggle");
const soundIcon = document.querySelector("#soundIcon");
const motionToggleButton = document.querySelector("#motionToggle");
const motionIcon = document.querySelector("#motionIcon");
const colourSwatches = document.querySelector("#colourSwatches");
const colourStatus = document.querySelector("#colourStatus");
const customColourPreview = document.querySelector("#customColourPreview");
const useCustomColourInput = document.querySelector("#useCustomColour");
const hslControls = document.querySelector("#hslControls");
const colourField = document.querySelector("#colourField");
const switchPicker = document.querySelector("#switchPicker");
const colourHex = document.querySelector("#colourHex");
const hueRange = document.querySelector("#hueRange");
const satRange = document.querySelector("#satRange");
const lightRange = document.querySelector("#lightRange");
const playerNameDisplay = document.querySelector("#playerNameDisplay");
const copyInviteButton = document.querySelector("#copyInvite");
const roomBadge = document.querySelector("#roomBadge");
const mobileCode = document.querySelector("#mobileCode");
const matchBar = document.querySelector("#matchBar");
const roomMenu = document.querySelector("#roomMenu");
const setupMenu = document.querySelector("#setupMenu");
const setupOptions = document.querySelector("#setupOptions");
const setupColourDot = document.querySelector("#setupColourDot");
setupOptions.onclick = () => setupMenu.showModal();
const compactMatch = matchMedia("(max-width: 1080px)");
const activityPanel = gameShell.querySelector(".log-panel");
const roomPanels = [gameShell.querySelector(".top-bar"), gameShell.querySelector(".lobby-panel")];

// Move the actual controls, preserving their event listeners and the desktop order.
const destinations = [
  [gameShell, seatsEl, startButton],
  [roomMenu, ...roomPanels, activityPanel],
  [setupMenu, ...setupForm.querySelectorAll(".colour-picker, #workshop, .music-open")]
].flatMap(([target, ...nodes]) => nodes.map(node => {
  const slot = document.createComment(node.id || node.className);
  node.before(slot);
  return { node, slot, target };
}));
function layoutMatch() {
  roomMenu.close();
  setupMenu.close();
  setupOptions.hidden = !compactMatch.matches;
  matchBar.hidden = !compactMatch.matches;
  for (const { node, slot, target } of destinations) {
    if (target === roomMenu) node.hidden = false;
    if (compactMatch.matches) target.append(node);
    else slot.after(node);
  }
}
function showRoomMenu(activity) {
  for (const panel of roomPanels) panel.hidden = activity;
  activityPanel.hidden = !activity;
  document.querySelector("#roomMenuTitle").textContent = activity ? "Activity" : "Room";
  roomMenu.showModal();
  roomMenu.scrollTop = 0;
}
document.querySelector("#openRoomMenu").onclick = () => showRoomMenu(false);
document.querySelector("#openActivity").onclick = () => showRoomMenu(true);
compactMatch.addEventListener("change", layoutMatch);
layoutMatch();
const turnHint = document.querySelector("#turnHint");
const toast = document.querySelector("#toast");
const celebration = document.querySelector("#celebration");
const diceRollCanvas = document.querySelector("#diceRollCanvas");
let renderer;
const diceReady = import("./die.js").then(module => { renderer = module; }).catch(() => {});
let colourDie = localStorage.getItem("colourDie") === "true";
let finish = null;

const outerTrack = [
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0]
];

const homeLanes = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  blue: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  green: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]]
};

const yards = {
  red: [[1, 1], [1, 4], [4, 1], [4, 4]],
  blue: [[1, 10], [1, 13], [4, 10], [4, 13]],
  yellow: [[10, 10], [10, 13], [13, 10], [13, 13]],
  green: [[10, 1], [10, 4], [13, 1], [13, 4]]
};

const homes = {
  red: { rows: [0, 1, 2, 3, 4, 5], cols: [0, 1, 2, 3, 4, 5] },
  blue: { rows: [0, 1, 2, 3, 4, 5], cols: [9, 10, 11, 12, 13, 14] },
  yellow: { rows: [9, 10, 11, 12, 13, 14], cols: [9, 10, 11, 12, 13, 14] },
  green: { rows: [9, 10, 11, 12, 13, 14], cols: [0, 1, 2, 3, 4, 5] }
};

let socket;
let clientId;
let state;
let currentRoom = "";
let playerName = "Player";
let celebratedWinner = null;
let reconnectTimer;
let connectionToken = 0;
let shouldReconnect = false;
let lastTurnSignature = "";
let pendingRoll = null;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let diceClearTimer;
let previousState = null;
let selectedColourId = "red";
let roomPreviewState = null;
let roomPreviewTimer;
let soundEnabled = localStorage.getItem("ludoSound") !== "off";
let audioContext;
const sessionId = getSessionId();
const safeSquareIndexes = [1, 9, 14, 22, 27, 35, 40, 48];
const startSquareIndexes = [1, 14, 27, 40];
const safeSquareColors = {
  1: "red",
  9: "red",
  14: "blue",
  22: "blue",
  27: "yellow",
  35: "yellow",
  40: "green",
  48: "green"
};
const startSquareDirections = {
  1: "right",
  14: "down",
  27: "left",
  40: "up"
};
const homeArrowCells = {
  "7-0": { color: "red", direction: "right" },
  "0-7": { color: "blue", direction: "down" },
  "7-14": { color: "yellow", direction: "left" },
  "14-7": { color: "green", direction: "up" }
};

function key(row, col) {
  return `${row}-${col}`;
}

function createBoard() {
  board.innerHTML = "";
  const trackKeys = new Set(outerTrack.map(([row, col]) => key(row, col)));
  const safeKeys = new Map(safeSquareIndexes.map((index) => [key(...outerTrack[index]), safeSquareColors[index]]));
  const startKeys = new Map(startSquareIndexes.map((index) => [key(...outerTrack[index]), { color: safeSquareColors[index], direction: startSquareDirections[index] }]));
  const homeArrows = new Map(Object.entries(homeArrowCells));
  const laneKeys = new Map();
  for (const [player, cells] of Object.entries(homeLanes)) {
    cells.forEach(([row, col], index) => laneKeys.set(key(row, col), { player, index }));
  }

  for (let row = 0; row < 15; row += 1) {
    for (let col = 0; col < 15; col += 1) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.key = key(row, col);
      cell.style.gridRow = row + 1;
      cell.style.gridColumn = col + 1;

      const home = Object.entries(homes).find(([, area]) => area.rows.includes(row) && area.cols.includes(col));
      const lane = laneKeys.get(key(row, col));
      const homeArrow = homeArrows.get(key(row, col));

      if (row >= 6 && row <= 8 && col >= 6 && col <= 8) {
        cell.classList.add("center");
      } else if (lane) {
        cell.classList.add("path", "home", `home-${lane.player}`);
      } else if (trackKeys.has(key(row, col))) {
        cell.classList.add("path");
        if (safeKeys.has(key(row, col))) cell.classList.add("safe", `safe-${safeKeys.get(key(row, col))}`);
        if (startKeys.has(key(row, col))) {
          const start = startKeys.get(key(row, col));
          cell.classList.add("safe-start", `start-${start.color}`, `arrow-${start.direction}`);
        }
        if (homeArrow) cell.classList.add("home-arrow", `home-arrow-${homeArrow.color}`, `arrow-${homeArrow.direction}`);
      } else if (home) {
        cell.classList.add("yard", `yard-${home[0]}`);
      }

      board.appendChild(cell);
    }
  }
  const finishDiamond = document.createElement("div");
  finishDiamond.className = "finish-diamond";
  finishDiamond.style.gridRow = "7 / 10";
  finishDiamond.style.gridColumn = "7 / 10";
  ["red", "blue", "yellow", "green"].forEach((playerId) => {
    const slice = document.createElement("span");
    slice.className = `finish-slice finish-${playerId}`;
    finishDiamond.appendChild(slice);
  });
  board.appendChild(finishDiamond);
  tokenLayer = document.createElement("div");
  tokenLayer.id = "tokenLayer";
  tokenLayer.className = "token-layer";
  board.appendChild(tokenLayer);
}

function connect(room, host = false) {
  disconnect(false);
  currentRoom = cleanRoomCode(room);
  playerName = cleanPlayerName(setupNameInput.value);
  setupRoomCodeInput.value = currentRoom;
  statusChip.textContent = state ? "Reconnecting" : "Connecting";
  shouldReconnect = true;
  if (!state) {
    showToast("Connecting...");
    hostRoomButton.disabled = true;
    joinRoomButton.disabled = true;
  }

  const token = connectionToken;
  socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}?room=${encodeURIComponent(currentRoom)}`);
  socket.addEventListener("open", () => {
    if (token !== connectionToken) return;
    send({ type: "join", host, name: playerName, sessionId, discovered: !state && currentRoom === discoveredCode,
      seat: selectedSeatIndex(), color: selectedColour(), colourDie, finish });
  });

  let joined = false;
  socket.addEventListener("message", (event) => {
    if (token !== connectionToken) return;
    const message = JSON.parse(event.data);
    if (message.type === "error") {
      if (!joined) disconnect();
      showToast(message.message);
      return;
    }
    if (message.clientId) clientId = message.clientId;
    if (!message.state) return;
    if (!joined) {
      joined = true;
      statusChip.textContent = "Online";
      toast.classList.remove("show");
      setupScreen.classList.add("hidden");
      gameShell.classList.remove("hidden");
      playerNameDisplay.textContent = message.state.seats.find((seat) => seat.clientId === clientId).label;
      applyState(message.state);
      return;
    }
    receiveState(message.state);
  });

  socket.addEventListener("close", (event) => {
    if (token !== connectionToken || !shouldReconnect) return;
    if (event.code === 4001 || !state) {
      disconnect();
      showToast(event.code === 4001 ? "Room opened in another tab" : "Connection failed. Please try again.");
      return;
    }
    stopDie();
    statusChip.textContent = "Reconnecting";
    rollButton.disabled = true;
    startButton.disabled = true;
    resetButton.disabled = true;
    reconnectTimer = setTimeout(() => connect(currentRoom), 1400);
  });
}

function disconnect(returnToSetup = true) {
  shouldReconnect = false;
  clearTimeout(reconnectTimer);
  connectionToken += 1;
  stopDie();

  if (socket) {
    if (returnToSetup) socket.close(4000, "Leave room");
    else socket.close();
    socket = null;
  }

  if (returnToSetup) {
    setupScreen.classList.remove("hidden");
    gameShell.classList.add("hidden");
    roomMenu.close();
    statusChip.textContent = "Offline";
    state = null;
    previousState = null;
    clientId = null;
    celebratedWinner = null;
    lastTurnSignature = "";
    document.body.classList.remove("is-my-turn");
    toast.classList.remove("show");
    celebration.replaceChildren();
    tokenLayer.replaceChildren();
    hostRoomButton.disabled = false;
    renderColourPicker();
    loadRoomPreview();
  }
}

function applyState(next) {
  previousState = state;
  state = next;
  render();
}

function rollColour({ lastRoll, seats }) {
  const roller = seats.find(seat => seat.playerId === lastRoll.playerId);
  if (roller?.type === "ai") return colourDie ? roller.color : "#ffffff";
  return lastRoll.color;
}

function receiveState(next) {
  const roll = next.lastRoll;
  if (!roll || next.phase !== "playing" || document.hidden) stopDie();
  if (pendingRoll && roll.id === pendingRoll.rollId) {
    pendingRoll = next;
    return;
  }
  if (!roll || next.rollId === state.rollId || reducedMotion.matches || document.hidden) {
    applyState(next);
    return;
  }

  // Keep moves, turn changes and the activity log together until the die settles.
  stopDie();
  pendingRoll = next;
  diceValue.dataset.value = 0;
  diceValue.textContent = "Rolling";
  turnHint.textContent = `${seatLabel(roll.playerId)} is rolling...`;
  const roller = next.seats.find(seat => seat.playerId === roll.playerId);
  animateRenderedDie(roll.value, rollColour(next), roller?.type === "ai" ? finish : roll.finish, () => {
    const result = pendingRoll;
    pendingRoll = null;
    applyState(result);
  });
}

function send(payload) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function render() {
  if (!state) return;
  roomBadge.textContent = state.roomCode;
  mobileCode.textContent = state.roomCode;
  applyPlayerColourVariables();
  renderSeats();
  renderTokens();
  renderControls();
  renderRuleSettings();
  renderLog();
  renderCelebration();
  processActivityEffects();
}

function applyPlayerColourVariables() {
  const root = document.documentElement;
  state.players.forEach((player) => {
    const base = colorFor(player.id);
    const board = boardColorFor(base);
    root.style.setProperty(`--player-${player.id}`, base);
    root.style.setProperty(`--player-${player.id}-board`, board);
    root.style.setProperty(`--player-${player.id}-ink`, contrastTextFor(base));
    root.style.setProperty(`--player-${player.id}-ring`, ringColorFor(base));
    root.style.setProperty(`--player-${player.id}-board-ink`, contrastTextFor(board));
  });
}

function colorFor(playerId) {
  const seat = state?.seats?.find((item) => item.playerId === playerId);
  return seat?.color || colors[playerId] || "#0b57d0";
}

function colourNameFor(color) {
  return namedColours
    .map((item) => ({ ...item, distance: colourDistance(color.toLowerCase(), item.color.toLowerCase()) }))
    .sort((left, right) => left.distance - right.distance)[0]?.name || "Custom";
}

function playerColorVar(playerId) {
  return `var(--player-${playerId}, ${colors[playerId] || "#0b57d0"})`;
}

function playerBoardColorVar(playerId) {
  return `var(--player-${playerId}-board, var(--player-${playerId}, ${colors[playerId] || "#0b57d0"}))`;
}

function playerInkVar(playerId) {
  return `var(--player-${playerId}-ink, #ffffff)`;
}

function playerRingVar(playerId) {
  return `var(--player-${playerId}-ring, rgba(255, 255, 255, 0.88))`;
}

function playerBoardInkVar(playerId) {
  return `var(--player-${playerId}-board-ink, #ffffff)`;
}

function amHost() {
  return state.seats.some((seat) => seat.clientId === clientId && seat.isHost);
}

function renderRuleSettings() {
  const canEdit = state.phase === "lobby" && amHost();
  listRoom.checked = Boolean(state.listed);
  listRoom.disabled = !canEdit;
  listRoom.closest("label").hidden = state.phase !== "lobby";
  launchAssistRule.checked = Boolean(state.settings?.launchAssist);
  launchAssistRule.disabled = !canEdit;
  launchAssistRule.closest(".rule-toggle").classList.toggle("locked", !canEdit);
}

function selectedSeatIndex() {
  if (useCustomColourInput.checked) return null;
  return defaultPalette.find((item) => item.id === selectedColourId)?.seat ?? 0;
}

function selectedColour() {
  if (useCustomColourInput.checked) return hslToHex(Number(hueRange.value), Number(satRange.value), Number(lightRange.value));
  return defaultPalette.find((item) => item.id === selectedColourId)?.color || colors.red;
}

function usedHumanColours() {
  return (roomPreviewState?.seats || [])
    .filter((seat) => seat.type === "human")
    .map((seat) => seat.color)
    .filter(Boolean);
}

function colourDistance(left, right) {
  const a = hexToRgb(left);
  const b = hexToRgb(right);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function hexToRgb(color) {
  const hex = color.replace("#", "");
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

function mixHex(left, right, amount) {
  const a = hexToRgb(left);
  const b = hexToRgb(right);
  return rgbToHex({
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount
  });
}

function relativeLuminance(color) {
  const { r, g, b } = hexToRgb(color);
  const channels = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastTextFor(color) {
  return relativeLuminance(color) < 0.179 ? "#ffffff" : "#000000";
}

function ringColorFor(color) {
  const luminance = relativeLuminance(color);
  if (luminance < 0.14) return "#f8fafc";
  if (luminance > 0.82) return "#243041";
  return "rgba(255, 255, 255, 0.88)";
}

function boardColorFor(color) {
  const luminance = relativeLuminance(color);
  if (luminance < 0.08) return mixHex(color, "#ffffff", 0.24);
  if (luminance < 0.16) return mixHex(color, "#ffffff", 0.16);
  if (luminance > 0.9) return mixHex(color, "#000000", 0.14);
  if (luminance > 0.82) return mixHex(color, "#000000", 0.08);
  return color;
}

function colourTooClose(color) {
  return usedHumanColours().some((used) => colourDistance(color, used) < 95);
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((value) => Math.round(255 * value).toString(16).padStart(2, "0")).join("")}`;
}

function renderColourPicker() {
  const available = defaultPalette.filter((item) => !colourTooClose(item.color));
  const full = roomPreviewState?.seats.every((seat) => seat.type === "human");
  if (available.length && !available.some((item) => item.id === selectedColourId)) {
    selectedColourId = available[0].id;
  }

  colourSwatches.innerHTML = defaultPalette.map((item) => {
    const disabled = !available.includes(item);
    const selected = !useCustomColourInput.checked && selectedColourId === item.id;
    return `
      <button class="colour-swatch ${selected ? "selected" : ""}" type="button" aria-pressed="${selected}" data-colour="${item.id}" ${disabled ? "disabled" : ""}>
        <span style="background:${item.color}"></span>
        ${item.label}
      </button>
    `;
  }).join("");

  colourSwatches.querySelectorAll(".colour-swatch").forEach((button) => {
    button.addEventListener("click", () => {
      selectedColourId = button.dataset.colour;
      useCustomColourInput.checked = false;
      hslControls.classList.add("hidden");
      renderColourPicker();
    });
  });

  const custom = selectedColour();
  const customConflict = useCustomColourInput.checked && colourTooClose(custom);
  colourHex.value = custom.toUpperCase();
  setupColourDot.style.background = custom;
  customColourPreview.style.background = custom;
  customColourPreview.style.setProperty("--preview-ring", ringColorFor(custom));
  const conflict = customConflict || (!useCustomColourInput.checked && !available.length);
  setupOptions.title = conflict ? "Choose another colour" : colourNameFor(custom);
  setupOptions.lastChild.textContent = conflict ? " Choose another colour" : " Colour, dice & music";
  colourStatus.textContent = full ? "Room full" : conflict ? "Choose another colour" :
    `${useCustomColourInput.checked ? colourNameFor(custom) : defaultPalette.find((item) => item.id === selectedColourId).label} selected`;
  joinRoomButton.disabled = Boolean(socket || full || conflict);
}

async function loadRoomPreview() {
  const code = cleanRoomCode(setupRoomCodeInput.value);
  let preview = null;
  if (code) {
    try {
      const response = await fetch(`/api/room/${encodeURIComponent(code)}`);
      if (response.ok) preview = await response.json();
    } catch {
      // Joining will check availability again if the preview could not load.
    }
  }
  if (socket || code !== cleanRoomCode(setupRoomCodeInput.value)) return;
  roomPreviewState = preview;
  renderColourPicker();
}

function renderSeats() {
  seatsEl.innerHTML = state.seats.map((seat, index) => {
    const player = state.players[index];
    const mine = seat.clientId === clientId;
    const seatStatus = seat.type === "ai" ? "AI" : seat.isHost ? "Host" : "Player";
    const tokensHome = state.tokens[player.id].filter((position) => position === HOME_FINISH).length;
    return `
      <article class="seat ${index === state.turn && state.phase === "playing" ? "active" : ""}">
        <div class="seat-dot" style="background:${playerColorVar(player.id)}; --seat-ring:${playerRingVar(player.id)}"></div>
        <div>
          <strong title="${escapeHtml(seat.label)}">${escapeHtml(seat.label)}</strong>
          <small class="compact-role">${seat.disconnected ? "Rejoining" : mine ? "You" : seatStatus} &middot; ${tokensHome}/4 home</small>
          <small>${tokensHome}/4 home</small>
        </div>
        <span class="seat-role">${seat.disconnected ? "Rejoining" : mine ? "You / " + seatStatus : seatStatus}</span>
      </article>
    `;
  }).join("");
}

function renderTokens() {
  const previousRects = new Map();
  tokenLayer.querySelectorAll(".token").forEach((token) => {
    previousRects.set(token.dataset.tokenId, token.getBoundingClientRect());
  });
  tokenLayer.innerHTML = "";
  clearLandingPreview();
  const stacks = new Map();
  const moves = availableMoves();
  const movable = new Map(moves.map((move) => [`${move.playerId}-${move.token}`, move]));

  for (const player of state.players) {
    state.tokens[player.id].forEach((position, token) => {
      const cellKey = cellForToken(player.id, position, token);
      if (!stacks.has(cellKey)) stacks.set(cellKey, []);
      stacks.get(cellKey).push({ player, token, movable: movable.has(`${player.id}-${token}`) });
    });
  }

  for (const [cellKey, tokens] of stacks) {
    const cell = board.querySelector(`[data-key="${cellKey}"]`);
    if (!cell) continue;
    const stack = document.createElement("div");
    stack.className = "token-stack";
    placeOverlayItem(stack, cell);
    stack.style.setProperty("--stack-count", tokens.length);
    tokens.forEach((item, index) => {
      const token = document.createElement("button");
      token.dataset.tokenId = `${item.player.id}-${item.token}`;
      token.style.setProperty("--stack-index", index);
      token.className = `token ${item.movable ? "movable" : ""}`;
      token.dataset.colour = colorFor(item.player.id);
      token.style.setProperty("--token-colour", playerColorVar(item.player.id));
      token.style.setProperty("--token-ink", playerInkVar(item.player.id));
      token.style.setProperty("--token-ring", playerRingVar(item.player.id));
      token.type = "button";
      token.disabled = !item.movable;
      token.setAttribute("aria-label", seatLabel(item.player.id) + " token " + (item.token + 1));
      if (!item.movable) {
        stack.appendChild(token);
        return;
      }
      token.addEventListener("pointerenter", () => showLandingPreview(movable.get(token.dataset.tokenId)));
      token.addEventListener("pointerleave", clearLandingPreview);
      token.addEventListener("focus", () => showLandingPreview(movable.get(token.dataset.tokenId)));
      token.addEventListener("blur", clearLandingPreview);
      token.addEventListener("click", () => send({ type: "move", token: item.token }));
      stack.appendChild(token);
    });
    tokenLayer.appendChild(stack);
  }

  if (!reducedMotion.matches && state.phase !== "lobby") animateMovedTokens(previousRects);
  refreshPawns?.();
}

function renderControls() {
  const seat = state.seats[state.turn];
  const player = state.players[state.turn];
  const isMyTurn = seat?.type === "human" && seat.clientId === clientId;
  const moves = availableMoves();
  const turnSignature = `${state.phase}-${state.turn}-${state.canRoll}-${state.dice}-${clientId}`;
  if (!compactMatch.matches && state.phase === "playing" && isMyTurn && turnSignature !== lastTurnSignature) {
    showToast(state.canRoll ? "Your turn to roll" : "Choose a highlighted token");
  }
  lastTurnSignature = turnSignature;
  if (state.winner) {
    turnLabel.textContent = `${seatLabel(state.winner)} wins`;
  } else if (state.phase === "lobby") {
    turnLabel.textContent = "Lobby";
  } else {
    turnLabel.innerHTML = `${escapeHtml(seat.label)} <span class="turn-colour-name" style="--colour-name-bg:${playerBoardColorVar(player.id)}; --colour-name-ink:${playerBoardInkVar(player.id)}">${escapeHtml(colourNameFor(colorFor(player.id)))}</span>`;
  }
  turnHint.textContent = state.winner
    ? "Match complete. Reset the room to play again."
    : state.phase === "lobby"
      ? amHost() ? "Invite friends or start with AI players." : "Waiting for the host to start."
      : isMyTurn && state.canRoll
        ? "Your turn. Roll the dice."
        : isMyTurn && moves.length
          ? `Choose one of ${moves.length} highlighted token${moves.length === 1 ? "" : "s"}.`
          : seat?.type === "ai"
            ? "AI is thinking..."
            : "Waiting for the current player.";
  const result = state.dice || (diceRollCanvas.classList.contains("show") ? state.lastRoll?.value : null);
  diceValue.dataset.value = result || 0;
  diceValue.textContent = result || "Roll";
  gameShell.dataset.phase = state.phase;
  startButton.hidden = !amHost() || state.phase === "playing";
  startButton.textContent = state.winner ? "Play again" : "Start";
  resetButton.hidden = !amHost() || state.phase === "lobby";
  launchAssistRule.closest("label").hidden = state.phase !== "lobby";
  resetButton.disabled = false;
  rollButton.disabled = !(state.phase === "playing" && isMyTurn);
  rollButton.classList.toggle("waiting-move", Boolean(isMyTurn && !state.canRoll));
  startButton.disabled = state.phase === "playing";
  board.classList.toggle("my-turn", Boolean(isMyTurn && state.phase === "playing"));
  document.body.classList.toggle("is-my-turn", Boolean(isMyTurn && state.phase === "playing"));
  const turnColor = state.phase === "playing" && player ? boardColorFor(player.color) : "#0b57d0";
  document.body.style.setProperty("--turn-color", turnColor);
  document.body.style.setProperty("--turn-ink", contrastTextFor(turnColor));
  document.body.style.setProperty("--turn-ring", ringColorFor(turnColor));
  document.body.style.setProperty("--turn-color-soft", `${turnColor}22`);
}

function renderLog() {
  logEl.innerHTML = state.log.map((item, index) => {
    const detail = activityDetail(item);
    return `
      <li class="log-item log-${detail.type} ${index === 0 ? "latest" : ""}" style="--log-accent:${detail.color}">
        <span class="log-mark" aria-hidden="true">${activityBadge(detail)}</span>
        <span>${escapeHtml(item)}</span>
      </li>
    `;
  }).join("");
}

function activityDetail(message) {
  const roll = /rolled a ([1-6])\./.exec(message);
  if (roll) return { type: "roll", icon: "casino", value: Number(roll[1]), color: "#8ab4f8", sound: "roll" };
  if (/captured/.test(message)) return { type: "capture", icon: "flare", color: "#ff6d00", sound: "capture" };
  if (/wins the game/.test(message)) return { type: "win", icon: "trophy", color: "#fbbc04", sound: "win" };
  if (/moved token|launch assist/.test(message)) return { type: "move", icon: "near_me", color: "#34a853", sound: "move" };
  if (/no legal move/.test(message)) return { type: "blocked", icon: "block", color: "#a8b3c2", sound: "soft" };
  if (/joined|human seat|AI controlled|Room created|replaced/.test(message)) return { type: "room", icon: "groups", color: "#a142f4", sound: "soft" };
  return { type: "note", icon: "info", color: "#8ab4f8", sound: "soft" };
}

function activityBadge(detail) {
  if (detail.type === "roll") return `<span class="log-die" data-value="${detail.value}">${detail.value}</span>`;
  return `<span class="material-symbols-rounded" aria-hidden="true">${detail.icon}</span>`;
}

function availableMoves() {
  if (!state || state.phase !== "playing" || state.canRoll || state.dice === null) return [];
  const seat = state.seats[state.turn];
  if (seat.type !== "human" || seat.clientId !== clientId) return [];
  const playerId = seat.playerId;

  return state.tokens[playerId].map((position, token) => {
    if (position === -1 && state.dice === 6) return { playerId, token, from: -1, to: 0 };
    if (position >= 0 && position + state.dice <= HOME_FINISH) return { playerId, token, from: position, to: position + state.dice };
    return null;
  }).filter(Boolean);
}

function cellForToken(playerId, position, token) {
  if (position === -1) return key(...yards[playerId][token]);
  if (position < HOME_ENTRY) {
    const player = state.players.find((item) => item.id === playerId);
    return key(...outerTrack[(player.start + position) % 52]);
  }
  if (position <= HOME_FINISH) return key(...homeLanes[playerId][position - HOME_ENTRY]);
  return "7-7";
}

function seatLabel(playerId) {
  const index = state.players.findIndex((player) => player.id === playerId);
  return state.seats[index]?.label || playerId;
}

function stopDie() {
  pendingRoll = null;
  cancelAnimationFrame(animateRenderedDie.frame);
  clearTimeout(diceClearTimer);
  diceRollCanvas.classList.remove("show", "landed");
}

function animateRenderedDie(value, color, style, onReveal) {
  const context = diceRollCanvas.getContext("2d");
  if (!context) return onReveal();
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  diceRollCanvas.width = Math.round(width * scale);
  diceRollCanvas.height = Math.round(height * scale);
  diceRollCanvas.style.width = `${width}px`;
  diceRollCanvas.style.height = `${height}px`;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  diceRollCanvas.classList.remove("landed");
  diceRollCanvas.classList.add("show");

  const rollRect = rollButton.getBoundingClientRect();
  const size = clamp(Math.min(width, height) * 0.043, 36, 90);
  const margin = size * 1.8;
  const start = {
    x: clamp(rollRect.left + rollRect.width / 2, margin, width - margin),
    y: clamp(rollRect.top + rollRect.height / 2, margin, height - margin)
  };
  const end = randomViewportPoint(width, height, margin, start, Math.max(width, height) * 0.42);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const duration = 1380 + Math.random() * 320;
  const spin = clamp(Math.hypot(dx, dy) / size, 4 * Math.PI, 9 * Math.PI);
  const startedAt = performance.now();
  const bounceMarks = new Set();
  const samples = renderer?.tumble(value, dx, dy, spin);
  let lastSample = -1;


  cancelAnimationFrame(animateRenderedDie.frame);
  function frame(now) {
    const progress = Math.min(1, (now - startedAt) / duration);
    const remaining = (1 - progress) ** 1.45;
    const position = {
      x: end.x - dx * remaining,
      y: end.y - dy * remaining
    };
    const rotation = settledRotationFor(value);
    const angles = {
      x: rotation.x - Math.sign(dy) * spin * remaining,
      y: rotation.y - Math.sign(dx) * spin * remaining * 0.78,
      z: rotation.z
    };

    const sampleIndex = samples && Math.floor(progress * (samples.length - 1));
    const sample = samples?.[sampleIndex];
    if (sample) {
      while (lastSample < sampleIndex) {
        const hit = samples[++lastSample].impact;
        if (hit > 3) playSound(hit > 9 ? "bounce" : "land");
      }
    } else [0.22, 0.43, 0.62, 0.79].forEach((mark) => {
      if (progress >= mark && !bounceMarks.has(mark)) {
        bounceMarks.add(mark);
        playSound(mark > 0.7 ? "land" : "bounce");
      }
    });
    context.clearRect(0, 0, width, height);
    const lift = sample?.height ?? Math.abs(Math.sin(progress * Math.PI * 5)) * remaining;
    paintDie(context, position.x, position.y, size * (1 + lift * 0.09), sample?.rotation || angles, color, lift, angles, style);

    if (progress < 1) {
      animateRenderedDie.frame = requestAnimationFrame(frame);
    } else {
      onReveal();
      diceRollCanvas.classList.add("landed");
      diceClearTimer = setTimeout(() => {
        diceRollCanvas.classList.remove("show", "landed");
        context.clearRect(0, 0, width, height);
        if (!state?.dice) {
          diceValue.dataset.value = 0;
          diceValue.textContent = "Roll";
        }
      }, 2300);
    }
  }

  animateRenderedDie.frame = requestAnimationFrame(frame);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function distanceBetween(left, right) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function randomViewportPoint(width, height, margin, awayFrom, minDistance) {
  let point = { x: width / 2, y: height / 2 };
  for (let attempt = 0; attempt < 16; attempt += 1) {
    point = {
      x: randomBetween(margin, Math.max(margin, width - margin)),
      y: randomBetween(margin, Math.max(margin, height - margin))
    };
    if (!awayFrom || distanceBetween(point, awayFrom) >= minDistance) return point;
  }
  return point;
}

function settledRotationFor(value) {
  return {
    1: { x: 0, y: 0, z: -0.12 },
    2: { x: 0, y: -Math.PI / 2, z: 0.1 },
    3: { x: Math.PI / 2, y: 0, z: -0.08 },
    4: { x: -Math.PI / 2, y: 0, z: 0.08 },
    5: { x: 0, y: Math.PI / 2, z: -0.1 },
    6: { x: 0, y: Math.PI, z: 0.12 }
  }[value] || { x: 0, y: 0, z: 0 };
}

const dieFaces = [
  { value: 1, normal: [0, 0, 1], center: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { value: 6, normal: [0, 0, -1], center: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { value: 2, normal: [1, 0, 0], center: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { value: 5, normal: [-1, 0, 0], center: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { value: 3, normal: [0, 1, 0], center: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { value: 4, normal: [0, -1, 0], center: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] }
];

function paintDie(context, x, y, size, rotation, color, height, fallback = rotation, style) {
  const ink = contrastTextFor(color);
  if (renderer) {
    try {
      renderer.draw(context, x, y, size, rotation, color, ink, height, style);
      return;
    } catch {
      renderer = null;
    }
  }
  drawDie(context, x, y, size * 0.8, fallback, color, ink);
}

function drawDie(context, x, y, size, angles, color, ink) {
  const light = normalize3d([-0.35, -0.55, 1]);
  const faces = dieFaces.map((face) => {
    const points = [
      add3d(add3d(face.center, scale3d(face.u, -1)), scale3d(face.v, -1)),
      add3d(add3d(face.center, scale3d(face.u, 1)), scale3d(face.v, -1)),
      add3d(add3d(face.center, scale3d(face.u, 1)), scale3d(face.v, 1)),
      add3d(add3d(face.center, scale3d(face.u, -1)), scale3d(face.v, 1))
    ].map((point) => rotate3d(point, angles));
    const normal = rotate3d(face.normal, angles);
    return {
      ...face,
      points,
      normal,
      angles,
      shade: Math.max(0.48, Math.min(1, 0.64 + dot3d(normal, light) * 0.36)),
      depth: points.reduce((sum, point) => sum + point[2], 0) / points.length
    };
  }).sort((left, right) => left.depth - right.depth);

  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.28)";
  context.shadowBlur = 28;
  context.shadowOffsetY = 18;
  drawBlobShadow(context, x, y, size);
  context.shadowColor = "transparent";

  faces.forEach((face) => {
    if (face.normal[2] < -0.15) return;
    const polygon = face.points.map((point) => project3d(point, x, y, size));
    roundedPolygonPath(context, polygon, size * 0.15);
    context.fillStyle = mixHex(color, "#000000", 1 - face.shade);
    context.strokeStyle = `rgba(33, 48, 70, ${0.22 + (1 - face.shade) * 0.22})`;
    context.lineWidth = 3;
    context.lineJoin = "round";
    context.fill();
    context.stroke();
    drawProjectedPips(context, face, x, y, size, ink);
  });
  context.restore();
}

function roundedPolygonPath(context, points, radius) {
  context.beginPath();
  points.forEach((point, index) => {
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    const toPrevious = Math.hypot(point.x - previous.x, point.y - previous.y);
    const toNext = Math.hypot(point.x - next.x, point.y - next.y);
    const corner = Math.min(radius, toPrevious * 0.35, toNext * 0.35);
    const start = {
      x: point.x + (previous.x - point.x) / toPrevious * corner,
      y: point.y + (previous.y - point.y) / toPrevious * corner
    };
    const end = {
      x: point.x + (next.x - point.x) / toNext * corner,
      y: point.y + (next.y - point.y) / toNext * corner
    };
    if (index === 0) context.moveTo(start.x, start.y);
    else context.lineTo(start.x, start.y);
    context.quadraticCurveTo(point.x, point.y, end.x, end.y);
  });
  context.closePath();
}

function drawBlobShadow(context, x, y, size) {
  context.beginPath();
  context.ellipse(x, y + size * 1.15, size * 0.9, size * 0.24, 0, 0, Math.PI * 2);
  context.fillStyle = "rgba(0, 0, 0, 0.18)";
  context.fill();
}

function drawProjectedPips(context, face, x, y, size, ink) {
  const positions = pipPositions(face.value);
  positions.forEach(([px, py]) => {
    const local = add3d(face.center, add3d(scale3d(face.u, px * 0.48), scale3d(face.v, py * 0.48)));
    const rotated = project3d(rotate3d(local, face.angles), x, y, size);
    const radius = Math.max(3.5, size * 0.095 * Math.max(0.45, rotated.perspective));
    context.beginPath();
    context.arc(rotated.x, rotated.y, radius, 0, Math.PI * 2);
    context.fillStyle = ink;
    context.fill();
  });
}

function pipPositions(value) {
  const far = 0.72;
  const mid = 0;
  return {
    1: [[mid, mid]],
    2: [[-far, -far], [far, far]],
    3: [[-far, -far], [mid, mid], [far, far]],
    4: [[-far, -far], [far, -far], [-far, far], [far, far]],
    5: [[-far, -far], [far, -far], [mid, mid], [-far, far], [far, far]],
    6: [[-far, -far], [far, -far], [-far, mid], [far, mid], [-far, far], [far, far]]
  }[value] || [];
}

function project3d(point, x, y, size) {
  const distance = 4.2;
  const perspective = distance / (distance - point[2]);
  return {
    x: x + point[0] * size * perspective,
    y: y + point[1] * size * perspective,
    perspective
  };
}

function rotate3d(point, angles) {
  let [x, y, z] = point;
  const cosX = Math.cos(angles.x);
  const sinX = Math.sin(angles.x);
  [y, z] = [y * cosX - z * sinX, y * sinX + z * cosX];
  const cosY = Math.cos(angles.y);
  const sinY = Math.sin(angles.y);
  [x, z] = [x * cosY + z * sinY, -x * sinY + z * cosY];
  const cosZ = Math.cos(angles.z);
  const sinZ = Math.sin(angles.z);
  [x, y] = [x * cosZ - y * sinZ, x * sinZ + y * cosZ];
  return [x, y, z];
}

function add3d(left, right) {
  return [left[0] + right[0], left[1] + right[1], left[2] + right[2]];
}

function scale3d(point, scale) {
  return [point[0] * scale, point[1] * scale, point[2] * scale];
}

function dot3d(left, right) {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function normalize3d(point) {
  const length = Math.hypot(point[0], point[1], point[2]) || 1;
  return [point[0] / length, point[1] / length, point[2] / length];
}

function processActivityEffects() {
  if (!previousState || !state) return;

  const newest = state.log?.[0];
  if (newest && newest !== previousState.log?.[0]) {
    playSound(activityDetail(newest).sound);
  }

  const seat = state.seats[state.turn];
  const wasSeat = previousState.seats?.[previousState.turn];
  const isMyTurn = state.phase === "playing" && seat?.type === "human" && seat.clientId === clientId;
  const wasMyTurn = previousState.phase === "playing" && wasSeat?.type === "human" && wasSeat.clientId === clientId;
  if (isMyTurn && !wasMyTurn) playSound("turn");
}

function setSoundEnabled(enabled, announce = false) {
  soundEnabled = enabled;
  localStorage.setItem("ludoSound", enabled ? "on" : "off");
  soundIcon.textContent = enabled ? "volume_up" : "volume_off";
  soundToggleButton.title = enabled ? "Sound effects on" : "Sound effects off";
  soundToggleButton.setAttribute("aria-label", soundToggleButton.title);
  if (enabled && announce) {
    ensureAudio();
    playSound("soft");
  }
}

function ensureAudio() {
  if (!soundEnabled) return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  audioContext ||= new AudioContext();
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function playSound(type) {
  const context = ensureAudio();
  if (!context) return;
  const now = context.currentTime;

  if (type === "roll") {
    playNoise(context, now, 0.28, 0.055);
    playTone(context, 160, 0.08, now, "triangle", 0.035);
    playTone(context, 280, 0.09, now + 0.08, "triangle", 0.035);
    playTone(context, 420, 0.12, now + 0.18, "sine", 0.035);
    return;
  }

  if (type === "bounce") {
    playNoise(context, now, 0.08, 0.025);
    playTone(context, 180, 0.055, now, "triangle", 0.022);
    return;
  }

  if (type === "land") {
    playNoise(context, now, 0.12, 0.035);
    playTone(context, 120, 0.08, now, "triangle", 0.03);
    return;
  }

  if (type === "move") {
    [360, 440, 520].forEach((frequency, index) => playTone(context, frequency, 0.07, now + index * 0.055, "sine", 0.03));
    return;
  }

  if (type === "capture") {
    playTone(context, 180, 0.12, now, "sawtooth", 0.035);
    playTone(context, 560, 0.16, now + 0.06, "triangle", 0.04);
    return;
  }

  if (type === "win") {
    [392, 523, 659, 784].forEach((frequency, index) => playTone(context, frequency, 0.14, now + index * 0.09, "sine", 0.04));
    return;
  }

  if (type === "turn") {
    playTone(context, 620, 0.12, now, "sine", 0.028);
    playTone(context, 820, 0.12, now + 0.09, "sine", 0.028);
    return;
  }

  playTone(context, 520, 0.08, now, "sine", 0.018);
}

function playTone(context, frequency, duration, start, type = "sine", volume = 0.03) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

function playNoise(context, start, duration, volume) {
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const output = buffer.getChannelData(0);
  for (let index = 0; index < output.length; index += 1) output[index] = (Math.random() * 2 - 1) * (1 - index / output.length);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(900, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  source.start(start);
}

function showLandingPreview(move) {
  clearLandingPreview();
  if (!move) return;
  const cellKey = cellForToken(move.playerId, move.to, move.token);
  const cell = board.querySelector(`[data-key="${cellKey}"]`);
  if (!cell) return;
  const preview = document.createElement("div");
  preview.className = "landing-preview";
  preview.style.background = playerColorVar(move.playerId);
  preview.style.setProperty("--preview-ring", playerRingVar(move.playerId));
  preview.style.setProperty("--preview-ink", playerInkVar(move.playerId));
  placeOverlayItem(preview, cell);
  tokenLayer.appendChild(preview);
}

function clearLandingPreview() {
  tokenLayer?.querySelectorAll(".landing-preview").forEach((preview) => preview.remove());
}

function animateMovedTokens(previousRects) {
  tokenLayer.querySelectorAll(".token").forEach((token) => {
    const previous = previousRects.get(token.dataset.tokenId);
    if (!previous) return;
    const next = token.getBoundingClientRect();
    const path = movementPathFor(token.dataset.tokenId, next);
    const keyframes = path.length ? path : [{ x: previous.left - next.left, y: previous.top - next.top }];
    if (!keyframes.some((point) => Math.abs(point.x) > 2 || Math.abs(point.y) > 2)) return;

    token.animate([
      ...keyframes.map((point) => ({ transform: `translate(${point.x}px, ${point.y}px) scale(1.08)`, zIndex: 3 })),
      { transform: "translate(0, 0) scale(1)", zIndex: 3 }
    ], {
      duration: Math.min(1100, 360 + keyframes.length * 90),
      easing: "cubic-bezier(0.2, 0, 0, 1)"
    });
  });
}

function placeOverlayItem(item, cell) {
  item.style.gridRow = cell.style.gridRow;
  item.style.gridColumn = cell.style.gridColumn;
}

function movementPathFor(tokenId, finalRect) {
  if (!previousState || !state) return [];
  const [playerId, tokenIndexText] = tokenId.split("-");
  const tokenIndex = Number(tokenIndexText);
  const from = previousState.tokens[playerId]?.[tokenIndex];
  const to = state.tokens[playerId]?.[tokenIndex];
  if (from === undefined || to === undefined || from === to || from < 0 || to < 0 || to < from) return [];

  const steps = [];
  for (let position = from; position < to; position += 1) {
    const cellKey = cellForToken(playerId, position, tokenIndex);
    const cell = board.querySelector(`[data-key="${cellKey}"]`);
    if (!cell) continue;
    const rect = cell.getBoundingClientRect();
    steps.push({
      x: rect.left + rect.width / 2 - (finalRect.left + finalRect.width / 2),
      y: rect.top + rect.height / 2 - (finalRect.top + finalRect.height / 2)
    });
  }
  return steps;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2200);
}

function renderCelebration() {
  if (!state.winner) celebratedWinner = null;
  if (!state.winner || celebratedWinner === state.winner) return;
  celebratedWinner = state.winner;
  celebration.innerHTML = "";
  const palette = ["#ea4335", "#4285f4", "#fbbc04", "#34a853", "#d3e3fd"];
  for (let index = 0; index < 48; index += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = palette[index % palette.length];
    piece.style.animationDelay = `${Math.random() * 420}ms`;
    piece.style.transform = `rotate(${Math.random() * 180}deg)`;
    celebration.appendChild(piece);
  }
  showToast(`${seatLabel(state.winner)} wins the match`);
  setTimeout(() => {
    celebration.innerHTML = "";
  }, 2600);
}

function cleanRoomCode(value) {
  return String(value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

function cleanPlayerName(value) {
  return String(value || "Player").trim().slice(0, 18) || "Player";
}

function randomRoomCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function getSessionId() {
  const keyName = "ludoPlayerSessionId";
  const existing = localStorage.getItem(keyName);
  if (existing) return existing;
  const next = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  localStorage.setItem(keyName, next);
  return next;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event("ludo-theme"));
  document.querySelector("#themeIcon").textContent = theme === "dark" ? "light_mode" : "dark_mode";
  localStorage.setItem("ludoTheme", theme);
}

function applyMotion(enabled) {
  document.body.classList.toggle("motion-bg", enabled);
  motionIcon.textContent = enabled ? "pause_circle" : "animation";
  motionToggleButton.title = enabled ? "Moving background on" : "Moving background off";
  motionToggleButton.setAttribute("aria-label", motionToggleButton.title);
  localStorage.setItem("ludoMotion", enabled ? "on" : "off");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

const workshop = document.querySelector("#workshop");
const dialog = document.querySelector("#diceDialog");
const sampleCanvas = document.querySelector("#sample");
const whiteButton = document.querySelector("#whiteDie");
const colourButton = document.querySelector("#colourDie");
const testButton = document.querySelector("#testDie");
let draft, previewFrame, pose;
const finishes = document.querySelector("#finishes");
function setSupporter(unlocked, founder) {
  const badge = document.querySelector("#founder");
  badge.hidden = !founder;
  if (founder) badge.textContent = "Founder's Edition · " + (founder === "Owner" ? founder : "#" + String(founder).padStart(3, "0"));
  finishes.hidden = !unlocked;
  finish = unlocked ? localStorage.getItem("finish") : null;
  if (![...finishes.children].some(button => !button.hidden && button.id === finish)) finish = null;
  updateWorkshop();
}
for (const button of finishes.children) button.onclick = () => chooseDie(button.id);

function updateWorkshop() {
  workshop.textContent = "Dice Workshop · " + (finish ? document.getElementById(finish).textContent : colourDie ? "Player Colour" : "Classic White");
}

function preview(rotation = pose, height = 0) {
  whiteButton.setAttribute("aria-pressed", !draft);
  colourButton.setAttribute("aria-pressed", draft === true);
  for (const button of finishes.children) button.setAttribute("aria-pressed", draft === button.id);
  const ctx = sampleCanvas.getContext("2d");
  ctx.clearRect(0, 0, 600, 400);
  paintDie(ctx, 300, 196 - height * 12, 103, rotation, draft ? selectedColour() : "#ffffff", height, pose, typeof draft === "string" ? draft : null);
}

function chooseDie(useColour) {
  cancelAnimationFrame(previewFrame);
  draft = useColour;
  pose = { x: 0.47, y: -0.6, z: -0.1 };
  testButton.disabled = false;
  testButton.textContent = "Test roll";
  preview();
}
updateWorkshop();
workshop.onclick = () => {
  dialog.showModal();
  chooseDie(finish || colourDie);
  diceReady.then(() => { if (dialog.open && !testButton.disabled) preview(); });
};
whiteButton.onclick = () => chooseDie(false);
colourButton.onclick = () => chooseDie(true);
dialog.onclose = () => cancelAnimationFrame(previewFrame);
document.querySelector("#saveDie").onclick = () => {
  finish = typeof draft === "string" && !finishes.hidden ? draft : null;
  localStorage.setItem("finish", finish || "");
  colourDie = Boolean(draft);
  localStorage.setItem("colourDie", colourDie);
  updateWorkshop();
  dialog.close();
};
sampleCanvas.onpointerdown = event => sampleCanvas.setPointerCapture(event.pointerId);
sampleCanvas.onpointermove = event => {
  if (!sampleCanvas.hasPointerCapture(event.pointerId) || testButton.disabled) return;
  pose.x += event.movementY * 0.015;
  pose.y += event.movementX * 0.015;
  preview();
};
sampleCanvas.onkeydown = event => {
  if (!event.key.startsWith("Arrow") || testButton.disabled) return;
  event.preventDefault();
  pose.x += (event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0) * 0.3;
  pose.y += (event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0) * 0.3;
  preview();
};
testButton.onclick = () => {
  const value = Math.floor(Math.random() * 6) + 1;
  const frames = renderer?.tumble(value);
  const start = performance.now();
  testButton.disabled = true;
  testButton.textContent = "Rolling...";
  function frame(now) {
    const t = reducedMotion.matches ? 1 : clamp((now - start) / 1500, 0, 1);
    const step = frames?.[Math.floor(t * (frames.length - 1))];
    pose = settledRotationFor(value);
    pose.x += (1 - t) ** 2 * 12;
    pose.y += (1 - t) ** 2 * 9;
    preview(step?.rotation, step?.height);
    if (t < 1) previewFrame = requestAnimationFrame(frame);
    else {
      if (step && renderer) pose = renderer.currentPose();
      testButton.disabled = false;
      testButton.textContent = "Rolled " + value + " · Retry";
      playSound("land");
    }
  }
  frame(start);
};

setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const room = cleanRoomCode(setupRoomCodeInput.value);
  if (!room) {
    showToast("Enter a join code first");
    setupRoomCodeInput.focus();
    return;
  }
  if (joinRoomButton.disabled) {
    showToast("Choose an available colour first");
    return;
  }
  connect(room);
});

hostRoomButton.addEventListener("click", () => {
  setupRoomCodeInput.value = randomRoomCode();
  roomPreviewState = null;
  renderColourPicker();
  connect(setupRoomCodeInput.value, true);
});

leaveRoomButton.addEventListener("click", () => {
  disconnect(true);
});

themeToggleButton.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

soundToggleButton.addEventListener("click", () => {
  setSoundEnabled(!soundEnabled, true);
});

motionToggleButton.addEventListener("click", () => {
  applyMotion(!document.body.classList.contains("motion-bg"));
});

launchAssistRule.addEventListener("change", () => {
  send({ type: "settings", launchAssist: launchAssistRule.checked });
});

listRoom.onchange = () => send({ type: "listing", listed: listRoom.checked });
findRoom.onclick = async () => {
  if (socket) return;
  const previous = setupRoomCodeInput.value;
  findRoom.disabled = true;
  findRoom.textContent = "Searching...";
  try {
    const response = await fetch("/api/find-room");
    if (!response.ok) throw new Error();
    const { code } = await response.json();
    if (socket || setupRoomCodeInput.value !== previous) return;
    if (!code) return showToast("No public rooms waiting. Try again or host one.");
    clearTimeout(roomPreviewTimer);
    setupRoomCodeInput.value = discoveredCode = code;
    await loadRoomPreview();
    if (!socket && discoveredCode === code) showToast("Room found. Choose a colour and press Join.");
  } catch {
    showToast("Could not search for rooms. Please try again.");
  } finally {
    findRoom.disabled = false;
    findRoom.textContent = "Find a room";
  }
};

setupRoomCodeInput.addEventListener("input", () => {
  discoveredCode = null;
  roomPreviewState = null;
  renderColourPicker();
  clearTimeout(roomPreviewTimer);
  roomPreviewTimer = setTimeout(loadRoomPreview, 280);
});

// The square uses HSV. Keep the HSL inputs as the source for previews and joins.
let fieldX = 0, fieldY = 0;
function updateField(fromSliders = true) {
  if (fromSliders) {
    const l = lightRange.valueAsNumber / 100;
    const v = l + satRange.valueAsNumber / 100 * Math.min(l, 1 - l);
    if (v) fieldX = 2 * (1 - l / v);
    fieldY = 1 - v;
  }
  colourField.style.setProperty("--x", fieldX * 100 + "%");
  colourField.style.setProperty("--y", fieldY * 100 + "%");
  colourField.style.setProperty("--hue", hueRange.value);
  renderColourPicker();
}

function choosePoint(x, y) {
  fieldX = Math.max(0, Math.min(1, x));
  fieldY = Math.max(0, Math.min(1, y));
  const v = 1 - fieldY;
  const l = v * (1 - fieldX / 2);
  lightRange.value = l * 100;
  satRange.value = l > 0 && l < 1 ? 100 * (v - l) / Math.min(l, 1 - l) : 0;
  updateField(false);
}

function dragColour(event) {
  if (!colourField.hasPointerCapture(event.pointerId)) return;
  const rect = colourField.getBoundingClientRect();
  choosePoint((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
}
colourField.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  colourField.setPointerCapture(event.pointerId);
  dragColour(event);
});
colourField.addEventListener("pointermove", dragColour);
colourField.addEventListener("keydown", (event) => {
  const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!delta) return;
  event.preventDefault();
  const step = event.shiftKey ? 0.1 : 0.01;
  choosePoint(fieldX + delta[0] * step, fieldY + delta[1] * step);
});
switchPicker.addEventListener("click", () => {
  colourField.hidden = !colourField.hidden;
  satRange.parentElement.hidden = lightRange.parentElement.hidden = !colourField.hidden;
  switchPicker.textContent = colourField.hidden ? "Use gradient" : "Use HSL sliders";
});
useCustomColourInput.addEventListener("change", () => {
  hslControls.classList.toggle("hidden", !useCustomColourInput.checked);
  updateField();
});

[hueRange, satRange, lightRange].forEach((input) => {
  input.addEventListener("input", () => updateField(input !== hueRange));
});

copyInviteButton.addEventListener("click", async () => {
  roomMenu.close();
  const url = new URL(location.href);
  url.searchParams.set("room", currentRoom);
  try {
    await navigator.clipboard.writeText(url.toString());
    showToast("Invite link copied");
  } catch {
    showToast(`Room code: ${currentRoom}`);
  }
});

startButton.addEventListener("click", () => {
  ensureAudio();
  send({ type: "start" });
});
resetButton.addEventListener("click", () => {
  if (state.winner || confirm("End this match and return everyone to the lobby?")) send({ type: "reset" });
});
rollButton.addEventListener("click", () => {
  ensureAudio();
  if (pendingRoll) return;
  if (state && !state.canRoll) {
    showToast("Choose a highlighted token first");
    return;
  }
  send({ type: "roll" });
});
window.addEventListener("beforeunload", () => disconnect(false));
document.addEventListener("pointerdown", ensureAudio, { once: true });
document.addEventListener("keydown", ensureAudio, { once: true });

createBoard();
import("./pawns.js").then(({ createPawns }) => {
  refreshPawns = createPawns(tokenLayer);
  refreshPawns();
}).catch(() => tokenLayer.classList.remove("in-3d"));
document.fonts.load('1em "Material Symbols Rounded"').then((fonts) => {
  if (fonts.length) document.documentElement.classList.add("icons-loaded");
}).catch(() => {}); // Keep the local symbols when the font is unavailable.
applyTheme(localStorage.getItem("ludoTheme") || "light");
applyMotion(localStorage.getItem("ludoMotion") === "on");
setSoundEnabled(soundEnabled);
renderColourPicker();

const roomFromUrl = new URLSearchParams(location.search).get("room");
if (roomFromUrl) {
  setupRoomCodeInput.value = cleanRoomCode(roomFromUrl);
  loadRoomPreview();
}
