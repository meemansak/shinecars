/* ============================================================================
   ShineCars — assets/js/scene3d.js
   Interactive 3D studio car for the hero (Three.js r170, local copy).
   - Procedural car (no model file to download): glossy clear-coated paint,
     tinted glass, chrome rims, emissive head/tail lights.
   - Drag to spin (with inertia), idle turntable, mouse parallax, scroll dolly.
   - Paint colour + finish (ceramic / graphene / matte / before-wash) come
     from the configurator buttons via `shine:paint` / `shine:finish` events
     dispatched by main.js, with an orange "coating scan" sweep on change.
   - Renders only while the hero is on screen. Falls back to the hero photo
     when WebGL is not available (class .no-3d on .hero).
   ========================================================================== */
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const hero = document.querySelector('.hero');
const canvas = document.getElementById('car3d');
const stage = document.getElementById('heroStage');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

function buildCar() {
  const car = new THREE.Group();

  const paint = new THREE.MeshPhysicalMaterial({
    color: 0x0c0d10, metalness: 0.6, roughness: 0.22,
    clearcoat: 1, clearcoatRoughness: 0.03,
    iridescence: 0, iridescenceIOR: 1.6, envMapIntensity: 1.25
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x04060a, metalness: 0.3, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6
  });
  const trim = new THREE.MeshStandardMaterial({ color: 0x070809, metalness: 0.4, roughness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 1, roughness: 0.18 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0, roughness: 0.88 });
  const headLight = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const tailLight = new THREE.MeshBasicMaterial({ color: 0xff1a1a, toneMapped: false });
  const caliper = new THREE.MeshStandardMaterial({ color: 0xf45d12, metalness: 0.3, roughness: 0.4 });

  /* Lower body: side silhouette with wheel arches, extruded across the width. */
  const s = new THREE.Shape();
  s.moveTo(-2.12, 0.40);
  s.lineTo(-1.86, 0.40);
  s.absarc(-1.40, 0.40, 0.46, Math.PI, 0, true);
  s.lineTo(0.96, 0.40);
  s.absarc(1.42, 0.40, 0.46, Math.PI, 0, true);
  s.lineTo(2.12, 0.40);
  s.quadraticCurveTo(2.34, 0.44, 2.33, 0.64);
  s.quadraticCurveTo(2.30, 0.86, 2.0, 0.90);
  s.quadraticCurveTo(1.4, 0.98, 0.82, 1.02);
  s.lineTo(-1.62, 1.06);
  s.quadraticCurveTo(-2.12, 1.06, -2.26, 0.94);
  s.quadraticCurveTo(-2.34, 0.78, -2.30, 0.58);
  s.quadraticCurveTo(-2.27, 0.42, -2.12, 0.40);
  const bodyDepth = 1.62;
  const bodyGeo = new THREE.ExtrudeGeometry(s, {
    depth: bodyDepth, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.09,
    bevelSegments: 8, curveSegments: 40
  });
  bodyGeo.translate(0, 0, -bodyDepth / 2);
  const body = new THREE.Mesh(bodyGeo, paint);
  car.add(body);

  /* Greenhouse: tinted glass, narrower than the body for tumblehome. */
  const g = new THREE.Shape();
  g.moveTo(0.92, 1.0);
  g.quadraticCurveTo(0.55, 1.18, 0.18, 1.44);
  g.quadraticCurveTo(0.02, 1.53, -0.35, 1.53);
  g.lineTo(-0.95, 1.51);
  g.quadraticCurveTo(-1.42, 1.46, -1.86, 1.04);
  g.lineTo(0.92, 1.0);
  const cabinDepth = 1.26;
  const cabinGeo = new THREE.ExtrudeGeometry(g, {
    depth: cabinDepth, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.05,
    bevelSegments: 8, curveSegments: 32
  });
  cabinGeo.translate(0, 0, -cabinDepth / 2);
  car.add(new THREE.Mesh(cabinGeo, glass));

  /* Painted roof panel + B-pillars over the glass. */
  const r = new THREE.Shape();
  r.moveTo(0.12, 1.47);
  r.quadraticCurveTo(0.0, 1.555, -0.35, 1.56);
  r.lineTo(-0.98, 1.54);
  r.quadraticCurveTo(-1.18, 1.52, -1.3, 1.46);
  r.lineTo(0.12, 1.47);
  const roofDepth = 1.24;
  const roofGeo = new THREE.ExtrudeGeometry(r, {
    depth: roofDepth, bevelEnabled: true, bevelThickness: 0.17, bevelSize: 0.02, bevelSegments: 6, curveSegments: 24
  });
  roofGeo.translate(0, 0, -roofDepth / 2);
  car.add(new THREE.Mesh(roofGeo, paint));
  const pillarGeo = new THREE.BoxGeometry(0.09, 0.44, 1.6);
  const pillar = new THREE.Mesh(pillarGeo, paint);
  pillar.position.set(-0.42, 1.27, 0);
  car.add(pillar);

  /* Trim: side skirts, grille, diffuser, mirrors. */
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 2.02), trim);
  skirt.position.set(0.01, 0.43, 0);
  car.add(skirt);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.1), trim);
  grille.position.set(2.39, 0.6, 0);
  car.add(grille);
  const diff = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.4), trim);
  diff.position.set(-2.38, 0.5, 0);
  car.add(diff);
  [-1, 1].forEach((side) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.16), paint);
    m.position.set(0.62, 1.12, side * 0.98);
    car.add(m);
  });

  /* Lights. */
  [-1, 1].forEach((side) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.46), headLight);
    hl.position.set(2.27, 0.83, side * 0.6);
    hl.rotation.z = -0.25;
    car.add(hl);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.36), headLight);
    drl.position.set(2.33, 0.72, side * 0.64);
    car.add(drl);
  });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.86), tailLight);
  tail.position.set(-2.31, 0.9, 0);
  car.add(tail);

  /* Wheels. */
  const wheels = [];
  const tyreGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.27, 48);
  tyreGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.28, 48);
  rimGeo.rotateX(Math.PI / 2);
  const lipGeo = new THREE.TorusGeometry(0.255, 0.018, 10, 48);
  const spokeGeo = new THREE.BoxGeometry(0.42, 0.05, 0.03);
  const hubGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16);
  hubGeo.rotateX(Math.PI / 2);
  const calGeo = new THREE.BoxGeometry(0.12, 0.2, 0.06);
  const darkRim = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, metalness: 0.8, roughness: 0.35 });
  [[1.42, 1], [1.42, -1], [-1.40, 1], [-1.40, -1]].forEach(([x, side]) => {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(tyreGeo, rubber));
    w.add(new THREE.Mesh(rimGeo, darkRim));
    const face = new THREE.Group();
    face.position.z = 0.145;
    const lip = new THREE.Mesh(lipGeo, chrome);
    face.add(lip);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(spokeGeo, chrome);
      sp.rotation.z = (i / 5) * Math.PI;
      face.add(sp);
    }
    face.add(new THREE.Mesh(hubGeo, chrome));
    w.add(face);
    const cal = new THREE.Mesh(calGeo, caliper);
    cal.position.set(0.12, 0.1, 0.06);
    w.add(cal);
    w.position.set(x, 0.37, side * 0.86);
    if (side < 0) w.rotation.y = Math.PI;
    car.add(w);
    wheels.push(face);
  });

  return { car, paint, wheels, headLight, tailLight };
}

function init() {
  const isSmall = window.innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x08090b, 10, 24);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.95;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  /* Lighting: soft key + warm orange rim + cool fill. */
  scene.add(new THREE.HemisphereLight(0xffffff, 0x101010, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 8, 5);
  scene.add(key);
  const rim = new THREE.PointLight(0xff6a1f, 60, 14, 2);
  rim.position.set(-4.5, 2.2, -3);
  scene.add(rim);
  const fill = new THREE.PointLight(0x7fb0ff, 30, 14, 2);
  fill.position.set(4.5, 1.6, -4);
  scene.add(fill);

  /* Studio floor: dark disc, grid, orange glow, contact shadow, light rings. */
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(16, 64),
    new THREE.MeshStandardMaterial({ color: 0x0a0b0e, metalness: 0.35, roughness: 0.42 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const grid = new THREE.GridHelper(32, 64, 0x2a2d33, 0x16181c);
  grid.material.transparent = true;
  grid.material.opacity = 0.35;
  grid.position.y = 0.002;
  scene.add(grid);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(244,93,18,0.55)'], [0.35, 'rgba(244,93,18,0.14)'], [1, 'rgba(244,93,18,0)']]),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.004;
  scene.add(glow);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 3.2),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(0,0,0,0.95)'], [0.55, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0)']]),
      transparent: true, depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff6a1f, transparent: true, opacity: 0.7, toneMapped: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.08, 160), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.008;
  scene.add(ring);
  const dashGeo = new THREE.RingGeometry(3.3, 3.34, 160, 1, 0, Math.PI * 0.35);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const dashes = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.rotation.x = -Math.PI / 2;
    d.rotation.z = (i / 3) * Math.PI * 2;
    dashes.add(d);
  }
  dashes.position.y = 0.009;
  scene.add(dashes);

  /* The car. */
  const { car, paint, wheels, headLight } = buildCar();
  const carRig = new THREE.Group();
  carRig.add(shadow);
  carRig.add(car);
  scene.add(carRig);

  /* Coating "scan" sheet that sweeps over the car on finish change. */
  const scanMat = new THREE.MeshBasicMaterial({
    map: (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 4;
      const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, 'rgba(255,122,41,0)'); gr.addColorStop(0.5, 'rgba(255,170,90,1)'); gr.addColorStop(1, 'rgba(255,122,41,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 4);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })(),
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
  });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), scanMat);
  scan.rotation.y = Math.PI / 2;
  scan.position.y = 1.0;
  carRig.add(scan);
  let scanT = -1;

  /* Floating dust/sparkle particles. */
  const COUNT = isSmall ? 160 : 320;
  const pos = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 1] = Math.random() * 5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    speed[i] = 0.05 + Math.random() * 0.2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.045, map: radialTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,170,110,0.7)'], [1, 'rgba(255,120,40,0)']], 64),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8
  }));
  scene.add(pts);

  /* Finishes. */
  const FINISHES = {
    ceramic:  { roughness: 0.2, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0, dust: 0 },
    graphene: { roughness: 0.1, metalness: 0.75, clearcoat: 1, clearcoatRoughness: 0.01, iridescence: 0.45, dust: 0 },
    matte:    { roughness: 0.62, metalness: 0.3, clearcoat: 0.15, clearcoatRoughness: 0.6, iridescence: 0, dust: 0 },
    dull:     { roughness: 0.78, metalness: 0.15, clearcoat: 0, clearcoatRoughness: 1, iridescence: 0, dust: 1 }
  };
  const target = Object.assign({ color: new THREE.Color(0x0c0d10) }, FINISHES.ceramic);
  const baseColor = new THREE.Color(0x0c0d10);
  const dustColor = new THREE.Color(0x6b665c);
  let dust = 0;

  document.addEventListener('shine:paint', (e) => {
    baseColor.set(e.detail.color);
    scanT = 0;
  });
  document.addEventListener('shine:finish', (e) => {
    const f = FINISHES[e.detail.finish];
    if (!f) return;
    Object.assign(target, f);
    scanT = 0;
  });

  /* Interaction: drag to spin with inertia, pointer parallax. */
  let rotY = -0.65, velY = 0, dragging = false, lastX = 0, lastMove = 0;
  let px = 0, py = 0, tpx = 0, tpy = 0;
  stage.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; velY = 0;
    stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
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

  /* Layout. */
  let W = 1, H = 1, offsetX = 0;
  function resize() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const wide = W > 760;
    offsetX = wide ? -W * 0.2 : 0;
    camera.setViewOffset(W, H, offsetX, wide ? H * 0.09 : 0, W, H);
    camera.fov = wide ? 28 : 34;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  /* Visibility: render only when hero is on screen and tab is visible. */
  let visible = true;
  new IntersectionObserver((ents) => { visible = ents[0].isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  /* Intro dolly. */
  const t0 = performance.now();
  const INTRO = reduceMotion ? 1 : 2600;
  const ease = (t) => 1 - Math.pow(1 - t, 4);

  const clock = new THREE.Clock();
  let running = false;
  function loop() {
    if (running) return;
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

    /* Scroll progress through the hero (0 → 1). */
    const sp = Math.min(Math.max(window.scrollY / (hero.offsetHeight || 1), 0), 1);

    /* Car rotation: drag inertia, else gentle turntable. */
    if (!dragging) {
      velY *= 0.94;
      rotY += velY;
      if (!reduceMotion && now - lastMove > 1200) rotY += dt * 0.18;
    }
    carRig.rotation.y = rotY + sp * 1.4 + (1 - intro) * 1.6;

    /* Camera: intro dolly + pointer parallax + scroll lift. */
    px += (tpx - px) * 0.05;
    py += (tpy - py) * 0.05;
    const dist = (W > 760 ? 11.6 : 10.4) + (1 - intro) * 7 - sp * 1.6;
    const ang = 0.62 + px * 0.12;
    camera.position.set(Math.sin(ang) * dist, 1.9 + py * 0.35 + sp * 2.2 + (1 - intro) * 1.5, Math.cos(ang) * dist);
    camera.lookAt(0, 0.75 - sp * 0.2, 0);

    /* Paint + finish lerp. */
    const k = Math.min(dt * 4, 1);
    paint.roughness += (target.roughness - paint.roughness) * k;
    paint.metalness += (target.metalness - paint.metalness) * k;
    paint.clearcoat += (target.clearcoat - paint.clearcoat) * k;
    paint.clearcoatRoughness += (target.clearcoatRoughness - paint.clearcoatRoughness) * k;
    paint.iridescence += (target.iridescence - paint.iridescence) * k;
    dust += (target.dust - dust) * k;
    target.color.copy(baseColor).lerp(dustColor, dust * 0.45);
    paint.color.lerp(target.color, k);

    /* Head-lights flicker on during intro. */
    const on = intro > 0.55 ? 1 : (Math.sin(now * 0.05) > 0.4 ? 0.6 : 0.05);
    headLight.color.setScalar(on * 2.2);

    /* Coating scan sweep. */
    if (scanT >= 0) {
      scanT += dt / 1.3;
      scan.position.x = 2.7 - scanT * 5.4;
      scanMat.opacity = Math.sin(Math.min(scanT, 1) * Math.PI) * 0.55;
      if (scanT >= 1) { scanT = -1; scanMat.opacity = 0; }
    }

    /* Ambient motion. */
    ring.material.opacity = 0.5 + Math.sin(now * 0.002) * 0.2;
    dashes.rotation.y = now * 0.00015;
    const arr = pGeo.attributes.position.array;
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] += speed[i] * dt;
      if (arr[i * 3 + 1] > 5) arr[i * 3 + 1] = 0;
    }
    pGeo.attributes.position.needsUpdate = true;
    wheels.forEach((w) => { w.rotation.z += velY * 0.6; });

    renderer.render(scene, camera);
  }

  hero.classList.add('has-3d');
  loop();
}
