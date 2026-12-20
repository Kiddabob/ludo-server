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
  scene.add(new T.HemisphereLight(0xffffff, 0x9da4b8, 1.45));
  for (const [x, y, z, power] of [[-3, 5, 3, 2.25], [3, 3, -2, 3.6], [2, -1, 3, .43]]) {
    const light = new T.DirectionalLight(0xffffff, power);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const profile = [
    [0, 0], [.42, 0], [.47, .02], [.49, .065], [.49, .11], [.47, .15],
    [.41, .185], [.405, .21], [.425, .23], [.41, .255], [.36, .28],
    [.30, .34], [.24, .44], [.195, .56], [.175, .68], [.185, .72],
    [.238, .745], [.245, .775], [.225, .8], [.165, .82], [0, .84]
  ];
  const body = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 48);
  const head = new T.SphereGeometry(.347, 40, 28);
  const pieces = [];
  let targets = [];
  let frame = 0;
  function piece() {
    const material = new T.MeshPhongMaterial({ specular: 0xeeeeee, shininess: 38 });
    const pawn = new T.Group();
    const ball = new T.Mesh(head, material);
    ball.position.y = 1.07;
    pawn.add(new T.Mesh(body, material), ball);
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
      const y = box.top + box.height / 2 - rect.top;
      pawn.scale.setScalar(size);
      pawn.rotation.set(.49, 0, .19 * Math.sin(progress * Math.PI * 2));
      pawn.position.set(box.left + box.width / 2 - rect.left,
        rect.height - y - size * (.51 - lift * .35), y * .25 + lift * 100);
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
      if (pawn.visible) pawn.children[0].material.color.set(targets[i].dataset.colour);
    });
    schedule();
  };
}
