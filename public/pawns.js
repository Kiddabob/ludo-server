import * as T from "/three.module.min.js";

export function createPawns(layer) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.className = "pawn-canvas";
  canvas.setAttribute("aria-hidden", "true");
  layer.after(canvas);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  camera.position.z = 1000;
  scene.add(new T.HemisphereLight(0xffffff, 0xabb6ca, 1.42));
  for (const [x, y, z, power] of [[-4, 6, 5, 2.45], [3, 3, -2, 1.1], [2, -1, 3, .35]]) {
    const light = new T.DirectionalLight(0xffffff, power);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const profile = [
    [0, 0], [.44, 0], [.49, .025], [.5, .06], [.5, .13],
    [.49, .16], [.46, .185], [.42, .19], [.39, .18], [.375, .145],
    [.36, .138], [.33, .15], [.30, .195], [.25, .241], [.18, .277],
    [.10, .3], [0, .31]
  ];
  const body = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 48);
  const pieces = [];
  let targets = [];
  let frame = 0;
  function piece() {
    const material = new T.MeshPhongMaterial({ specular: 0x454545, shininess: 12 });
    const pawn = new T.Mesh(body, material);
    scene.add(pawn);
    return pawn;
  }

  // Follow the accessible buttons, including their existing square-by-square animations.
  function draw() {
    frame = 0;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || renderer.getContext().isContextLost()) return;
    const scale = Math.min(Math.max(devicePixelRatio, 1.6), 2.5, 2048 / rect.width);
    const w = Math.round(rect.width * scale), h = Math.round(rect.height * scale);
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    camera.right = rect.width;
    camera.left = camera.bottom = 0;
    camera.top = rect.height;
    camera.updateProjectionMatrix();
    let moving = false;
    targets.forEach((button, i) => {
      const box = button.getBoundingClientRect();
      const pawn = pieces[i];
      const animation = button.getAnimations().find(a => a.playState === "running" || a.pending);
      const progress = animation?.effect.getComputedTiming().progress || 0;
      const lift = Math.sin(progress * Math.PI);
      const size = box.width * (button.parentElement.childElementCount > 1 ? .79 : 1.04);
      const x = box.left + box.width / 2 - rect.left;
      const y = box.top + box.height / 2 - rect.top;
      const dx = x - pawn.position.x;
      const dy = y - (pawn.userData.y ?? y);
      pawn.userData.y = y;
      const tilt = .18 * lift / Math.max(1, Math.hypot(dx, dy));
      pawn.scale.setScalar(size);
      pawn.rotation.set(Math.PI / 2 - .18 + dy * tilt, dx * tilt, 0, "YXZ");
      pawn.position.set(x, rect.height - y + size * (lift * .28 - .02), y * .25 + lift * 100);
      moving ||= Boolean(animation);
    });
    renderer.render(scene, camera);
    layer.classList.add("in-3d");
    if (moving) schedule();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(schedule).observe(layer);
  canvas.addEventListener("webglcontextlost", () => layer.classList.remove("in-3d"));
  canvas.addEventListener("webglcontextrestored", schedule);
  return () => {
    targets = [...layer.querySelectorAll(".token")];
    while (pieces.length < targets.length) pieces.push(piece());
    pieces.forEach((pawn, i) => {
      pawn.visible = i < targets.length;
      if (pawn.visible) pawn.material.color.set(targets[i].dataset.colour);
    });
    schedule();
  };
}
