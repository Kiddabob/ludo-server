import * as T from "/three.module.min.js";
import { Body, Box, Plane, Vec3, World } from "/cannon-es.js";

// BoxGeometry orders the faces +X, -X, +Y, -Y, +Z, -Z.
const faces = [2, 5, 3, 4, 1, 6];
const geometry = new T.BoxGeometry(2, 2, 2, 64, 64, 64);
const { position, uv } = geometry.attributes;
const dots = [];
const v = new T.Vector3(), core = new T.Vector3();
for (let i = 0; i < position.count; i++) {
  const value = faces[Math.floor(i / (65 * 65))];
  const x = uv.getX(i) * 2 - 1, y = uv.getY(i) * 2 - 1;
  let distance = value % 2 ? Math.hypot(x, y) : 2;
  for (const sign of [-1, 1]) {
    const dx = x - sign * 0.47;
    if (value >= 2) distance = Math.min(distance, Math.hypot(dx, y - sign * 0.47));
    if (value >= 4) distance = Math.min(distance, Math.hypot(dx, y + sign * 0.47));
    if (value === 6) distance = Math.min(distance, Math.hypot(dx, y));
  }
  const recess = Math.max(0, 1 - (distance / 0.18) ** 2);
  v.fromBufferAttribute(position, i);
  core.copy(v).clampScalar(-0.76, 0.76);
  v.sub(core).setLength(0.24 - 0.065 * recess ** 2).add(core);
  position.setXYZ(i, v.x, v.y, v.z);
  dots.push(T.MathUtils.smoothstep(distance, 0.118, 0.15));
}
geometry.computeVertexNormals();
const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
geometry.setAttribute("color", colors);
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
renderer.setSize(336, 336);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(30, 1, 0.1, 20);
camera.position.z = 7;
const die = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.27 }));
scene.add(die, new T.HemisphereLight(0xffffff, 0x9bb3e6, 1.55));
for (const [x, y, z, strength] of [[-3, 5, 4, 1.65], [4, 1, -2, 2.5]]) {
  const light = new T.DirectionalLight(0xffffff, strength);
  light.position.set(x, y, z);
  scene.add(light);
}

let previous;
export function currentPose() {
  const { x, y, z } = die.rotation;
  return { x, y, z };
}

export function draw(context, x, y, size, rotation, color, ink, height = 0, style) {
  if (renderer.getContext().isContextLost()) throw new Error("WebGL unavailable");
  const key = color + (style || "");
  if (previous !== key) {
    const base = new T.Color(color).lerp(new T.Color(0x344259), 0.04);
    const pip = new T.Color(ink);
    const shade = new T.Color();
    const trim = new T.Color(style === "gilt" ? 0xffbf43 : 0xe2faff);
    die.material.roughness = style === "gilt" ? 0.14 : style === "frost" ? 0.72 : 0.27;
    dots.forEach((weight, i) => {
      shade.lerpColors(pip, base, weight);
      if (style) {
        const edge = 2 * Math.max(Math.abs(uv.getX(i) - 0.5), Math.abs(uv.getY(i) - 0.5));
        const blend = style === "gilt" ? T.MathUtils.smoothstep(edge, 0.78, 0.83)
          : T.MathUtils.smoothstep(edge, 0.48, 1) * (0.72 + 0.22 * Math.sin(i * 42));
        shade.lerp(trim, blend * weight);
      }
      colors.setXYZ(i, shade.r, shade.g, shade.b);
    });
    colors.needsUpdate = true;
    previous = key;
  }
  if (rotation.isQuaternion) die.quaternion.copy(rotation);
  else die.rotation.set(rotation.x, rotation.y, rotation.z, "ZYX");
  renderer.render(scene, camera);
  context.save();
  context.translate(x, y + size * (0.94 + height * 0.25));
  context.scale(size * (1.45 + height * 0.18), size * 0.37);
  const shadow = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, "rgba(9,22,44," + 0.42 / (1 + height) + ")");
  shadow.addColorStop(1, "transparent");
  context.fillStyle = shadow;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
  const radius = size * 1.875;
  context.drawImage(renderer.domElement, x - radius, y - radius, radius * 2, radius * 2);
}

export function tumble(value, dx = 1, dy = -0.6, spin = 6 * Math.PI) {
  const world = new World({ gravity: new Vec3(0, 0, -45) });
  world.defaultContactMaterial.restitution = 0.46;
  const body = new Body({ mass: 1, shape: new Box(new Vec3(1, 1, 1)), position: new Vec3(0, 0, 3) });
  body.angularVelocity.set(10 + Math.random() * 6, -12, 7);
  body.velocity.set(4, 1, 3);
  world.addBody(new Body({ shape: new Plane() }));
  world.addBody(body);
  const samples = [];
  let impact = 0;
  body.addEventListener("collide", e => {
    impact = Math.max(impact, Math.abs(e.contact.getImpactVelocityAlongNormal()));
  });
  for (let i = 0; i < 180; i++) {
    world.step(1 / 120);
    const { x, y, z, w } = body.quaternion;
    samples.push({ rotation: new T.Quaternion(x, y, z, w), height: Math.max(0, body.position.z - 1), impact });
    impact = 0;
  }
  // Relabel the simulated cube by a quarter-turn symmetry before playback.
  const end = samples.at(-1).rotation;
  const up = new T.Vector3(0, 0, 1);
  const axes = faces.map((_, i) => new T.Vector3().setComponent(i >> 1, i % 2 ? -1 : 1));
  const top = axes.reduce((a, b) => a.clone().applyQuaternion(end).z > b.clone().applyQuaternion(end).z ? a : b);
  const offset = new T.Quaternion().setFromUnitVectors(axes[faces.indexOf(value)], top);
  const level = new T.Quaternion().setFromUnitVectors(top.clone().applyQuaternion(end), up).multiply(end).multiply(offset);
  // Roll backwards from the known landing pose. Screen Y points down.
  const axis = new T.Vector3(dy, dx, 0).normalize();
  for (const [i, frame] of samples.entries()) {
    const settle = T.MathUtils.smoothstep(i, 150, 179);
    const remaining = (1 - i / (samples.length - 1)) ** 1.45;
    frame.rotation.setFromAxisAngle(axis, -spin * remaining).multiply(level);
    frame.height *= 1 - settle;
  }
  return samples;
}
