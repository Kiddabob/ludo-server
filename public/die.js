import * as T from "/three.module.min.js";
import { Body, Box, Plane, Vec3, World } from "/cannon-es.js";

// BoxGeometry orders the faces +X, -X, +Y, -Y, +Z, -Z.
const faces = [2, 5, 3, 4, 1, 6];
const geometry = new T.BoxGeometry(2, 2, 2, 64, 64, 64);
const { position, uv } = geometry.attributes;
const dots = [];
const glow = [];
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
  glow.push(Math.exp(-13 * Math.max(0, distance - 0.14)));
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
const standard = die.material;
geometry.setAttribute("surface", new T.Float32BufferAttribute(dots, 1));
geometry.setAttribute("halo", new T.Float32BufferAttribute(glow, 1));
const collections = ["obsidian", "galaxy", "crystal", "royal", "cyber", "rainbow", "molten", "founder"];
const special = new T.ShaderMaterial({
  transparent: true,
  uniforms: { finish: { value: 0 }, seat: { value: new T.Color() }, time: { value: 0 } },
  vertexShader: `
    attribute float surface;
    attribute float halo;
    varying float glow;
    varying vec3 p, n;
    varying float body;
    void main() {
      p = position;
      n = normalMatrix * normal;
      body = surface;
      glow = halo;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec3 p, n;
    varying float body;
    varying float glow;
    uniform int finish;
    uniform vec3 seat;
    uniform float time;
    float hash(vec3 q) {
      q = fract(q * vec3(.1031,.11369,.13787));
      q += dot(q,q.yzx+19.19);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec3 q) {
      vec3 i = floor(q), f = fract(q);
      f = f*f*(3.-2.*f);
      vec3 x=vec3(1,0,0), y=x.zxy, z=x.yzx;
      return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
                 mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+x+y+z),f.x),f.y),f.z);
    }
    void main() {
      vec3 normal = normalize(n);
      vec3 a = abs(p);
      float edge = max(min(a.x,a.y),min(max(a.x,a.y),a.z));
      float rim = pow(1.-max(0.,normal.z),2.);
      float light = .5+.5*max(0.,dot(normal,normalize(vec3(-.5,.7,.8))));
      float shine = pow(max(0.,dot(normal,normalize(vec3(-.32,.38,1.)))),28.);
      float cloud = noise(3.*p)+.32*noise(9.*p)+.1*noise(26.*p);
      float grain = hash(floor(p*150.));
      float border = smoothstep(.77,.81,edge);
      vec3 gold = vec3(1.,.56,.085)*(.7+shine+.28*sin(9.*normal.x+4.*p.y));
      vec3 c, pip = vec3(.98);
      float alpha = 1.;
      float brightness = dot(seat,vec3(.2126,.7152,.0722));
      vec3 contrast = brightness < .18 ? vec3(.95) : vec3(.007);
      if (finish==0) {
        float vein = abs(sin(5.*p.x+2.5*p.y+7.*cloud));
        c = mix(vec3(.009,.01,.016),seat,.54*smoothstep(.44,.92,cloud));
        c = mix(c,gold, max(1.-smoothstep(.03,.13,vein),border*(1.-smoothstep(.83,.86,edge))));
        pip = gold+.18;
      } else if (finish==1) {
        float mist = exp(-10.*abs(p.y-p.x*.5+cloud-.65));
        c = mix(vec3(.01,.006,.06)+vec3(.12,.02,.36)*cloud*cloud,seat,
                clamp(.64*cloud+mist*.6,0.,1.));
        vec3 cell = p*20.;
        float seed = hash(floor(cell));
        float star = 1.-smoothstep(.05,.29,length(fract(cell)-.5));
        c += step(.87,seed)*star*(1.4+sin(time*4.+seed*200.));
      } else if (finish==2) {
        c = seat*.94+.38*rim+.12*border;
        c += .35*pow(abs(sin(4.*p.y+2.*p.x+normal.x)),16.);
        alpha = mix(1.,.68+.3*border,body);
        pip = vec3(.8,.95,1.)+.12*grain;
      } else if (finish==3) {
        c = mix(vec3(.16,.014,.33),seat,1.-smoothstep(.52,.75,edge))*(.65+.48*grain)+rim*.28;
        c = mix(c,gold,step(.79,edge)*(1.-step(.86,edge)));
        pip = gold+.19;
      } else if (finish==4) {
        vec3 neon = normalize(seat+vec3(.04,.12,.17));
        c = vec3(.022,.032,.052)+.032*grain+seat*.32*cloud+neon*.55*step(.61,edge)*(1.-step(.65,edge));
        pip = neon*2.+.28;
        c += neon*glow*.85;
      } else if (finish==5) {
        c = .52+.47*cos(3.4*p.x+2.8*p.y+3.*normal.y+time+vec3(0.,2.094,4.189));
        c = mix(c,seat,.3+.58*smoothstep(.42,.77,edge));
        pip = vec3(.007,.01,.03);
      } else if (finish==7) {
        // Fold the six faces into a symmetric engraved watch dial.
        float u = min(a.x,min(a.y,a.z));
        float r = length(vec2(edge,u));
        float angle = atan(u,max(edge,.001));
        float petals = cos(8.*angle);
        float ribbon = abs(r-.63-.12*petals);
        float engraving = 1.-smoothstep(.007,.007+max(.012,fwidth(ribbon)),ribbon);
        float rays = .5+.5*cos(48.*angle+5.*sin(14.*r));
        float glint = pow(max(0.,cos(dot(p,vec3(2.,3.,1.))+normal.x*3.+time*1.8)),16.);
        vec3 metal = gold*(.95+.55*rays)+vec3(1.,.87,.52)*glint;
        c = seat*(.22+.58*rays+.24*cloud)+vec3(.016,.022,.055)+.15*glint;
        c = mix(c,metal,max(engraving, smoothstep(.84,.89,edge)));
        float jewel = abs(edge-.78)+abs(u-.78);
        c = mix(c,metal,1.-smoothstep(.13,.16,jewel));
        c = mix(c,seat+.32*glint,1.-smoothstep(.07,.09,jewel));
        pip = vec3(1.,.88,.58)+.3*glint;
      } else {
        float lava = abs(cloud-.64);
        c = vec3(.018)*(.3+grain)+seat*(.14+.3*grain);
        c += (seat*1.55+vec3(.82,.05,.002))*exp(-lava*16.)+vec3(1.,.48,.02)*exp(-lava*78.);
        pip = vec3(1.,.88,.48);
      }
      c = c*light + (finish==3 ? .06 : .46)*shine + rim*.13;
      // Keep a true-colour enamel band visible even on a face-on landing.
      float band = smoothstep(.68,.71,edge)*(1.-smoothstep(.84,.87,edge));
      if (finish==7) band = 0.;
      c = mix(c,contrast,.84*band);
      if (finish!=7) c = mix(c,seat,smoothstep(.7,.73,edge)*(1.-smoothstep(.81,.84,edge)));
      alpha = mix(alpha,1.,band);
      // A narrow keyline keeps pips legible against highlights and transparent faces.
      vec3 line = finish==5 ? vec3(1.) : vec3(.006,.009,.02);
      c = mix(mix(pip,line,smoothstep(.08,.3,body)),c,smoothstep(.82,1.,body));
      gl_FragColor = vec4(c,alpha);
      #include <colorspace_fragment>
    }`
});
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
  const index = collections.indexOf(style);
  die.material = index < 0 ? standard : special;
  if (index >= 0) {
    special.uniforms.finish.value = index;
    special.uniforms.seat.value.set(color);
    special.uniforms.time.value = performance.now() / 1000;
  } else if (previous !== key) {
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
