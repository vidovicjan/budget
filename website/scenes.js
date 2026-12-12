// The three 3D models on the page. Loaded by main.js; if this module fails (no network, no WebGL),
// the page still works and the model areas show a flat fallback.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const dark = matchMedia('(prefers-color-scheme: dark)');
const still = matchMedia('(prefers-reduced-motion: reduce)');

const NAVY = '#1a2744';
const CORAL = '#e86f56';
const PAPER = '#fdfaf4';
const COIN = '#d6b98c';
const COIN_FACE = '#e6cfa3';

/* ---------- shared stage ---------- */

const rethemers = new Set();
dark.addEventListener('change', () => rethemers.forEach((fn) => fn()));

/**
 * One canvas: renderer, camera, soft light, and a transparent floor that only shows shadows.
 * Renders only while on screen; with reduced motion it draws still frames on demand.
 */
/** `fit`: the narrowest width/height ratio the model fits at; narrower canvases move the camera back. */
function stage(host, { camera, target, fov = 30, frame = 4, sky = '#ffffff', ground = '#eadcc2', shadow = 0.16, followWindow = false, fit = 1.1 }) {
  const canvas = host.querySelector('canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    host.classList.add('no-webgl');
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  cam.position.set(...camera);
  cam.lookAt(...target);

  const hemi = new THREE.HemisphereLight(sky, ground, 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 2.1);
  sun.position.set(3, 8, 4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -frame, right: frame, top: frame, bottom: -frame, near: 1, far: 24 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 6;
  scene.add(sun);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: shadow }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Pointer, -1..1 from the centre; smoothed in `smooth`.
  const pointer = { x: 0, y: 0, smooth: { x: 0, y: 0 }, ndc: null };
  const track = (e, el) => {
    const r = el.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  };
  if (followWindow) {
    addEventListener('pointermove', (e) => {
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = (e.clientY / innerHeight) * 2 - 1;
    });
  }
  host.addEventListener('pointermove', (e) => {
    if (!followWindow) track(e, canvas);
    const r = canvas.getBoundingClientRect();
    pointer.ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    invalidate();
  });
  host.addEventListener('pointerleave', () => {
    pointer.ndc = null;
    if (!followWindow) pointer.x = pointer.y = 0;
    invalidate();
  });

  const updates = [];
  let visible = false;
  let raf = 0;
  let last = 0;
  let time = 0;

  const tick = (now) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const moving = !still.matches;
    if (moving) time += dt;
    const k = moving ? 1 - Math.exp(-dt * 3) : 1;
    pointer.smooth.x += ((moving ? pointer.x : 0) - pointer.smooth.x) * k;
    pointer.smooth.y += ((moving ? pointer.y : 0) - pointer.smooth.y) * k;
    for (const fn of updates) fn(time, dt, moving);
    renderer.render(scene, cam);
    if (visible && moving) raf = requestAnimationFrame(tick);
    else last = 0;
  };
  function invalidate() {
    if (!raf && visible) raf = requestAnimationFrame(tick);
  }

  new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    cam.aspect = width / height;
    const lookAt = new THREE.Vector3(...target);
    const back = Math.max(1, fit / cam.aspect);
    cam.position.set(...camera).sub(lookAt).multiplyScalar(back).add(lookAt);
    cam.lookAt(lookAt);
    cam.updateProjectionMatrix();
    invalidate();
  }).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    invalidate();
  }).observe(host);
  still.addEventListener('change', invalidate);

  return {
    scene,
    cam,
    hemi,
    floor,
    pointer,
    invalidate,
    onFrame: (fn) => updates.push(fn),
    onTheme: (fn) => {
      rethemers.add(() => {
        fn();
        invalidate();
      });
      fn();
    },
  };
}

/** Frame-rate independent easing towards a target; jumps straight there with reduced motion. */
const approach = (from, to, dt, rate, moving) => (moving ? from + (to - from) * (1 - Math.exp(-dt * rate)) : to);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/* ---------- geometry ---------- */

function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A rounded box standing on y = 0: w wide (x), d deep (z), h tall (y), corner radius r. */
function slab(w, d, h, r, bevel = Math.min(0.05, h / 3)) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w - 2 * bevel, d - 2 * bevel, Math.max(0.001, r - bevel)), {
    depth: Math.max(0.001, h - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 12,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

function mesh(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.11, 56);
const coinFaceGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.012, 56);
const coinMat = new THREE.MeshStandardMaterial({ color: COIN, metalness: 0.35, roughness: 0.38 });
const coinFaceMat = new THREE.MeshStandardMaterial({ color: COIN_FACE, metalness: 0.25, roughness: 0.45 });

/** A coin lying flat with its bottom on y = 0, with a raised face on both sides. */
function coin() {
  const g = new THREE.Group();
  const body = mesh(coinGeo, coinMat);
  body.position.y = 0.055;
  const top = mesh(coinFaceGeo, coinFaceMat);
  top.position.y = 0.114;
  const bottom = mesh(coinFaceGeo, coinFaceMat);
  bottom.position.y = -0.004;
  g.add(body, top, bottom);
  return g;
}

/* ---------- hero: the app icon ---------- */

export function hero(host) {
  const s = stage(host, { camera: [5.6, 5.0, 7.9], target: [-0.45, 0.8, 0.2], fov: 30, frame: 4.5, followWindow: true });
  if (!s) return;
  const root = new THREE.Group();
  s.scene.add(root);

  const tile = mesh(slab(3.2, 3.2, 0.36, 0.95, 0.12), new THREE.MeshStandardMaterial({ color: CORAL, roughness: 0.55 }));
  root.add(tile);

  // Same proportions as the logo: 8, 15 and 11 units tall.
  // Rounded bars, like the logo's. Each grows from inside the tile, so only its top end shows.
  const barMat = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.42 });
  const bars = [8, 15, 11].map((u, i) => {
    const length = u * 0.14;
    const geo = new THREE.CapsuleGeometry(0.23, length, 10, 40);
    geo.translate(0, length / 2, 0);
    const m = mesh(geo, barMat);
    m.position.set((i - 1) * 0.68, 0.36, 0.3);
    root.add(m);
    return m;
  });

  const stack = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const c = coin();
    c.position.set(Math.sin(i * 2.4) * 0.035, i * 0.118, Math.cos(i * 1.7) * 0.035);
    c.rotation.y = i;
    stack.add(c);
  }
  stack.position.set(2.45, 0, 0.9);
  root.add(stack);

  // A coin spinning on its edge, like on a table.
  const spinner = new THREE.Group();
  const spinning = coin();
  spinning.rotation.x = Math.PI / 2;
  spinning.position.set(0, 0.42, -0.055);
  spinner.add(spinning);
  spinner.position.set(-1.05, 0, 2.25);
  root.add(spinner);

  const lying = coin();
  lying.position.set(-1.95, 0, 1.15);
  lying.rotation.y = 0.6;
  root.add(lying);

  s.onTheme(() => {
    s.floor.material.opacity = dark.matches ? 0.5 : 0.16;
    s.hemi.groundColor.set(dark.matches ? '#2a3550' : '#eadcc2');
  });

  s.onFrame((t) => {
    // The bars move a little, like a month in progress.
    bars.forEach((b, i) => (b.scale.y = 1 + 0.08 * Math.sin(t * 1.1 + i * 1.9)));
    spinner.rotation.y = t * 4.2;
    spinner.rotation.z = Math.sin(t * 4.2) * 0.05;
    root.rotation.y = -0.18 + Math.sin(t * 0.3) * 0.1 + s.pointer.smooth.x * 0.22;
    root.rotation.x = s.pointer.smooth.y * 0.05;
  });
}

/* ---------- budgets: a month as a donut ---------- */

/**
 * Slice width is what was spent, height is how much of the budget is used.
 * `onHover(index | null)` is called when the pointer moves over a slice; returns `setHover`.
 */
export function donut(host, month, onHover) {
  const s = stage(host, { camera: [0, 7.2, 5.6], target: [0, 0.1, 0.15], fov: 30, frame: 3.5, fit: 1.25 });
  if (!s) return () => {};
  const root = new THREE.Group();
  s.scene.add(root);

  const total = month.reduce((n, c) => n + c.spent, 0);
  const R = 2.0;
  const r = 1.08;
  const gap = 0.035;
  let a = Math.PI / 2;
  const slices = month.map((c) => {
    const sweep = (c.spent / total) * Math.PI * 2;
    const a0 = a + gap / 2;
    const a1 = a + sweep - gap / 2;
    a += sweep;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, R, a0, a1, false);
    shape.absarc(0, 0, r, a1, a0, true);
    const height = 0.12 + 0.72 * Math.min(c.spent / c.limit, 1.3);
    const bevel = 0.035;
    const g = new THREE.ExtrudeGeometry(shape, { depth: height - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 48 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, bevel, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    const m = mesh(g, mat);
    const group = new THREE.Group();
    group.add(m);
    root.add(group);
    const mid = (a0 + a1) / 2;
    // rotateX(-90°) maps the shape's y to -z.
    return { c, m, mat, group, dir: new THREE.Vector2(Math.cos(mid), -Math.sin(mid)), lift: 0 };
  });

  s.onTheme(() => {
    slices.forEach((x) => x.mat.color.set(dark.matches && x.c.darkColor ? x.c.darkColor : x.c.color));
    s.floor.material.opacity = dark.matches ? 0.45 : 0.15;
    s.hemi.groundColor.set(dark.matches ? '#2a3550' : '#eadcc2');
  });

  let hovered = null;
  let fromPointer = null;
  const setHover = (i) => {
    hovered = i;
    s.invalidate();
  };

  const ray = new THREE.Raycaster();
  let spin = 0;
  s.onFrame((t, dt, moving) => {
    // Pick the slice under the pointer.
    let hit = null;
    if (s.pointer.ndc) {
      ray.setFromCamera(s.pointer.ndc, s.cam);
      const found = ray.intersectObjects(slices.map((x) => x.m))[0];
      if (found) hit = slices.findIndex((x) => x.m === found.object);
    }
    if (hit !== fromPointer) {
      fromPointer = hit;
      hovered = hit;
      onHover(hit);
    }

    spin += (hovered === null ? 0.12 : 0) * dt;
    root.rotation.y = spin + (moving ? s.pointer.smooth.x * 0.12 : 0);
    let busy = false;
    slices.forEach((x, i) => {
      const target = i === hovered ? 1 : 0;
      x.lift = approach(x.lift, target, dt, 10, moving);
      if (Math.abs(x.lift - target) > 0.001) busy = true;
      x.group.position.set(x.dir.x * x.lift * 0.22, x.lift * 0.18, x.dir.y * x.lift * 0.22);
    });
    if (busy && !moving) s.invalidate();
  });

  return setHover;
}

/* ---------- privacy: seven daily copies ---------- */

/** A tiny budget page printed on each copy; `seed` varies the numbers. */
function cardFace(seed) {
  const c = document.createElement('canvas');
  c.width = 780;
  c.height = 520;
  const g = c.getContext('2d');
  const rand = (i) => {
    const x = Math.sin(seed * 97.13 + i * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const box = (x, y, w, h, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  // Header: logo and a title line.
  box(48, 44, 52, 52, 14, CORAL);
  [14, 26, 20].forEach((h, i) => box(60 + i * 11, 84 - h, 6, h, 3, NAVY));
  box(118, 52, 190, 16, 8, NAVY);
  box(118, 78, 120, 12, 6, '#b9b2a4');
  box(600, 54, 132, 32, 16, '#efe7d8');
  // Bars for the month.
  const base = 440;
  for (let i = 0; i < 9; i++) {
    const h = 60 + rand(i) * 190;
    box(48 + i * 40, base - h, 26, h, 8, i === 5 ? CORAL : NAVY);
  }
  g.fillStyle = '#e6dcca';
  g.fillRect(48, base + 10, 346, 3);
  // Rows on the right.
  for (let i = 0; i < 5; i++) {
    const y = 170 + i * 56;
    box(440, y, 16, 16, 5, ['#7186b0', CORAL, '#d6b98c', '#2f6466', '#4a5d86'][i]);
    box(470, y + 2, 90 + rand(i + 20) * 80, 12, 6, '#5e6476');
    box(660, y + 2, 72, 12, 6, NAVY);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function copies(host) {
  const s = stage(host, { camera: [4.2, 4.6, 6.2], target: [0.1, 0.55, 0], fov: 30, frame: 4, sky: '#ffffff', ground: '#1a2744', shadow: 0.5 });
  if (!s) return;
  const W = 2.7;
  const D = 1.8;
  const H = 0.07;
  const N = 8; // 7 kept, 1 arriving or leaving
  const STEP = 0.17;
  const CYCLE = 3.6; // seconds per "day"
  const cardGeo = slab(W, D, H, 0.14, 0.025);
  const faceGeo = new THREE.PlaneGeometry(W - 0.12, D - 0.12);
  faceGeo.rotateX(-Math.PI / 2);

  const cards = Array.from({ length: N }, (_, i) => {
    const group = new THREE.Group();
    const paper = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.85, transparent: true });
    const ink = new THREE.MeshStandardMaterial({ map: cardFace(i + 1), roughness: 0.9, transparent: true });
    const body = mesh(cardGeo, paper);
    const face = new THREE.Mesh(faceGeo, ink);
    face.position.y = H + 0.002;
    face.receiveShadow = true;
    group.add(body, face);
    s.scene.add(group);
    return { group, paper, ink };
  });

  // Slot 0 is today's copy on top; slot 6 the oldest, at the bottom.
  const slot = (a) => ({ x: -a * 0.03, y: (6 - a) * STEP, z: a * 0.05, ry: (a - 3) * 0.045 });
  const place = (card, p, opacity) => {
    card.group.position.set(p.x, p.y, p.z);
    card.group.rotation.y = p.ry;
    card.paper.opacity = card.ink.opacity = opacity;
    card.group.visible = opacity > 0.01;
    card.body.castShadow = opacity > 0.5;
  };
  cards.forEach((c) => (c.body = c.group.children[0]));

  s.onFrame((t) => {
    const cycle = Math.floor(t / CYCLE);
    const u = (t / CYCLE) % 1;
    const e = easeInOut(clamp01(u / 0.5));
    cards.forEach((card, j) => {
      const a = (j + cycle) % N;
      if (a <= 5) {
        const p0 = slot(a);
        const p1 = slot(a + 1);
        place(card, { x: p0.x + (p1.x - p0.x) * e, y: p0.y + (p1.y - p0.y) * e, z: p0.z + (p1.z - p0.z) * e, ry: p0.ry + (p1.ry - p0.ry) * e }, 1);
      } else if (a === 6) {
        // The oldest copy slides out and fades.
        const p = slot(6);
        place(card, { ...p, x: p.x + e * 2.6, ry: p.ry - e * 0.25 }, 1 - e);
      } else {
        // Today's copy drops onto the stack.
        const p = slot(0);
        place(card, { ...p, y: p.y + (1 - e) * 1.6 }, e);
      }
    });
  });
}
