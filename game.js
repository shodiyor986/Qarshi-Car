/* Qarshi Car — Three.js asosidagi 3D brauzer o'yini
 * Yo'llar Google Maps skrinshotidagi Qarshi xaritasi asosida joylashtirilgan. */
(() => {
  'use strict';

  /* ===================== SOZLAMALAR ===================== */
  const SAVE_KEY = 'qarshi-car-save-v1';
  const MAP_CENTER = { x: 290, y: 380 };   // xaritadagi markaz (piksel)
  const MAP_SCALE = 5;                      // 1 piksel = 5 birlik (~metr)

  // Xaritadagi asosiy aylana yo'nalish (piksel koordinatalari)
  const RING_PX = [
    [278, 249], [348, 255], [357, 267], [367, 279], [370, 300], [383, 318], [401, 300], [426, 296],
    [433, 277], [458, 272], [464, 292], [508, 293], [513, 327], [513, 353], [471, 357], [461, 370],
    [441, 372], [424, 366], [402, 372], [380, 388], [358, 410], [342, 392], [334, 400], [336, 426],
    [322, 450], [300, 462], [290, 458], [271, 472], [250, 505], [226, 493], [211, 495], [205, 463],
    [215, 437], [232, 427], [222, 399], [165, 410], [136, 437], [117, 428], [119, 406], [101, 430],
    [83, 425], [84, 406], [105, 387], [119, 364], [130, 372], [150, 368], [178, 370], [208, 357],
    [201, 326], [211, 271], [217, 220], [212, 190], [228, 168], [276, 154], [279, 173], [276, 186],
    [283, 197], [296, 186], [310, 197]
  ];
  // Shahardan chiquvchi magistral (shimoli-sharq)
  const HIGHWAY_PX = [[357, 267], [400, 228], [440, 190], [480, 160], [520, 118], [560, 78], [600, 35]];
  const SALON_PX = [401, 300];              // avtosalon joylashgan nuqta

  const GRID_STEP = 240;                    // ko'chalar orasidagi masofa
  const GRID_MAX = 4;                       // ko'chalar soni (har tomonga)

  const CARS = [
    { id: 'matiz',  name: 'Matiz',    price: 0,      kmh: 120, accel: 7,  turn: 1.7, color: 0xf2f2f2 },
    { id: 'nexia',  name: 'Nexia 3',  price: 40000,  kmh: 145, accel: 8,  turn: 1.8, color: 0x2e6fd8 },
    { id: 'cobalt', name: 'Cobalt',   price: 120000, kmh: 160, accel: 9,  turn: 1.9, color: 0xc0392b },
    { id: 'gentra', name: 'Gentra',   price: 200000, kmh: 170, accel: 10, turn: 1.9, color: 0x2b2b2b },
    { id: 'malibu', name: 'Malibu',   price: 400000, kmh: 190, accel: 12, turn: 2.0, color: 0xd4af37 },
    { id: 'sport',  name: 'Sport GT', price: 800000, kmh: 230, accel: 15, turn: 2.1, color: 0xff5a00 }
  ];

  const JOB_INFO = {
    taxi:     { name: 'Taksi',          pickup: "Yo'lovchini oling (sariq belgi)", drop: 'Manzilga yetkazing (yashil belgi)', color1: 0xffd400 },
    delivery: { name: 'Yetkazib berish', pickup: "Posilkani oling (ko'k belgi)",    drop: 'Mijozga yetkazing (yashil belgi)',  color1: 0x2aa8ff }
  };
  const DROP_COLOR = 0x2ecc71;
  const TURQ = 0x2fb7ae;                    // o'zbek firuza rangi (gumbazlar uchun)
  const PALETTE = [0xe9dcc2, 0xd8c4a0, 0xf3efe4, 0xc9ae7e, 0xdfe7ea, 0xe6b98f, 0xbfd3da];

  /* ===================== YORDAMCHILAR ===================== */
  const el = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const toWorld = (px, py) => new THREE.Vector3((px - MAP_CENTER.x) * MAP_SCALE, 0, (py - MAP_CENTER.y) * MAP_SCALE);

  let toastTimer = null;
  function toast(msg) {
    const t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ===================== YO'L GEOMETRIYASI ===================== */
  const ringCurve = new THREE.CatmullRomCurve3(RING_PX.map(([x, y]) => toWorld(x, y)), true, 'centripetal');
  const ringSamples = ringCurve.getSpacedPoints(600);

  const hwCurve = new THREE.CatmullRomCurve3(HIGHWAY_PX.map(([x, y]) => toWorld(x, y)), false, 'centripetal');
  const hwSamples = hwCurve.getSpacedPoints(200);

  const roadSamples = ringSamples.concat(hwSamples);
  const SALON_POS = toWorld(SALON_PX[0], SALON_PX[1]).add(new THREE.Vector3(0, 0, 30));
  const CENTER = new THREE.Vector3(0, 0, 0);

  // Nuqta yo'l yaqinida-yo'qligini tekshiradi (aylana yo'l, magistral yoki to'r ko'cha)
  function nearRoad(x, z, m) {
    const m2 = m * m;
    for (const p of roadSamples) {
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < m2) return true;
    }
    if (Math.abs(z) <= 1000) {
      const k = clamp(Math.round(x / GRID_STEP), -GRID_MAX, GRID_MAX);
      if (Math.abs(x - k * GRID_STEP) < m) return true;
    }
    if (Math.abs(x) <= 1000) {
      const k = clamp(Math.round(z / GRID_STEP), -GRID_MAX, GRID_MAX);
      if (Math.abs(z - k * GRID_STEP) < m) return true;
    }
    return false;
  }

  function randomRoadPoint(from, minDist) {
    let p = null;
    for (let t = 0; t < 80; t++) {
      p = roadSamples[(Math.random() * roadSamples.length) | 0];
      if (!from || p.distanceTo(from) >= minDist) return p.clone();
    }
    return p.clone();
  }

  /* ===================== SAHNA ===================== */
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.top = '0';
  renderer.domElement.style.left = '0';
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfe3f2);
  scene.fog = new THREE.Fog(0xd8ead9, 500, 2600);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 6000);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb59a6a, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.position.set(400, 800, 300);
  scene.add(sun);

  // Yer (cho'l rangi)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(8000, 8000),
    new THREE.MeshLambertMaterial({ color: 0xd9c9a0 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Yo'l materiallari va yo'l yasovchi funksiya
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x4a4d54, side: THREE.DoubleSide });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5, side: THREE.DoubleSide });

  function ribbon(points, width, y, mat) {
    const pos = [], idx = [];
    const up = new THREE.Vector3(0, 1, 0);
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
      const dir = new THREE.Vector3().subVectors(b, a).normalize();
      const side = new THREE.Vector3().crossVectors(dir, up).normalize().multiplyScalar(width / 2);
      const p = points[i];
      pos.push(p.x + side.x, y, p.z + side.z, p.x - side.x, y, p.z - side.z);
      if (i < n - 1) {
        const k = i * 2;
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  // Aylana yo'l va magistral
  scene.add(ribbon(ringSamples, 14, 0.05, roadMat));
  scene.add(ribbon(ringSamples, 1, 0.08, lineMat));
  scene.add(ribbon(hwSamples, 18, 0.05, roadMat));
  scene.add(ribbon(hwSamples, 1, 0.08, lineMat));

  // To'r ko'chalar (shahar to'ri)
  for (let k = -GRID_MAX; k <= GRID_MAX; k++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 2000), roadMat);
    v.position.set(k * GRID_STEP, 0.02, 0);
    scene.add(v);
    const h = new THREE.Mesh(new THREE.BoxGeometry(2000, 0.1, 12), roadMat);
    h.position.set(0, 0.02, k * GRID_STEP);
    scene.add(h);
  }

  // Bog'lar
  const parks = [];
  const parkMat = new THREE.MeshLambertMaterial({ color: 0x7fb069 });
  for (let i = 0; i < 22; i++) {
    const x = rand(-1200, 1200), z = rand(-1000, 800), r = rand(35, 75);
    if (nearRoad(x, z, r + 8)) continue;
    parks.push({ x, z, r });
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 28), parkMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.04, z);
    scene.add(p);
  }
  const inPark = (x, z, m) => parks.some(p => Math.hypot(x - p.x, z - p.z) < p.r + m);
  const nearPoint = (x, z, p, m) => Math.hypot(x - p.x, z - p.z) < m;

  // Binolar (collider ro'yxati)
  const colliders = [];
  const matCache = {};
  const matOf = c => matCache[c] || (matCache[c] = new THREE.MeshLambertMaterial({ color: c }));
  const domeGeo = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);

  function addBuilding(x, z, w, d, h, color, dome) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matOf(color));
    b.position.set(x, h / 2, z);
    scene.add(b);
    if (dome) {
      const r = Math.min(w, d) * 0.4;
      const dm = new THREE.Mesh(domeGeo, matOf(TURQ));
      dm.scale.set(r, r * 0.8, r);
      dm.position.set(x, h, z);
      scene.add(dm);
    }
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  // Markaziy bino — firuza gumbazli masjid ko'rinishi
  addBuilding(0, 0, 60, 60, 16, 0xf3efe4, false);
  const bigDome = new THREE.Mesh(domeGeo, matOf(TURQ));
  bigDome.scale.set(22, 18, 22);
  bigDome.position.set(0, 16, 0);
  scene.add(bigDome);
  for (const [mx, mz] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) {
    const mn = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 40, 12), matOf(0xf3efe4));
    mn.position.set(mx, 20, mz);
    scene.add(mn);
    const top = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 8), matOf(TURQ));
    top.position.set(mx, 41, mz);
    scene.add(top);
  }

  // Avtosalon binosi
  const SALON_W = 36, SALON_D = 26, SALON_H = 12;
  addBuilding(SALON_POS.x, SALON_POS.z, SALON_W, SALON_D, SALON_H, 0xffffff, false);
  const signMat = new THREE.MeshBasicMaterial({
    map: textTexture('AVTOSALON', '#c0392b', '#ffffff'),
    side: THREE.DoubleSide
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(30, 7), signMat);
  sign.position.set(SALON_POS.x, SALON_H - 2, SALON_POS.z + SALON_D / 2 + 0.3);
  scene.add(sign);

  function textTexture(text, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = fg;
    g.font = 'bold 74px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 68);
    return new THREE.CanvasTexture(c);
  }

  // Shahar binolari (yo'l va bog'lardan tashqarida)
  let built = 0;
  for (let t = 0; t < 5000 && built < 420; t++) {
    const x = rand(-1400, 1400), z = rand(-1200, 900);
    const w = rand(16, 36), d = rand(16, 36), h = rand(10, 65);
    const half = Math.max(w, d) / 2;
    if (nearRoad(x, z, half + 10)) continue;
    if (inPark(x, z, half)) continue;
    if (nearPoint(x, z, SALON_POS, 60) || nearPoint(x, z, CENTER, 80)) continue;
    addBuilding(x, z, w, d, h, pick(PALETTE), Math.random() < 0.12);
    built++;
  }

  // Daraxtlar
  const trunkGeo = new THREE.CylinderGeometry(0.4, 0.5, 3, 6);
  const canopyGeo = new THREE.SphereGeometry(3.2, 8, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x3f8f4a });
  let planted = 0;
  for (let t = 0; t < 2500 && planted < 260; t++) {
    const x = rand(-1400, 1400), z = rand(-1200, 900);
    if (nearRoad(x, z, 9)) continue;
    if (colliders.some(c => x > c.minX - 3 && x < c.maxX + 3 && z > c.minZ - 3 && z < c.maxZ + 3)) continue;
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.5;
    const canopy = new THREE.Mesh(canopyGeo, leafMat);
    canopy.position.y = 4.6;
    canopy.scale.setScalar(rand(0.8, 1.3));
    g.add(trunk, canopy);
    g.position.set(x, 0, z);
    scene.add(g);
    planted++;
  }

  /* ===================== MASHINA ===================== */
  const car = { x: 0, z: 0, h: 0, v: 0, steer: 0 };   // x,z pozitsiya; h yo'nalish; v tezlik (m/s)
  const CAR_R = 1.8;
  let carMesh = null;
  let wheels = [];
  let lastCrashToast = 0;

  function buildCar(spec) {
    const g = new THREE.Group();
    const paint = new THREE.MeshLambertMaterial({ color: spec.color });
    const glass = new THREE.MeshLambertMaterial({ color: 0x1b2630 });
    const black = new THREE.MeshLambertMaterial({ color: 0x151515 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 4.2), paint);
    body.position.y = 0.75;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 2.2), glass);
    cabin.position.set(0, 1.5, -0.2);
    g.add(body, cabin);

    const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 14);
    wGeo.rotateZ(Math.PI / 2);
    wheels = [];
    for (const [x, z] of [[-1, 1.35], [1, 1.35], [-1, -1.35], [1, -1.35]]) {
      const w = new THREE.Mesh(wGeo, black);
      w.position.set(x, 0.42, z);
      g.add(w);
      wheels.push(w);
    }

    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8 });
    for (const x of [-0.6, 0.6]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.1), lampMat);
      l.position.set(x, 0.8, 2.12);
      g.add(l);
    }
    return g;
  }

  const currentSpec = () => CARS.find(c => c.id === save.current) || CARS[0];

  function setCarMesh() {
    if (carMesh) scene.remove(carMesh);
    carMesh = buildCar(currentSpec());
    scene.add(carMesh);
  }

  function placeCarAt(p, q) {
    car.x = p.x;
    car.z = p.z;
    car.h = Math.atan2(q.x - p.x, q.z - p.z);
    car.v = 0;
    car.steer = 0;
  }

  function respawn() {
    let best = 0, bd = Infinity;
    for (let i = 0; i < roadSamples.length; i++) {
      const p = roadSamples[i];
      const d = (p.x - car.x) ** 2 + (p.z - car.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const nxt = roadSamples[Math.min(best + 1, roadSamples.length - 1)];
    placeCarAt(roadSamples[best], nxt);
    toast("Mashina yo'lga qaytarildi");
  }

  // Boshqaruv tugmalari
  const keys = {};
  const held = (...names) => names.some(n => keys[n]);

  function updateCar(dt) {
    const spec = currentSpec();
    const maxV = spec.kmh / 3.6;                 // km/h -> m/s

    const gas = held('w', 'arrowup');
    const brake = held('s', 'arrowdown');
    const left = held('a', 'arrowleft');
    const right = held('d', 'arrowright');
    const hb = held(' ');

    const steerIn = (left ? 1 : 0) - (right ? 1 : 0);
    car.steer += (steerIn * 0.6 - car.steer) * Math.min(1, dt * 8);

    if (gas) car.v += spec.accel * Math.max(0.05, 1 - Math.max(car.v, 0) / maxV) * dt;
    if (brake) {
      if (car.v > 0.5) car.v -= 30 * dt;         // tormoz
      else car.v -= 6 * dt;                      // orqaga yurish
    }
    if (!gas && !brake) car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 3 * dt); // dumalanish
    if (hb) car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 25 * dt);          // qo'l tormozi
    car.v = clamp(car.v, -maxV * 0.35, maxV);

    // Burilish (tezlikka bog'liq)
    const sf = clamp(car.v / 8, -1, 1);
    car.h += car.steer * sf * spec.turn * (hb ? 1.4 : 1) * dt;

    car.x += Math.sin(car.h) * car.v * dt;
    car.z += Math.cos(car.h) * car.v * dt;

    resolveCollisions();
    car.x = clamp(car.x, -3000, 3000);
    car.z = clamp(car.z, -3000, 3000);
  }

  function resolveCollisions() {
    for (const b of colliders) {
      const cx = clamp(car.x, b.minX, b.maxX);
      const cz = clamp(car.z, b.minZ, b.maxZ);
      const dx = car.x - cx, dz = car.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= CAR_R * CAR_R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (CAR_R - d) / d;
      car.x += dx * push;
      car.z += dz * push;
      if (Math.abs(car.v) > 6) {
        car.v *= -0.25;
        const now = performance.now();
        if (now - lastCrashToast > 1500) {
          lastCrashToast = now;
          toast("To'qnashuv!");
        }
      } else {
        car.v *= 0.7;
      }
    }
  }

  /* ===================== ISHLAR (JOBS) ===================== */
  let job = null;          // {type, from, to, stage, dist, reward, timeLimit, timeLeft}
  let jobTimer = 1.5;
  let marker = null;

  function makeMarker(color) {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 60, 12, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false })
    );
    beam.position.y = 30;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6, 9, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.3;
    g.add(beam, ring);
    g.userData.ring = ring;
    return g;
  }

  function setMarker(pos, color) {
    if (marker) scene.remove(marker);
    marker = makeMarker(color);
    marker.position.copy(pos);
    scene.add(marker);
  }

  function clearMarker() {
    if (marker) {
      scene.remove(marker);
      marker = null;
    }
  }

  function spawnJob() {
    const type = Math.random() < 0.5 ? 'taxi' : 'delivery';
    const carPos = new THREE.Vector3(car.x, 0, car.z);
    const from = randomRoadPoint(carPos, 150);
    const to = randomRoadPoint(from, 250);
    const dist = from.distanceTo(to);
    const j = { type, from, to, stage: 0, dist, reward: 0, timeLimit: 0, timeLeft: 0 };
    if (type === 'taxi') {
      j.reward = Math.round(dist * 25 / 100) * 100;
    } else {
      j.timeLimit = Math.round(40 + dist / 8);
      j.timeLeft = j.timeLimit;
      j.reward = Math.round(dist * 18 / 100) * 100;
    }
    job = j;
    setMarker(from, JOB_INFO[type].color1);
    toast(`Yangi ish: ${JOB_INFO[type].name}`);
  }

  function completeJob() {
    let reward = job.reward;
    if (job.type === 'delivery') reward += Math.round(job.timeLeft) * 60; // tezlik bonusi
    save.money += reward;
    persist();
    toast(`Ish bajarildi! +${fmt(reward)} so'm`);
    clearMarker();
    job = null;
    jobTimer = 2;
  }

  function failJob(msg) {
    toast(msg);
    clearMarker();
    job = null;
    jobTimer = 2;
  }

  function cancelJob() {
    if (!job) return;
    toast('Ish bekor qilindi');
    clearMarker();
    job = null;
    jobTimer = 2;
  }

  function updateJob(dt) {
    if (!job) {
      jobTimer -= dt;
      if (jobTimer <= 0) spawnJob();
      return;
    }

    if (job.timeLimit) {
      job.timeLeft -= dt;
      if (job.timeLeft <= 0) {
        failJob('Vaqt tugadi! Ish muvaffaqiyatsiz');
        return;
      }
    }

    if (marker) {
      const s = 1 + 0.12 * Math.sin(performance.now() / 180);
      marker.userData.ring.scale.set(s, s, s);
    }

    const target = job.stage === 0 ? job.from : job.to;
    const d = Math.hypot(target.x - car.x, target.z - car.z);
    if (d < 14) {
      if (job.stage === 0) {
        if (Math.abs(car.v) > 14) {
          const now = performance.now();
          if (!job.hintAt || now - job.hintAt > 2000) {
            job.hintAt = now;
            toast("Sekinroq yuring va to'xtang");
          }
          return;
        }
        job.stage = 1;
        setMarker(job.to, DROP_COLOR);
        toast(job.type === 'taxi' ? "Yo'lovchi o'tirdi! Manzilga boring" : 'Posilka olindi! Tez yetkazing');
      } else {
        completeJob();
      }
    }
  }

  /* ===================== AVTOSALON ===================== */
  let shopOpen = false;
  const nearSalon = () => Math.hypot(SALON_POS.x - car.x, SALON_POS.z - car.z) < 32;

  function renderShop() {
    el('shopMoney').textContent = fmt(save.money);
    const list = el('carList');
    list.innerHTML = '';
    for (const c of CARS) {
      const owned = save.owned.includes(c.id);
      const selected = save.current === c.id;

      const card = document.createElement('div');
      card.className = 'carCard';

      const sw = document.createElement('div');
      sw.className = 'swatch';
      sw.style.background = hex(c.color);

      const info = document.createElement('div');
      info.className = 'info';
      info.innerHTML =
        `<b>${c.name}</b>` +
        `<small>Tezlik: ${c.kmh} km/h · Tezlanish: ${c.accel}</small>` +
        `<small>Narx: ${c.price ? fmt(c.price) + " so'm" : 'Bepul'}</small>`;

      const btn = document.createElement('button');
      if (selected) {
        btn.textContent = 'Tanlangan';
        btn.disabled = true;
      } else if (owned) {
        btn.textContent = 'Tanlash';
        btn.onclick = () => selectCar(c.id);
      } else {
        btn.textContent = 'Sotib olish';
        btn.disabled = save.money < c.price;
        btn.onclick = () => buyCar(c.id);
      }

      card.append(sw, info, btn);
      list.appendChild(card);
    }
  }

  function openShop() {
    shopOpen = true;
    renderShop();
    el('shop').classList.remove('hidden');
  }

  function closeShop() {
    shopOpen = false;
    el('shop').classList.add('hidden');
  }

  function buyCar(id) {
    const c = CARS.find(x => x.id === id);
    if (save.money < c.price) {
      toast("Mablag' yetarli emas");
      return;
    }
    save.money -= c.price;
    save.owned.push(id);
    save.current = id;
    setCarMesh();
    persist();
    renderShop();
    toast(`${c.name} sotib olindi!`);
  }

  function selectCar(id) {
    save.current = id;
    setCarMesh();
    persist();
    renderShop();
    toast(`${currentSpec().name} tanlandi`);
  }

  /* ===================== SAQLASH ===================== */
  let save = { money: 5000, owned: ['matiz'], current: 'matiz' };

  function loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && typeof s === 'object') save = Object.assign(save, s);
    } catch (e) { /* saqlangan ma'lumot yo'q */ }
    if (!Array.isArray(save.owned) || !save.owned.includes('matiz')) save.owned = ['matiz'];
  }

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) { /* brauzer saqlashga ruxsat bermasa, o'tkazib yuboriladi */ }
  }

  /* ===================== XARITA (MINIMAP) ===================== */
  const mmCanvas = el('minimap');
  const mm = mmCanvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = 200;
  base.height = 200;
  const bctx = base.getContext('2d');

  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const p of roadSamples) {
    bx0 = Math.min(bx0, p.x); bx1 = Math.max(bx1, p.x);
    bz0 = Math.min(bz0, p.z); bz1 = Math.max(bz1, p.z);
  }
  const PAD = 10;
  const mmScale = Math.min((200 - 2 * PAD) / (bx1 - bx0), (200 - 2 * PAD) / (bz1 - bz0));
  const toMM = (x, z) => [PAD + (x - bx0) * mmScale, PAD + (z - bz0) * mmScale];

  function strokePath(pts, color, w) {
    bctx.strokeStyle = color;
    bctx.lineWidth = w;
    bctx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = toMM(p.x, p.z);
      if (i) bctx.lineTo(x, y);
      else bctx.moveTo(x, y);
    });
    bctx.stroke();
  }

  bctx.fillStyle = '#22303b';
  bctx.fillRect(0, 0, 200, 200);
  strokePath(ringSamples, '#8a929c', 3);
  strokePath(hwSamples, '#8a929c', 3);
  {
    const [sx, sy] = toMM(SALON_POS.x, SALON_POS.z);
    bctx.fillStyle = '#e74c3c';
    bctx.fillRect(sx - 4, sy - 4, 8, 8);
  }

  function drawMinimap() {
    mm.clearRect(0, 0, 200, 200);
    mm.drawImage(base, 0, 0);

    if (job) {
      const t = job.stage === 0 ? job.from : job.to;
      const [x, y] = toMM(t.x, t.z);
      mm.fillStyle = hex(job.stage === 0 ? JOB_INFO[job.type].color1 : DROP_COLOR);
      mm.beginPath();
      mm.arc(x, y, 5, 0, Math.PI * 2);
      mm.fill();
    }

    // Mashina — uchburchak (oldinga qaragan)
    const [cx, cy] = toMM(car.x, car.z);
    const dx = Math.sin(car.h), dz = Math.cos(car.h);
    mm.fillStyle = '#ffffff';
    mm.beginPath();
    mm.moveTo(cx + dx * 7, cy + dz * 7);
    mm.lineTo(cx - dx * 4 - dz * 4, cy - dz * 4 + dx * 4);
    mm.lineTo(cx - dx * 4 + dz * 4, cy - dz * 4 - dx * 4);
    mm.closePath();
    mm.fill();
  }

  /* ===================== HUD VA SAHNA ===================== */
  function updateHUD() {
    el('money').textContent = fmt(save.money);
    el('carName').textContent = currentSpec().name;
    el('speedVal').textContent = Math.round(Math.abs(car.v) * 3.6);

    if (job) {
      const info = JOB_INFO[job.type];
      const target = job.stage === 0 ? job.from : job.to;
      const d = Math.round(Math.hypot(target.x - car.x, target.z - car.z));
      el('jobName').textContent = info.name;
      el('jobDesc').textContent = job.stage === 0 ? info.pickup : info.drop;
      let text = `Masofa: ${d} m · Mukofot: ${fmt(job.reward)} so'm`;
      if (job.timeLimit) text += ` · Vaqt: ${Math.ceil(job.timeLeft)} s`;
      el('jobInfo').textContent = text;
    } else {
      el('jobName').textContent = "yo'q";
      el('jobDesc').textContent = 'Yangi ish qidirilmoqda...';
      el('jobInfo').textContent = '';
    }

    el('prompt').style.display = (nearSalon() && !shopOpen) ? 'block' : 'none';
  }

  const camPos = new THREE.Vector3();
  function updateScene(dt) {
    carMesh.position.set(car.x, 0, car.z);
    carMesh.rotation.y = car.h;
    for (const w of wheels) w.rotation.x += car.v * dt / 0.42;

    const fwd = new THREE.Vector3(Math.sin(car.h), 0, Math.cos(car.h));
    camPos.set(car.x, 5.5, car.z).addScaledVector(fwd, -11);
    camera.position.lerp(camPos, 1 - Math.exp(-6 * dt));
    camera.lookAt(car.x + fwd.x * 4, 1.5, car.z + fwd.z * 4);
  }

  /* ===================== KIRITISH ===================== */
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys[k] = true;
    if (e.repeat) return;

    if (k === 'e') {
      if (!shopOpen && nearSalon()) openShop();
    } else if (k === 'escape') {
      if (shopOpen) closeShop();
    } else if (!shopOpen) {
      if (k === 'x') cancelJob();
      else if (k === 'r') respawn();
    }
  });

  addEventListener('keyup', e => {
    keys[e.key.toLowerCase()] = false;
  });

  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
  });

  el('closeShop').onclick = closeShop;

  addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ===================== ISHGA TUSHIRISH ===================== */
  let lastT = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (!shopOpen) {
      updateCar(dt);
      updateJob(dt);
    }
    updateScene(dt);
    updateHUD();
    drawMinimap();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  loadSave();
  placeCarAt(ringSamples[0], ringSamples[1]);
  setCarMesh();
  camera.position.set(car.x, 5.5, car.z - 11);
  setTimeout(() => toast("Xush kelibsiz! W — gaz, A/D — burilish, E — avtosalon"), 500);
  requestAnimationFrame(loop);
})();
