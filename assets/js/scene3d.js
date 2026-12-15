/* ============================================================================
   ShineCars — assets/js/scene3d.js
   Interactive 3D luxury car in a photo-studio for the hero (Three.js r170).
   - Model: assets/models/luxury-car.glb — unbranded concept supercar,
     "Car Concept" by Unity Fan / Khronos Group, CC BY 4.0 (logos removed,
     meshopt + WebP compressed to ~1.7 MB). Credit is in the page footer.
   - Studio lighting: a custom environment of soft-box light strips, so the
     paint shows long, crisp car-commercial reflections.
   - Drag to spin (inertia), idle turntable, pointer parallax, scroll dolly.
   - Paint colour + finish (ceramic / graphene / matte PPF / before wash)
     from the configurator via `shine:paint` / `shine:finish` events
     (dispatched by main.js), with a light-sweep "coating scan" on change.
   - Renders only while the hero is visible; hero photo stays as fallback
     when WebGL or the model is unavailable (.hero.no-3d).
   ========================================================================== */
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';

const hero = document.querySelector('.hero');
const canvas = document.getElementById('car3d');
const stage = document.getElementById('heroStage');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MODEL_URL = 'assets/models/luxury-car.glb?v=20261215d';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

if (hero && canvas && stage) {
  if (webglAvailable()) {
    try { init(); } catch (e) { console.warn('[ShineCars 3D] disabled:', e); hero.classList.add('no-3d'); }
  } else {
    hero.classList.add('no-3d');
  }
}

function radialTexture(stops, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Photo-studio environment: dark cyclorama with soft-box strips. */
function studioEnvironment() {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050506);
  const box = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 30), new THREE.MeshBasicMaterial({ color: 0x0b0b0d, side: THREE.BackSide }));
  box.position.y = 5;
  env.add(box);
  const strip = (w, h, x, y, z, rx, ry, color, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    env.add(m);
  };
  /* Overhead long soft-boxes (the classic car-commercial highlights). */
  strip(16, 1.1, 0, 10, -2.2, Math.PI / 2, 0, 0xffffff, 5);
  strip(16, 1.1, 0, 10, 0.4, Math.PI / 2, 0, 0xffffff, 6);
  strip(16, 1.1, 0, 10, 3.0, Math.PI / 2, 0, 0xffffff, 5);
  /* Side strips. */
  strip(14, 2.2, 0, 3.2, -12, 0, 0, 0xffffff, 2.4);
  strip(14, 2.2, 0, 3.2, 12, 0, Math.PI, 0xffffff, 2.4);
  strip(2.4, 6, -14, 4, 0, 0, Math.PI / 2, 0xff7a29, 3.2);
  strip(2.4, 6, 14, 4, 0, 0, -Math.PI / 2, 0x9cc4ff, 1.8);
  /* Floor bounce. */
  strip(30, 30, 0, -1.9, 0, -Math.PI / 2, 0, 0x1a1a1c, 1);
  return env;
}

function init() {
  const isSmall = window.innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.6 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x08090b, 12, 26);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studioEnvironment(), 0.02).texture;
  scene.environmentIntensity = 1.0;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(3, 8, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0xff6a1f, 40, 14, 2);
  rim.position.set(-5, 2.2, -3);
  scene.add(rim);

  /* Studio floor: dark disc, faint grid, orange glow, light rings. */
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(18, 64),
    new THREE.MeshStandardMaterial({ color: 0x0a0b0d, metalness: 0.2, roughness: 0.55 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const grid = new THREE.GridHelper(36, 72, 0x24262b, 0x141518);
  grid.material.transparent = true;
  grid.material.opacity = 0.3;
  grid.position.y = 0.002;
  scene.add(grid);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(244,93,18,0.45)'], [0.35, 'rgba(244,93,18,0.12)'], [1, 'rgba(244,93,18,0)']]),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.004;
  scene.add(glow);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.25, 3.28, 160),
    new THREE.MeshBasicMaterial({ color: 0xff6a1f, transparent: true, opacity: 0.7, toneMapped: false, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.008;
  scene.add(ring);
  const dashGeo = new THREE.RingGeometry(3.5, 3.54, 160, 1, 0, Math.PI * 0.35);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
  const dashes = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.rotation.x = -Math.PI / 2;
    d.rotation.z = (i / 3) * Math.PI * 2;
    dashes.add(d);
  }
  dashes.position.y = 0.009;
  scene.add(dashes);

  const carRig = new THREE.Group();
  scene.add(carRig);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 3.0),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(0,0,0,0.95)'], [0.6, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]),
      transparent: true, depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  carRig.add(shadow);

  /* Light curtain that sweeps along the car (colour set per effect). */
  const scanMat = new THREE.MeshBasicMaterial({
    map: (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })(),
    color: 0xffb27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
  });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), scanMat);
  scan.rotation.y = Math.PI / 2;
  scan.position.y = 0.75;
  carRig.add(scan);
  let scanT = -1;

  /* PPF film roll that rolls over the car. */
  const roll = new THREE.Group();
  const rollCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.35, 32), new THREE.MeshPhysicalMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.7, roughness: 0.05, clearcoat: 1, metalness: 0 }));
  rollCore.rotation.x = Math.PI / 2;
  const rollEnds = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 16), new THREE.MeshStandardMaterial({ color: 0xf45d12, roughness: 0.4 }));
  rollEnds.rotation.x = Math.PI / 2;
  roll.add(rollCore, rollEnds);
  roll.visible = false;
  carRig.add(roll);

  /* Ambient sparkle dust in the studio. */
  const COUNT = isSmall ? 140 : 280;
  const pos = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 16;
    pos[i * 3 + 1] = Math.random() * 5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 16;
    speed[i] = 0.05 + Math.random() * 0.2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dotTex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']], 64);
  scene.add(new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.04, map: dotTex, color: 0xffb27a,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7
  })));

  /* Effect particles: water, foam, dust, graphene spray (in car space). */
  const FXN = isSmall ? 500 : 900;
  const fxPos = new Float32Array(FXN * 3).fill(-50);
  const fxVel = new Float32Array(FXN * 3);
  const fxGeo = new THREE.BufferGeometry();
  fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3));
  const fxMat = new THREE.PointsMaterial({ size: 0.06, map: dotTex, color: 0x9fd4ff, transparent: true, depthWrite: false, opacity: 0.9 });
  const fxPts = new THREE.Points(fxGeo, fxMat);
  fxPts.frustumCulled = false;
  carRig.add(fxPts);

  /* Treatments. Paint targets + how each one is shown being applied. */
  const FINISHES = {
    dirty:    { roughness: 0.9, metalness: 0.1, clearcoat: 0, clearcoatRoughness: 1, iridescence: 0, env: 0.4, dust: 1 },
    wash:     { roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.0, iridescence: 0, env: 1.5, dust: 0 },
    ceramic:  { roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.015, iridescence: 0, env: 1.25, dust: 0 },
    graphene: { roughness: 0.16, metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.0, iridescence: 0.6, env: 1.45, dust: 0 },
    ppf:      { roughness: 0.22, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.0, iridescence: 0, env: 1.55, dust: 0 },
    matte:    { roughness: 0.62, metalness: 0.25, clearcoat: 0, clearcoatRoughness: 0.8, iridescence: 0, env: 0.75, dust: 0 }
  };
  const OVERLAY = {
    dirty:    new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: 1, metalness: 0, transparent: true, opacity: 0.8 }),
    foam:     new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9a9a9a, roughness: 1, metalness: 0, transparent: true, opacity: 0.95 }),
    ceramic:  new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0x1d3550, roughness: 0, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.35 }),
    graphene: new THREE.MeshPhysicalMaterial({ color: 0x1a1a1a, roughness: 0.08, metalness: 0.9, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [250, 800], transparent: true, opacity: 0.6 }),
    ppf:      new THREE.MeshPhysicalMaterial({ color: 0xe6f3ff, emissive: 0x1a2633, roughness: 0.03, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.4 }),
    matte:    new THREE.MeshStandardMaterial({ color: 0x8d939b, roughness: 1, metalness: 0, transparent: true, opacity: 0.6 })
  };
  const planeA = new THREE.Plane(), planeB = new THREE.Plane();
  const localA = new THREE.Plane(), localB = new THREE.Plane();
  Object.values(OVERLAY).forEach((m) => {
    m.clippingPlanes = [planeA, planeB];
    m.depthWrite = false;
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
  });
  renderer.localClippingEnabled = true;

  const target = Object.assign({}, FINISHES.ceramic);
  const baseColor = new THREE.Color('#0b0b0d');
  const dustColor = new THREE.Color(0x7a6a55);
  const want = new THREE.Color().copy(baseColor);
  let dust = 0;
  let paints = [];
  let lamps = [];
  let overlays = [];
  let noseS = 1;
  const HALF = 2.6;

  /* fx: { name, t, stage } — stage A sweeps the overlay on (nose → tail),
     stage B (wash only) rinses it off, stage F fades it out. */
  let fx = null;
  const FX = {
    dirty:    { overlay: 'dirty',    curtain: 0xb08a5a, part: 0x8a6d4a, mode: 'dust',  a: 1.3 },
    wash:     { overlay: 'foam',     curtain: 0xffffff, part: 0xffffff, mode: 'foam',  a: 1.2, b: 1.5 },
    ceramic:  { overlay: 'ceramic',  curtain: 0x9fd4ff, part: 0xcfe8ff, mode: 'shine', a: 1.4 },
    graphene: { overlay: 'graphene', curtain: 0xff8a3d, part: 0xffb27a, mode: 'spray', a: 1.4 },
    ppf:      { overlay: 'ppf',      curtain: 0xffffff, part: 0xffffff, mode: 'roll',  a: 1.6 },
    matte:    { overlay: 'matte',    curtain: 0xd0d4da, part: 0xffffff, mode: 'roll',  a: 1.6 }
  };
  function startFx(name) {
    const d = FX[name];
    if (!d) return;
    fx = { name, d, t: 0, stage: 'A' };
    overlays.forEach((o) => { o.material = OVERLAY[d.overlay]; o.visible = true; });
    OVERLAY[d.overlay].opacity = OVERLAY[d.overlay].userData.base;
    scanMat.color.set(d.curtain);
    fxMat.color.set(d.part);
    fxMat.size = d.mode === 'foam' ? 0.12 : d.mode === 'dust' ? 0.05 : 0.06;
    fxMat.blending = d.mode === 'spray' || d.mode === 'shine' ? THREE.AdditiveBlending : THREE.NormalBlending;
    fxMat.needsUpdate = true;
    roll.visible = d.mode === 'roll';
    if (name === 'wash') { /* foam goes on over whatever is there */ }
  }
  Object.values(OVERLAY).forEach((m) => { m.userData.base = m.opacity; });

  function emit(edge, mode, n) {
    for (let j = 0; j < n; j++) {
      const i = (Math.random() * FXN) | 0;
      const x = edge + (Math.random() - 0.5) * 0.5;
      const z = (Math.random() - 0.5) * 2.2;
      let y = 2.3 + Math.random() * 0.4, vy = -4 - Math.random() * 2, vx = 0, vz = 0;
      if (mode === 'foam') { vy = -1.6 - Math.random(); vx = (Math.random() - 0.5) * 0.4; }
      if (mode === 'dust') { y = 2 + Math.random() * 0.8; vy = -0.9 - Math.random() * 0.6; vx = (Math.random() - 0.5) * 0.6; }
      if (mode === 'spray') { y = 1.9 + Math.random() * 0.2; vy = -2.4 - Math.random(); vz = (Math.random() - 0.5) * 1.5; }
      if (mode === 'shine' || mode === 'roll') { y = 0.4 + Math.random() * 1.1; vy = 0.6 + Math.random() * 0.8; vx = (Math.random() - 0.5) * 0.3; }
      fxPos[i * 3] = x; fxPos[i * 3 + 1] = y; fxPos[i * 3 + 2] = z;
      fxVel[i * 3] = vx; fxVel[i * 3 + 1] = vy; fxVel[i * 3 + 2] = vz;
    }
  }

  document.addEventListener('shine:paint', (e) => { baseColor.set(e.detail.color); scanMat.color.set(0xffb27a); scanT = 0; });
  document.addEventListener('shine:finish', (e) => {
    if (!FINISHES[e.detail.finish]) return;
    if (!overlays.length) { Object.assign(target, FINISHES[e.detail.finish]); return; }
    startFx(e.detail.finish);
  });

  /* Load the car. */
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(MODEL_URL, (gltf) => {
    const car = gltf.scene;
    /* Normalise: length along X, 4.7 units long, sitting on the floor. */
    let box = new THREE.Box3().setFromObject(car);
    let size = box.getSize(new THREE.Vector3());
    if (size.z > size.x) { car.rotation.y = Math.PI / 2; box = new THREE.Box3().setFromObject(car); size = box.getSize(new THREE.Vector3()); }
    const s = 4.7 / size.x;
    car.scale.setScalar(s);
    box = new THREE.Box3().setFromObject(car);
    const c = box.getCenter(new THREE.Vector3());
    car.position.set(-c.x, -box.min.y, -c.z);
    carRig.add(car);
    carRig.updateMatrixWorld(true);

    const seen = new Set();
    const paintMeshes = [];
    let headX = 0;
    car.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      const n = (m && m.name || '').toLowerCase();
      if (n.startsWith('paint')) paintMeshes.push(o);
      if (n.includes('headlight')) {
        const hb = new THREE.Box3().setFromObject(o);
        headX = carRig.worldToLocal(hb.getCenter(new THREE.Vector3())).x;
      }
      if (!m || seen.has(m)) return;
      seen.add(m);
      if (n.startsWith('paint 1')) {
        if (!m.isMeshPhysicalMaterial) {
          const p = new THREE.MeshPhysicalMaterial();
          THREE.MeshStandardMaterial.prototype.copy.call(p, m);
          o.material = p;
          paints.push(p);
        } else paints.push(m);
      }
      if (n.includes('headlight') || n.includes('brakelight') || n.includes('signallight')) lamps.push(m);
      if (n.includes('glass')) { m.envMapIntensity = 1.4; }
    });
    noseS = headX >= 0 ? 1 : -1;
    /* Overlay shells used to show treatments being applied. */
    paintMeshes.forEach((o) => {
      const ov = new THREE.Mesh(o.geometry, OVERLAY.ceramic);
      ov.position.copy(o.position); ov.quaternion.copy(o.quaternion); ov.scale.copy(o.scale);
      ov.visible = false;
      ov.renderOrder = 2;
      o.parent.add(ov);
      overlays.push(ov);
    });
    paints.forEach((p) => {
      p.iridescenceIOR = 1.5; p.iridescenceThicknessRange = [200, 600];
      p.color.copy(baseColor);
      Object.assign(p, { roughness: target.roughness, metalness: target.metalness, clearcoat: target.clearcoat, clearcoatRoughness: target.clearcoatRoughness });
    });
    lamps.forEach((m) => {
      const red = (m.name || '').toLowerCase().includes('brake');
      m.emissive = new THREE.Color(red ? 0xff1a1a : 0xffffff);
      m.emissiveIntensity = 0;
      m.toneMapped = false;
    });
    hero.classList.remove('no-3d');
    hero.classList.add('has-3d');
    t0 = performance.now();
    loop();
  }, undefined, (err) => {
    console.warn('[ShineCars 3D] model failed to load', err);
    hero.classList.add('no-3d');
  });

  function updateFx(dt) {
    if (!fx) return;
    const d = fx.d;
    fx.t += dt;
    let edge = null;
    const nose = noseS * HALF, tail = -noseS * HALF;
    const setA = (e) => { localA.set(new THREE.Vector3(noseS, 0, 0), -noseS * e); };
    const setB = (e) => { localB.set(new THREE.Vector3(-noseS, 0, 0), noseS * e); };
    if (fx.stage === 'A') {
      const p = Math.min(fx.t / d.a, 1);
      const e = nose + (tail - nose) * p;
      setA(e); setB(nose * 1.5);
      edge = e;
      if (p >= 1) {
        fx.t = 0;
        if (fx.name === 'wash') {
          fx.stage = 'B';
          Object.assign(target, FINISHES.wash);
          fxMat.color.set(0x9fd4ff); fxMat.size = 0.05; fxMat.blending = THREE.NormalBlending; fxMat.needsUpdate = true;
          scanMat.color.set(0x9fd4ff);
        } else {
          fx.stage = 'F';
          Object.assign(target, FINISHES[fx.name]);
        }
      }
    } else if (fx.stage === 'B') {
      const p = Math.min(fx.t / d.b, 1);
      const e = nose + (tail - nose) * p;
      setA(tail * 1.5); setB(e);
      edge = e;
      if (p >= 1) { fx.t = 0; fx.stage = 'F'; }
    } else if (fx.stage === 'F') {
      const keep = fx.name === 'dirty' ? 1.0 : 0.7;
      const p = Math.min(fx.t / keep, 1);
      const m = OVERLAY[d.overlay];
      m.opacity = m.userData.base * (1 - p);
      if (p >= 1) {
        overlays.forEach((o) => { o.visible = false; });
        m.opacity = m.userData.base;
        roll.visible = false;
        document.dispatchEvent(new CustomEvent('shine:fx-done', { detail: { finish: fx.name } }));
        fx = null;
        scanMat.opacity = 0;
        return;
      }
    }
    carRig.updateMatrixWorld();
    planeA.copy(localA).applyMatrix4(carRig.matrixWorld);
    planeB.copy(localB).applyMatrix4(carRig.matrixWorld);
    if (edge !== null) {
      scan.position.x = edge;
      scanMat.opacity = 0.4;
      roll.position.set(edge, 1.62, 0);
      rollCore.rotation.y += dt * 8;
      const mode = fx.stage === 'B' ? 'rain' : d.mode;
      emit(edge, mode === 'rain' ? 'water' : mode, mode === 'rain' ? 26 : mode === 'foam' ? 14 : 10);
    } else {
      scanMat.opacity *= 0.85;
    }
  }

  function updateParticles(dt) {
    for (let i = 0; i < FXN; i++) {
      const y = fxPos[i * 3 + 1];
      if (y < -10) continue;
      fxVel[i * 3 + 1] -= (fxVel[i * 3 + 1] < 0 ? 4 : 0.2) * dt;
      fxPos[i * 3] += fxVel[i * 3] * dt;
      fxPos[i * 3 + 1] += fxVel[i * 3 + 1] * dt;
      fxPos[i * 3 + 2] += fxVel[i * 3 + 2] * dt;
      const onBody = Math.abs(fxPos[i * 3 + 2]) < 0.85 && Math.abs(fxPos[i * 3]) < 2.1;
      const floorY = fxVel[i * 3 + 1] < 0 && onBody ? 0.95 : 0.05;
      if (fxPos[i * 3 + 1] < floorY || fxPos[i * 3 + 1] > 3.2) fxPos[i * 3 + 1] = -50;
    }
    fxGeo.attributes.position.needsUpdate = true;
  }

  /* Interaction. */
  let rotY = -0.7, velY = 0, dragging = false, lastX = 0, lastMove = 0;
  let px = 0, py = 0, tpx = 0, tpy = 0;
  stage.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; velY = 0;
    if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    tpx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    tpy = ((e.clientY - r.top) / r.height - 0.5) * 2;
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    rotY += dx * 0.008;
    velY = dx * 0.008;
    lastMove = performance.now();
  });
  const endDrag = () => { dragging = false; };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => { tpx = 0; tpy = 0; });

  /* Layout: on wide screens the car sits to the right of the headline. */
  let W = 1, H = 1, wide = true;
  function resize() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    wide = W > 760;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.setViewOffset(W, H, wide ? -W * 0.2 : 0, wide ? -H * 0.1 : -H * 0.02, W, H);
    camera.fov = wide ? 27 : 30;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let visible = true;
  new IntersectionObserver((ents) => { visible = ents[0].isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  let t0 = performance.now();
  const INTRO = reduceMotion ? 1 : 2600;
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const clock = new THREE.Clock();
  let running = false;
  function loop() {
    if (running || !hero.classList.contains('has-3d')) return;
    running = true;
    clock.getDelta();
    requestAnimationFrame(frame);
  }
  function frame() {
    if (!visible || document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const now = performance.now();
    const intro = ease(Math.min((now - t0) / INTRO, 1));
    const sp = Math.min(Math.max(window.scrollY / (hero.offsetHeight || 1), 0), 1);

    if (!dragging) {
      velY *= 0.94;
      rotY += velY;
      if (!reduceMotion && now - lastMove > 1200) rotY += dt * (fx ? 0.05 : 0.16);
    }
    carRig.rotation.y = rotY + sp * 1.2 + (1 - intro) * 1.8;

    px += (tpx - px) * 0.05;
    py += (tpy - py) * 0.05;
    const dist = (wide ? 12.6 : 9.4) + (1 - intro) * 7 - sp * 1.6;
    const ang = 0.62 + px * 0.12;
    camera.position.set(Math.sin(ang) * dist, 2.1 + py * 0.35 + sp * 2.0 + (1 - intro) * 1.5, Math.cos(ang) * dist);
    camera.lookAt(0, 0.6 - sp * 0.2, 0);

    const k = Math.min(dt * 5, 1);
    dust += (target.dust - dust) * k;
    want.copy(baseColor).lerp(dustColor, dust * 0.5);
    for (const p of paints) {
      p.roughness += (target.roughness - p.roughness) * k;
      p.metalness += (target.metalness - p.metalness) * k;
      p.clearcoat += (target.clearcoat - p.clearcoat) * k;
      p.clearcoatRoughness += (target.clearcoatRoughness - p.clearcoatRoughness) * k;
      p.iridescence += (target.iridescence - p.iridescence) * k;
      p.envMapIntensity += (target.env - p.envMapIntensity) * k;
      p.color.lerp(want, k);
    }

    /* Lamps flicker on during the intro. */
    const lit = intro > 0.55 ? 1 : (Math.sin(now * 0.05) > 0.4 ? 0.6 : 0.05);
    for (const m of lamps) m.emissiveIntensity = lit * 3;

    if (scanT >= 0 && !fx) {
      scanT += dt / 1.1;
      scan.position.x = noseS * (2.8 - scanT * 5.6);
      scanMat.opacity = Math.sin(Math.min(scanT, 1) * Math.PI) * 0.6;
      if (scanT >= 1) { scanT = -1; scanMat.opacity = 0; }
    }
    updateFx(dt);
    updateParticles(dt);

    ring.material.opacity = 0.5 + Math.sin(now * 0.002) * 0.2;
    dashes.rotation.y = now * 0.00015;
    const arr = pGeo.attributes.position.array;
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] += speed[i] * dt;
      if (arr[i * 3 + 1] > 5) arr[i * 3 + 1] = 0;
    }
    pGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }
}
