const panel = document.querySelector("#musicDialog");
const buttons = document.querySelectorAll(".music-open");
const track = document.querySelector("#track");
const volume = document.querySelector("#musicVolume");
const play = document.querySelector("#musicPlay");
const error = document.querySelector("#musicError");
const music = new Audio();
music.preload = "none";
music.loop = true;
let context, gain;
let enabled = localStorage.getItem("musicEnabled") === "true";
let generation = 0;

track.value = localStorage.getItem("musicTrack") || "one-more-six";
if (!track.value) track.selectedIndex = 0;
volume.value = localStorage.getItem("musicVolume") ?? "65";

function mix() {
  // Match the recordings to the original loop.
  const level = (volume.valueAsNumber / 100) ** 2 * [1, 0.71, 0.64, 0.84, 0.51, 0.245][track.selectedIndex];
  if (gain) gain.gain.setTargetAtTime(level, context.currentTime, 0.03);
  else music.volume = level;
}

function display() {
  play.textContent = enabled ? "Pause" : "Play";
  buttons.forEach(button => {
    button.classList.toggle("playing", enabled);
    button.title = enabled ? "Music · " + track.selectedOptions[0].text : "Music";
  });
}

async function update() {
  const id = ++generation;
  error.textContent = "";
  display();
  if (!enabled || document.hidden) {
    music.pause();
    return;
  }
  try {
    if (!context && window.AudioContext) {
      context = new AudioContext();
      gain = context.createGain();
      gain.gain.value = 0;
      context.createMediaElementSource(music).connect(gain).connect(context.destination);
    }
    if (!music.src) music.src = "/" + track.value + ".mp3";
    mix();
    await Promise.all([context?.resume(), music.play()]);
  } catch {
    if (generation !== id) return;
    music.pause();
    enabled = false;
    display();
    error.textContent = "Music paused. Press Play to try again.";
  }
}

buttons.forEach(button => button.onclick = () => panel.showModal());
document.querySelector("#musicDone").onclick = () => panel.close();
play.onclick = () => {
  enabled = !enabled;
  localStorage.setItem("musicEnabled", enabled);
  update();
};
volume.oninput = () => {
  localStorage.setItem("musicVolume", volume.value);
  mix();
};
track.onchange = () => {
  localStorage.setItem("musicTrack", track.value);
  music.src = "/" + track.value + ".mp3";
  update();
};
music.addEventListener("ended", () => {
  if (!enabled || document.hidden || !music.ended) return;
  music.currentTime = 0;
  update();
});
document.addEventListener("visibilitychange", update);
if (enabled) {
  document.addEventListener("click", () => {
    if (enabled && music.paused) update();
  }, { once: true, capture: true });
}
display();
