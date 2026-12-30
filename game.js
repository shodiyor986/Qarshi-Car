// ============================================================
//  QARSHI CAR — game.js (TO‘LIQ)
//  Xarita: taxminan 11.6 km (X) x 11.6 km (Z), 1 birlik = 1 metr
//  Uch fayl: index.html + game.js (shu fayl) yetarli.
//  (index.html: importmap + <script type="module" src="./game.js">)
// ============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

// ============================================================
// 1. XARITA KONFIGURATSIYASI (qarshi_map_config.js bilan bir xil)
// ============================================================
const MAP = {
  width: 11600, depth: 11600, halfW: 5800, halfD: 5800,
  outerColor: 0x0f9fe0,
  cityColor: 0xf2ead8,
  greenColor: 0xd7f0cf,
  sidewalkColor: 0xc7bfae,
  roadColor: 0x4b4b50,
  mainRoadColor: 0x404046,
  markingColor: 0xf5f5f5,
  padColor: 0x8f8f95
};

// Qarshi markazi va atrofidagi tuman/qishloqlar uchun kengaytirilgan hudud.
const CITY_POLYGON = [
  [-4100, -5200], [-1800, -5700], [1200, -5600], [3900, -5000],
  [5500, -3000], [5700, -500], [5400, 2300], [4100, 4700],
  [1600, 5600], [-1300, 5700], [-3900, 4900], [-5500, 2500],
  [-5700, -700], [-5200, -3600]
];

const GREEN_ZONES = [
  [[-442, -1258], [0, -1394], [78, -782], [-364, -680]],
  [[780, -1122], [923, -680], [975, 170], [910, 748], [780, 510], [754, -340]],
  [[520, -1581], [728, -1394], [754, -1156], [572, -1258]],
  [[260, 1020], [650, 952], [754, 1224], [572, 1428], [312, 1428]]
];

const STREETS = {
  vertical: [
    { x: -540, width: 10 }, { x: -380, width: 10 }, { x: -220, width: 14 },
    { x:  -80, width: 20, main: true },
    { x:   80, width: 10 }, { x:  240, width: 14 }, { x:  400, width: 10 },
    { x:  560, width: 14 }, { x:  720, width: 10 }, { x:  880, width: 10 }
  ],
  horizontal: [
    { z: -1480, width: 10 }, { z: -1260, width: 10 }, { z: -1040, width: 14 },
    { z:  -820, width: 10 }, { z:  -600, width: 10 }, { z:  -380, width: 14 },
    { z:  -160, width: 10 }, { z:    60, width: 20, main: true },
    { z:   280, width: 10 }, { z:   500, width: 14 }, { z:   720, width: 10 },
    { z:   940, width: 10 }, { z:  1160, width: 14 }, { z:  1380, width: 10 }
  ]
};

const POIS = [
  { id: 'showroom',       type: 'showroom',  x:   30, z:  420, radius: 55, name: 'Avtosalon' },
  { id: 'gas_n',          type: 'gas',       x:  -34, z: -562, radius: 26 },
  { id: 'gas_s',          type: 'gas',       x:  -34, z: 1198, radius: 26 },
  { id: 'gas_e',          type: 'gas',       x:  597, z:  100, radius: 26 },
  { id: 'gas_w',          type: 'gas',       x: -575, z:  100, radius: 26 },
  { id: 'taxi_center',    type: 'taxi',      x:  272, z:   95, radius: 22 },
  { id: 'delivery_depot', type: 'delivery',  x:  440, z: 1000, radius: 26 }
];

const SPAWN = { x: -80, z: 1200, heading: Math.PI };
const VIEW = { cameraFar: 2800, fogNear: 300, fogFar: 2200 };

// Qo'shimcha avtosalonlar (biri milliy, biri elektr)
const SALON_SPOTS = [
  { x: 30,  z: 420, type: 'national', name: 'MILLIY AVTOSALON' },
  { x: 560, z: 720, type: 'electric', name: 'ELEKTR AVTOSALON' }
];

// ============================================================
// 2. 3D MODELLAR (o‘zgartirilmagan manbalar)
// ============================================================
const gltfLoader = new GLTFLoader();

// Avtomobil GLB manbalari ataylab olib tashlangan: barcha mashinalar o'zimizning geometriyamiz.

const WORLD_GLB = {
  houseA: 'https://screenrove.com/assets/files/kenney-city-kit-commercial/building-i-city-kit-commercial-kenney.glb',
  houseB: 'https://screenrove.com/assets/files/kenney-city-kit-commercial/building-a-city-kit-commercial-kenney.glb',
  tree: 'https://3d.verdagris.com/assets/tree-default/model.glb',
  streetLamp: 'https://polyfork.dev/cdn/street-lamp-b4fa26.glb',
  gasPump: 'https://polyfork.dev/cdn/gas-pump-5014a8.glb',
  roadSign: 'https://polyfork.dev/cdn/road-sign-post-e35b18.glb',
  pedestrian: 'https://polyfork.dev/cdn/man-walking-998a07.glb'
};

const glbCache = new Map();
function loadGLB(url) {
  if (!url) return Promise.resolve(null);
  if (!glbCache.has(url)) {
    const load=gltfLoader.loadAsync(url).catch(err=>{console.warn('GLB yuklanmadi:',url,err);return null;});
    const timeout=new Promise(resolve=>setTimeout(()=>{console.warn('GLB kechikdi, zaxira model ishlatiladi:',url);resolve(null);},7000));
    glbCache.set(url,Promise.race([load,timeout]));
  }
  return glbCache.get(url);
}

// ============================================================
// 3. AVTOMOBILLAR RO‘YXATI (o‘zgartirilmagan)
// ============================================================
const VEHICLES = [
  { id:'damas_petrol', name:'Damas (Benzin)', price:0, max:105, acc:18, color:0xe8e8e8, fuel:'petrol', salon:'national', modelKey:'van' },
  { id:'matiz_petrol', name:'Matiz (Benzin)', price:18000, max:125, acc:22, color:0x40a4db, fuel:'petrol', salon:'national', modelKey:'hatch' },
  { id:'nexia_petrol', name:'Nexia 3 (Benzin)', price:42000, max:155, acc:26, color:0x263f70, fuel:'petrol', salon:'national', modelKey:'sedan' },
  { id:'lacetti_petrol', name:'Lacetti (Benzin)', price:65000, max:165, acc:28, color:0x25282d, fuel:'petrol', salon:'national', modelKey:'sedan' },
  { id:'damas_methane', name:'Damas (Metan)', price:0, max:95, acc:16, color:0xc0c0c0, fuel:'methane', salon:'national', modelKey:'van' },
  { id:'matiz_methane', name:'Matiz (Metan)', price:13000, max:115, acc:20, color:0x40a4db, fuel:'methane', salon:'national', modelKey:'hatch' },
  { id:'nexia_methane', name:'Nexia 3 (Metan)', price:37000, max:145, acc:24, color:0x263f70, fuel:'methane', salon:'national', modelKey:'sedan' },
  { id:'leaf', name:'Nissan Leaf (Elektr)', price:120000, max:150, acc:28, color:0x2e8b57, fuel:'electric', salon:'electric', modelKey:'hatch' },
  { id:'prius', name:'Toyota Prius (Gibrid)', price:95000, max:160, acc:26, color:0xb0b0b0, fuel:'hybrid', salon:'electric', modelKey:'sedan' },
  { id:'byd_seal', name:'BYD Seal (Elektr)', price:220000, max:180, acc:35, color:0x1a1a2e, fuel:'electric', salon:'electric', modelKey:'sedan' },
  { id:'tesla_model3', name:'Tesla Model 3 (Elektr)', price:250000, max:200, acc:40, color:0xffffff, fuel:'electric', salon:'electric', modelKey:'sedan' }
];

function fuelName(f) {
  return f === 'petrol' ? 'Benzin' : f === 'methane' ? 'Metan' : f === 'electric' ? 'Elektr' : 'Gibrid';
}

// ============================================================
// 4. GLOBAL HOLAT
// ============================================================
let renderer, scene, camera, clock;
let wetReflectionTarget = null, wetReflectionCamera = null, wetReflectionMatrix = new THREE.Matrix4();
let wetRoadMeshes = [], wetReflectionMaterials = [], wetFrame = 0;
let carCubeTarget = null, carCubeCamera = null, carCubeFrame = 0;
let rainLines = null, rainPositions = null, rainVelocities = [];
let carBeamMeshes = [];
let sun, moon, ambient;
let skyMesh, skyMat, sunDisc, moonDisc;
let seaMesh, cityMat;
let carGroup, carLights = [];
let avatar = null;
let snowSystem = null, snowVel = null, snowCount = 0;
let rocketGeo, rocketMat;
const rockets = [];
const explosions = [];
let clouds = [];
let cloudMaterial = null;
let boats = [];
let npcCars = [];
let peds = [];
let bicycles = [];
let mixers = [];
let houseWindowInst = null;
let houseWindowsOn = false;
let audioCtx = null;
let audioMaster = null;
let audioStarted = false;
let lastCrackerAt = 0;
let localStreetLights = [];
let lastNearbyLightUpdate = 0;
let trafficLampInst = null;
let trafficPoles = [];
let intersections = [];
let roadRuns = [];
let roadIndex = null;
let houseHash = null;
let salons = [], stations = [], jobPOIs = [], gasPumpSpots = [];
let minimapBase = null;
let minimapCanvas = null, minimapCtx = null;
let moneyEl = null, speedoEl = null, fpsEl = null, drawEl = null;
let extraLine1 = null, extraLine2 = null;
let hintEl = null, toastEl = null, salonMenuEl = null;
let lampGlowMat = null, lampGlowPositions = [];
let toastTimer = 0;
let gameTime = 9 * 3600;
let simTime = 0;
let drawCalls = 0;
let fpsAcc = 0, fpsFrames = 0;
let lastSaveTime = 0;
const TIME_SCALE = 144; // 1 real soniya = 144 o‘yin soniyasi

const state = {
  inCar: true,
  money: 25000,
  owned: new Set(['damas_petrol']),
  vehicleId: 'damas_petrol',
  vehicleDef: VEHICLES[0],
  fuel: 100,
  speed: 0,
  yaw: SPAWN.heading,
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  cameraMode: 'third',
  menuOpen: false,
  activeSalon: null,
  job: null,
  winter: false,
  newYear: false,
  nightF: 0,
  dayF: 1
};

const orbit = { yaw: 0, pitch: 0.3, dist: 9.5 };
const keys = Object.create(null);
const pressed = new Set();
const camLook = new THREE.Vector3(SPAWN.x, 1.5, SPAWN.z - 10);

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const tmpPos = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const sunDir = new THREE.Vector3(0.5, 1, 0.3).normalize();

const SAVE_KEY = 'qarshi_car_save_v3';

// ============================================================
// 5. YORDAMCHI FUNKSIYALAR
// ============================================================
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function hashRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function fmtMoney(n) {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function startCityAudio() {
  if (audioStarted) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  audioMaster = audioCtx.createGain();
  audioMaster.gain.value = 0.24;
  audioMaster.connect(audioCtx.destination);
  const engine = audioCtx.createOscillator();
  const engineGain = audioCtx.createGain();
  engine.type = 'sawtooth';
  engine.frequency.value = 54;
  engineGain.gain.value = 0.018;
  const ambientOsc = audioCtx.createOscillator();
  const ambientGain = audioCtx.createGain();
  ambientOsc.type = 'sine';
  ambientOsc.frequency.value = 92;
  ambientGain.gain.value = 0.006;
  ambientOsc.connect(ambientGain).connect(audioMaster);
  ambientOsc.start();
  engine.connect(engineGain).connect(audioMaster);
  engine.start();
  audioStarted = true;
  const tick = () => {
    if (!audioCtx || audioCtx.state === 'closed') return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (state.nightF > 0.55 && simTime - lastCrackerAt > 5.5 + Math.random() * 7) {
      lastCrackerAt = simTime;
      playCrackerSound();
    }
    setTimeout(tick, 900);
  };
  tick();
}

function playCrackerSound() {
  if (!audioCtx || !audioMaster) return;
  const length = Math.floor(audioCtx.sampleRate * 0.22);
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 5);
  const src = audioCtx.createBufferSource();
  const gain = audioCtx.createGain();
  gain.gain.value = 0.8;
  src.buffer = buffer;
  src.connect(gain).connect(audioMaster);
  src.start();
}

function forwardVec(yaw, out = new THREE.Vector3()) {
  return out.set(Math.sin(yaw), 0, Math.cos(yaw));
}

function pointInPolygon(x, z, poly = CITY_POLYGON) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    const hit = ((zi > z) !== (zj > z)) &&
      (x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cz = az + dz * t;
  return { d: Math.hypot(px - cx, pz - cz), x: cx, z: cz };
}

function distToPolygonEdge(x, z) {
  let best = Infinity;
  for (let i = 0, j = CITY_POLYGON.length - 1; i < CITY_POLYGON.length; j = i++) {
    const [ax, az] = CITY_POLYGON[j], [bx, bz] = CITY_POLYGON[i];
    const r = distToSegment(x, z, ax, az, bx, bz);
    if (r.d < best) best = r.d;
  }
  return best;
}

function insideWithMargin(x, z, margin = 0) {
  return pointInPolygon(x, z) && distToPolygonEdge(x, z) >= margin;
}

function closestBoundary(x, z) {
  let best = null;
  for (let i = 0, j = CITY_POLYGON.length - 1; i < CITY_POLYGON.length; j = i++) {
    const [ax, az] = CITY_POLYGON[j], [bx, bz] = CITY_POLYGON[i];
    const r = distToSegment(x, z, ax, az, bx, bz);
    if (!best || r.d < best.d) {
      let nx = -(bz - az), nz = (bx - ax);
      const l = Math.hypot(nx, nz) || 1;
      nx /= l; nz /= l;
      best = { d: r.d, x: r.x, z: r.z, nx, nz };
    }
  }
  return best;
}

function inGreen(x, z) {
  for (const g of GREEN_ZONES) if (pointInPolygon(x, z, g)) return true;
  return false;
}

function clipPolyline(points, margin = 0, step = 5) {
  const samples = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      samples.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  }
  samples.push(points[points.length - 1]);
  const runs = [];
  let cur = null;
  for (const [x, z] of samples) {
    if (insideWithMargin(x, z, margin)) {
      if (!cur) { cur = []; runs.push(cur); }
      cur.push([x, z]);
    } else cur = null;
  }
  return runs.filter(r => r.length >= 2);
}

function offsetPolyline(points, d) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz, nz = dx;
    out.push([points[i][0] + nx * d, points[i][1] + nz * d]);
  }
  return out;
}

class SpatialHash {
  constructor(cell) { this.cell = cell; this.map = new Map(); }
  key(x, z) { return Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell); }
  add(x, z, item) {
    const k = this.key(x, z);
    let a = this.map.get(k);
    if (!a) { a = []; this.map.set(k, a); }
    a.push(item);
  }
  query(x, z, r) {
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    const out = [];
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const a = this.map.get(ix + ',' + iz);
        if (a) for (const it of a) out.push(it);
      }
    }
    return out;
  }
}

class RibbonAccumulator {
  constructor() { this.positions = []; this.uvs = []; this.indices = []; this.count = 0; }
  add(points, width, y = 0) {
    if (points.length < 2) return;
    const half = width / 2;
    const normals = [];
    for (let i = 0; i < points.length; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let dx = next[0] - prev[0], dz = next[1] - prev[1];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      normals.push([-dz, dx]);
    }
    const base = this.count;
    let dist = 0;
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i];
      if (i > 0) dist += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
      const [nx, nz] = normals[i];
      this.positions.push(x + nx * half, y, z + nz * half);
      this.positions.push(x - nx * half, y, z - nz * half);
      this.uvs.push(0, dist / 4, 1, dist / 4);
      this.count += 2;
      if (i > 0) {
        const a = base + (i - 1) * 2, b = a + 1;
        const c = base + i * 2, d = c + 1;
        this.indices.push(a, c, b, b, c, d);
      }
    }
  }
  toMesh(material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}

function addDashed(acc, points, width, dash, gap, y) {
  let total = 0;
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    cum.push(total);
  }
  function pointAt(d) {
    d = clamp(d, 0, total);
    for (let i = 1; i < points.length; i++) {
      if (cum[i] >= d) {
        const seg = (cum[i] - cum[i - 1]) || 1;
        const t = (d - cum[i - 1]) / seg;
        return [lerp(points[i - 1][0], points[i][0], t), lerp(points[i - 1][1], points[i][1], t)];
      }
    }
    return points[points.length - 1].slice();
  }
  for (let s = 0; s < total; s += dash + gap) {
    const e = Math.min(s + dash, total);
    if (e - s < 0.8) continue;
    const seg = [];
    const steps = Math.max(1, Math.ceil((e - s) / 3));
    for (let k = 0; k <= steps; k++) seg.push(pointAt(s + (e - s) * k / steps));
    acc.add(seg, width, y);
  }
}

function finalizeRun(run) {
  const pts = run.points;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  run.cum = cum;
  run.length = cum[cum.length - 1];
}

function sampleRun(run, d, outPos, outDir) {
  const pts = run.points, cum = run.cum;
  d = clamp(d, 0, run.length);
  let i = 1;
  while (i < pts.length - 1 && cum[i] < d) i++;
  const segLen = (cum[i] - cum[i - 1]) || 1;
  const t = (d - cum[i - 1]) / segLen;
  const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1];
  outPos.set(ax + (bx - ax) * t, 0, az + (bz - az) * t);
  outDir.set((bx - ax) / segLen, 0, (bz - az) / segLen);
}

// ============================================================
// 6. GLB -> InstancedMesh (modellar o‘zgartirilmaydi)
// ============================================================
function instancedFromGltf(gltf, matrices, opts = {}) {
  if (!gltf || !matrices.length) return null;
  const root = gltf.scene.clone(true);
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  let scale = 1;
  if (opts.height) scale = opts.height / Math.max(size.y, 1e-3);
  else if (opts.footprint) scale = opts.footprint / Math.max(size.x, size.z, 1e-3);
  if (opts.maxHeight && size.y * scale > opts.maxHeight) scale = opts.maxHeight / size.y;
  const norm = new THREE.Matrix4().multiplyMatrices(
    new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z),
    new THREE.Matrix4().makeScale(scale, scale, scale)
  );
  const entries = [];
  root.traverse(o => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld));
      g.computeBoundingSphere();
      entries.push({ g, mat: o.material });
    }
  });

  // 450 metrlik kataklar: kamera ko‘rmaydigan hududlar chizilmaydi.
  const cellSize = opts.cellSize || 450;
  const cells = new Map();
  for (const matrix of matrices) {
    const e = matrix.elements;
    const key = Math.floor(e[12] / cellSize) + "," + Math.floor(e[14] / cellSize);
    let list = cells.get(key);
    if (!list) { list = []; cells.set(key, list); }
    list.push(matrix);
  }
  const group = new THREE.Group();
  for (const list of cells.values()) {
    for (const entry of entries) {
      const inst = new THREE.InstancedMesh(entry.g, entry.mat, list.length);
      for (let i = 0; i < list.length; i++) inst.setMatrixAt(i, list[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = opts.castShadow === true;
      inst.receiveShadow = false;
      inst.frustumCulled = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }
  return group;
}

// Avtomobil GLB -> normalizatsiyalangan shablon (oldinga +Z, past y=0)
function makeCarTemplate(gltfScene, length) {
  const root = gltfScene.clone(true);
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const rotY = size.x > size.z * 1.15 ? Math.PI / 2 : 0;
  const len = Math.max(size.x, size.z) || 1;
  const s = length / len;
  root.position.set(-center.x, -box.min.y, -center.z);
  const inner = new THREE.Group();
  inner.add(root);
  const holder = new THREE.Group();
  holder.add(inner);
  holder.rotation.y = rotY;
  holder.scale.setScalar(s);
  holder.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return holder;
}

// ============================================================
// O'ZIMIZ YASAGAN PROCEDURAL AVTOMOBIL MODELLARI
// Tashqi GLB avtomobil modellari ishlatilmaydi.
// Barcha kuzov, oyna, g'ildirak va chiroqlar Three.js geometriyasidan quriladi.
// ============================================================
function makeFallbackCar(color, len, modelKey = 'sedan') {
  const root = new THREE.Group();
  root.name = 'procedural-car-' + modelKey;
  const paint = new THREE.MeshPhysicalMaterial({
    color, metalness: 0.5, roughness: 0.4, clearcoat: 1,
    clearcoatRoughness: 0.03, envMapIntensity: 1.15
  });
  const trim = new THREE.MeshStandardMaterial({ color: 0x171a1e, roughness: 0.82 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.94 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x182a39, metalness: 0.18, roughness: 0.12,
    clearcoat: 0.8, clearcoatRoughness: 0.08
  });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb8c1c8, metalness: 0.82, roughness: 0.24 });
  const lampGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe9f4ff, metalness: 0.18, roughness: 0.08,
    clearcoat: 1, emissive: 0x27231a, emissiveIntensity: 0.18
  });
  const redGlass = new THREE.MeshPhysicalMaterial({
    color: 0xb20e12, roughness: 0.18, clearcoat: 1,
    emissive: 0x300000, emissiveIntensity: 0.25
  });
  const blackGlass = new THREE.MeshStandardMaterial({ color: 0x080d12, metalness: 0.35, roughness: 0.3 });

  const van = modelKey === 'van';
  const hatch = modelKey === 'hatch';
  const width = van ? 1.62 : hatch ? 1.58 : 1.68;
  const wheelR = van ? 0.39 : 0.36;
  const wheelX = len * (van ? 0.32 : 0.34);
  const wheelZ = width * 0.5 + 0.015;
  const wheelY = wheelR + 0.055;

  function addMesh(geo, mat, pos, parent = root, name = '') {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.name = name;
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function roundedBox(w,h,d,r,mat,pos,parent=root) {
    const shape = new THREE.Shape();
    const x=-w/2,y=-h/2;
    shape.moveTo(x+r,y); shape.lineTo(x+w-r,y); shape.quadraticCurveTo(x+w,y,x+w,y+r);
    shape.lineTo(x+w,y+h-r); shape.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    shape.lineTo(x+r,y+h); shape.quadraticCurveTo(x,y+h,x,y+h-r);
    shape.lineTo(x,y+r); shape.quadraticCurveTo(x,y,x+r,y);
    const geo = new THREE.ExtrudeGeometry(shape,{depth:d-2*r,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:r,bevelThickness:r,curveSegments:8});
    geo.translate(0,0,-(d-2*r)/2);
    return addMesh(geo,mat,pos,parent);
  }
  function tube(points, radius, mat, parent=root) {
    const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    return addMesh(new THREE.TubeGeometry(curve, Math.max(12,points.length*5),radius,7,false),mat,[0,0,0],parent);
  }

  // Uzluksiz yon siluet: bevel yumaloqligi va g'ildirak arkalari.
  const side = new THREE.Shape();
  const rear=-len/2, front=len/2;
  const archR=wheelR+0.105, rearWheel=-wheelX, frontWheel=wheelX;
  side.moveTo(rear,0.39);
  side.lineTo(rear, van?1.53:1.12);
  if(van){
    side.quadraticCurveTo(rear,1.68,rear+0.18,1.7);
    side.lineTo(front-0.22,1.7);
    side.quadraticCurveTo(front,1.68,front,1.48);
  } else if(hatch){
    side.quadraticCurveTo(rear+0.05,1.28,rear+0.35,1.32);
    side.lineTo(front-0.35,1.56);
    side.quadraticCurveTo(front-0.05,1.55,front,1.25);
  } else {
    side.lineTo(rear+0.28,1.18);
    side.lineTo(rear+0.68,1.22);
    side.lineTo(front-0.7,1.22);
    side.lineTo(front-0.24,1.13);
    side.quadraticCurveTo(front,1.1,front,0.42);
  }
  side.lineTo(front,0.39);
  // oldingi va orqa g'ildirak arkalari konturi
  for(const cx of [frontWheel,rearWheel]){
    side.lineTo(cx+archR,0.39);
    side.absarc(cx,0.39,archR,0,Math.PI,false);
    side.lineTo(cx-archR,0.39);
  }
  side.lineTo(rear,0.39);
  const bodyGeo = new THREE.ExtrudeGeometry(side,{
    depth:width-0.12, bevelEnabled:true, bevelSegments:4,
    steps:1, bevelSize:0.045, bevelThickness:0.045, curveSegments:16
  });
  bodyGeo.translate(0,0,-(width-0.12)/2);
  bodyGeo.rotateY(-Math.PI/2);
  const body=addMesh(bodyGeo,paint,[0,0,0],root,'smooth-painted-body');
  body.material=paint;

  // Pastki kuzov yubkasi, old/orqa bamperlar
  roundedBox(width*0.98,0.18,len*0.88,0.055,trim,[0,0.43,0]);
  roundedBox(width*0.98,0.19,0.22,0.055,trim,[0,0.48,len*0.49]);
  roundedBox(width*0.98,0.19,0.22,0.055,trim,[0,0.48,-len*0.49]);

  // Kabina tomi va oynalar — alohida meshlar.
  if(van){
    roundedBox(width*0.88,0.12,len*0.62,0.055,paint,[0,1.69,-len*0.015]);
    for(const sideSign of [-1,1]){
      roundedBox(0.035,0.66,len*0.25,0.035,glass,[sideSign*(width/2-0.012),1.27,len*0.16]);
      roundedBox(0.035,0.66,len*0.22,0.035,glass,[sideSign*(width/2-0.012),1.27,-len*0.17]);
    }
    roundedBox(width*0.76,0.62,0.035,0.04,glass,[0,1.28,len*0.495]);
    roundedBox(width*0.76,0.62,0.035,0.04,glass,[0,1.28,-len*0.495]);
  } else {
    roundedBox(width*0.82,0.1,len*0.42,0.05,paint,[0,1.48,-len*0.04]);
    roundedBox(width*0.78,0.43,0.035,0.035,glass,[0,1.28,len*0.29]);
    roundedBox(width*0.78,0.39,0.035,0.035,glass,[0,1.26,-len*0.28]);
    for(const s of [-1,1]) roundedBox(0.035,0.35,len*0.25,0.025,glass,[s*(width/2-0.012),1.27,0]);
  }

  // Eshik va kapot choklari: ingichka, kuzov rangidan to'qroq rezina tirqish.
  const seamMat=new THREE.MeshStandardMaterial({color:0x33383d,roughness:0.72});
  for(const s of [-1,1]){
    const x=s*(width/2+0.012);
    tube([[x,0.53,-len*0.18],[x,0.92,-len*0.18],[x,1.2,-len*0.18]],0.009,seamMat);
    tube([[x,0.53,len*0.19],[x,0.95,len*0.19],[x,1.2,len*0.19]],0.009,seamMat);
    roundedBox(0.025,0.07,0.18,0.012,chrome,[s*(width/2+0.025),0.98,-len*0.02]);
    // G'ildirak arka qoplamasining yumaloq lablari
    for(const cz of [frontWheel,rearWheel]){
      const pts=[];
      for(let i=0;i<=20;i++){const a=Math.PI*i/20;pts.push([s*(width/2+0.02),0.39+archR*Math.sin(a),cz+archR*Math.cos(a)]);}
      tube(pts,0.026,paint);
    }
    // Yon ko'zgular
    roundedBox(0.18,0.13,0.22,0.045,trim,[s*(width/2+0.12),1.25,len*0.31]);
    roundedBox(0.035,0.105,0.16,0.025,glass,[s*(width/2+0.215),1.26,len*0.31]);
  }

  // To'rt g'ildirak: har biri alohida aylanuvchi o'q/pivot bilan.
  const wheelGroup=new THREE.Group(); wheelGroup.name='wheels';
  const wheelPivots=[];
  root.add(wheelGroup);
  for(const z of [frontWheel,rearWheel]){
    for(const sideSign of [-1,1]){
      const x=sideSign*wheelZ;
      const pivot=new THREE.Group();
      pivot.position.set(x,wheelY,z);
      pivot.userData.radius=wheelR;
      wheelGroup.add(pivot);
      wheelPivots.push(pivot);
      const tire=addMesh(new THREE.CylinderGeometry(wheelR,wheelR,0.22,32,1,false),rubber,[0,0,0],pivot,'rubber-tire');
      tire.rotation.z=Math.PI/2;
      const rim=addMesh(new THREE.CylinderGeometry(wheelR*0.68,wheelR*0.68,0.235,24),chrome,[0,0,0],pivot,'alloy-wheel');
      rim.rotation.z=Math.PI/2;
      const hub=addMesh(new THREE.CylinderGeometry(0.085,0.085,0.245,16),trim,[0,0,0],pivot);
      hub.rotation.z=Math.PI/2;
      for(let k=0;k<8;k++){
        const angle=k*Math.PI/4;
        addMesh(new THREE.SphereGeometry(0.018,6,5),chrome,
          [sideSign*0.123,Math.sin(angle)*0.12,Math.cos(angle)*0.12],pivot);
      }
    }
  }

  // Oldingi panjara, emblem, alohida faralar va orqa fonarlar.
  roundedBox(width*0.42,0.22,0.045,0.035,blackGlass,[0,0.78,len*0.505]);
  for(let i=0;i<5;i++) roundedBox(width*0.38,0.012,0.018,0.006,chrome,[0,0.70+i*0.04,len*0.532]);
  roundedBox(0.16,0.09,0.025,0.025,chrome,[0,0.82,len*0.54]);
  for(const s of [-1,1]){
    roundedBox(0.34,0.2,0.055,0.065,chrome,[s*width*0.34,0.91,len*0.505]);
    roundedBox(0.29,0.15,0.06,0.055,lampGlass,[s*width*0.34,0.91,len*0.52]);
    roundedBox(0.25,0.13,0.035,0.045,redGlass,[s*width*0.37,0.9,-len*0.505]);
    roundedBox(0.16,0.055,0.025,0.018,lampGlass,[s*width*0.37,0.77,-len*0.51]);
  }
  // Raqam belgisi va oynatozalagichlar
  roundedBox(0.42,0.12,0.025,0.018,trim,[0,0.57,len*0.515]);
  for(const s of [-1,1]) tube([[s*0.34,1.05,len*0.32],[s*0.12,1.09,len*0.32]],0.012,trim);

  root.userData.wheelGroup=wheelGroup;
  root.userData.wheelPivots=wheelPivots;
  root.userData.modelKey=modelKey;
  return root;
}

function makeLabelSprite(text, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  const r = 24;
  x.beginPath();
  x.moveTo(r, 0); x.lineTo(512 - r, 0); x.quadraticCurveTo(512, 0, 512, r);
  x.lineTo(512, 128 - r); x.quadraticCurveTo(512, 128, 512 - r, 128);
  x.lineTo(r, 128); x.quadraticCurveTo(0, 128, 0, 128 - r);
  x.lineTo(0, r); x.quadraticCurveTo(0, 0, r, 0); x.closePath(); x.fill();
  x.fillStyle = '#ffffff';
  x.font = 'bold 54px Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(16, 4, 1);
  return sp;
}

// ============================================================
// 7. RENDERER / SCENE / SKY
// ============================================================
function setupRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
  // Shadow-map rendering is disabled for stable FPS on mid-range devices.
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.08;
  document.body.appendChild(renderer.domElement);
}

function setupScene() {
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbfe4f4, VIEW.fogNear, VIEW.fogFar);
  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, VIEW.cameraFar);
  camera.position.set(SPAWN.x, 12, SPAWN.z + 25);
  clock = new THREE.Clock();

  ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);

  sun = new THREE.DirectionalLight(0xfff2d0, 1.3);
  sun.castShadow = false;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);

  moon = new THREE.DirectionalLight(0x9bb8e0, 0.2);
  moon.position.set(-200, 300, -150);
  scene.add(moon);
}

function buildSky() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3d8fd0) },
      bottomColor: { value: new THREE.Color(0xbfe4f4) }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vDir;
      void main() {
        float h = max(vDir.y, 0.0);
        gl_FragColor = vec4(mix(bottomColor, topColor, pow(h, 0.6)), 1.0);
      }
    `
  });
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2450, 32, 20), skyMat);
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(120, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3c0, fog: false, depthWrite: false })
  );
  scene.add(sunDisc);

  moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(80, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xe8eefc, fog: false, depthWrite: false })
  );
  scene.add(moonDisc);
}

const cDayTop = new THREE.Color(0x218fe8);
const cDayBot = new THREE.Color(0xa9dcf7);
const cNightTop = new THREE.Color(0x050b1c);
const cNightBot = new THREE.Color(0x0d1c36);
const cSunTop = new THREE.Color(0x6a3d86);
const cSunBot = new THREE.Color(0xff9a52);
const _cTop = new THREE.Color();
const _cBot = new THREE.Color();
const _cSun = new THREE.Color(0xfff2d0);
const _cDaylight = new THREE.Color(0xfff2d0);
const _cWinter = new THREE.Color(0xf7fbff);
const _moonDir = new THREE.Vector3();
const _cSunset = new THREE.Color(0xffa64d);

function updateSky(dt) {
  gameTime += dt * TIME_SCALE;
  if (gameTime >= 86400) gameTime -= 86400;
  const hour = gameTime / 3600;
  const theta = (hour - 6) / 12 * Math.PI;
  const elev = Math.sin(theta);
  const day = clamp(elev * 3.5, 0, 1);
  const sunset = clamp(1 - Math.abs(elev) * 4.5, 0, 1) * clamp(elev * 8 + 0.6, 0, 1);
  const nightF = clamp((0.06 - elev) * 5, 0, 1);

  state.nightF = nightF;
  state.dayF = day;

  sunDir.set(Math.cos(theta) * 0.85, Math.max(elev, -0.35), 0.35).normalize();

  const p = state.inCar ? state.pos : (avatar ? avatar.pos : state.pos);
  sun.position.set(p.x + sunDir.x * 150, Math.max(sunDir.y * 150, 8), p.z + sunDir.z * 150);
  sun.target.position.set(p.x, 0, p.z);
  sun.target.updateMatrixWorld();

  sun.intensity = day * 2.0 + sunset * 0.42;
  _cSun.copy(_cSunset).lerp(_cDaylight, day);
  sun.color.copy(_cSun);
  ambient.intensity = 0.18 + day * 1.05 + sunset * 0.08;
  ambient.color.setRGB(0.42 + 0.58 * day, 0.48 + 0.52 * day, 0.66 + 0.34 * day);
  moon.intensity = 0.3 * nightF;

  _cTop.copy(cNightTop).lerp(cDayTop, day);
  _cBot.copy(cNightBot).lerp(cDayBot, day);
  _cTop.lerp(cSunTop, sunset * 0.75);
  _cBot.lerp(cSunBot, sunset * 0.9);
  skyMat.uniforms.topColor.value.copy(_cTop);
  skyMat.uniforms.bottomColor.value.copy(_cBot);
  scene.fog.color.copy(_cBot);
  if(cloudMaterial) cloudMaterial.color.setRGB(lerp(.72,.27,nightF),lerp(.82,.34,nightF),lerp(.92,.52,nightF));

  skyMesh.position.copy(camera.position);

  sunDisc.position.copy(camera.position).addScaledVector(sunDir, 2380);
  sunDisc.visible = elev > -0.2;

  const mDir = _moonDir.set(-Math.cos(theta) * 0.8, Math.max(-elev, 0.12), -0.35).normalize();
  moonDisc.position.copy(camera.position).addScaledVector(mDir, 2380);
  moonDisc.visible = nightF > 0.25;

  // Bulut quyosh yoki oy yo‘nalishini to‘sib qolsa, disk xira ko‘rinadi.
  const covered = (disc, limit) => {
    const ray = _v1.copy(disc.position).sub(camera.position).normalize();
    for (const cloud of clouds) {
      const to = _v2.copy(cloud.position).sub(camera.position);
      const along = to.dot(ray);
      if (along > 0 && along < 1200) {
        const sideDistance = to.addScaledVector(ray, -along).length();
        if (sideDistance < limit) return true;
      }
    }
    return false;
  };
  const sunCovered = covered(sunDisc, 155);
  const moonCovered = covered(moonDisc, 115);
  sunDisc.material.transparent = true;
  moonDisc.material.transparent = true;
  sunDisc.material.opacity = sunCovered ? 0.2 : 0.96;
  moonDisc.material.opacity = moonCovered ? 0.12 : 0.92;

  // Chiroqlar va uy derazalari
  const lampsOn = nightF > 0.24;
  if (lampGlowMat) lampGlowMat.color.setHex(lampsOn ? 0xffd47a : 0x6e6a5c);
  if (houseWindowInst && houseWindowsOn !== lampsOn) {
    houseWindowsOn = lampsOn;
    const windowColor = new THREE.Color(lampsOn ? 0xffc66d : 0x263b50);
    for (let i=0;i<houseWindowInst.count;i++) houseWindowInst.setColorAt(i, windowColor);
    if (houseWindowInst.instanceColor) houseWindowInst.instanceColor.needsUpdate = true;
  }

  // Qish rang tinti
  if (cityMat) {
    cityMat.color.setHex(MAP.cityColor);
    if (state.winter) cityMat.color.lerp(_cWinter, 0.55);
  }

  // Salyutlar
  if (nightF > 0.48 && rockets.length < 4 && explosions.length < 6) {
    if (!updateSky._fw || simTime - updateSky._fw > 1.8) {
      updateSky._fw = simTime;
      spawnRocket();
    }
  }
}

// ============================================================
// 8. DENGIZ / SHAHAR YUZASI / YO‘LLAR
// ============================================================
function buildSea() {
  const geo = new THREE.PlaneGeometry(30000, 30000);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0e6aa0, roughness: 0.2, metalness: 0.3 });
  seaMesh = new THREE.Mesh(geo, mat);
  seaMesh.position.y = -1.4;
  seaMesh.receiveShadow = true;
  scene.add(seaMesh);
}

function buildCityGround() {
  const shape = new THREE.Shape();
  CITY_POLYGON.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  cityMat = new THREE.MeshStandardMaterial({ color: MAP.cityColor, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, cityMat);
  mesh.position.y = -3;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);

  for (const zone of GREEN_ZONES) {
    const gs = new THREE.Shape();
    zone.forEach(([x, z], i) => { if (i) gs.lineTo(x, -z); else gs.moveTo(x, -z); });
    gs.closePath();
    const gGeo = new THREE.ShapeGeometry(gs);
    gGeo.rotateX(-Math.PI / 2);
    const gMesh = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: MAP.greenColor, roughness: 0.95 }));
    gMesh.position.y = 0.03;
    gMesh.receiveShadow = true;
    scene.add(gMesh);
  }
}

function buildRoadNetwork() {
  for (const s of STREETS.vertical) {
    const runs = clipPolyline([[s.x, -MAP.halfD - 60], [s.x, MAP.halfD + 60]], 0.5, 5);
    for (const r of runs) {
      const run = { points: r, width: s.width, main: !!s.main, axis: 'v' };
      finalizeRun(run);
      roadRuns.push(run);
    }
  }
  for (const s of STREETS.horizontal) {
    const runs = clipPolyline([[-MAP.halfW - 60, s.z], [MAP.halfW + 60, s.z]], 0.5, 5);
    for (const r of runs) {
      const run = { points: r, width: s.width, main: !!s.main, axis: 'h' };
      finalizeRun(run);
      roadRuns.push(run);
    }
  }

  const sidewalkAcc = new RibbonAccumulator();
  const roadVAcc = new RibbonAccumulator();
  const roadHAcc = new RibbonAccumulator();
  const mainAcc = new RibbonAccumulator();
  const markAcc = new RibbonAccumulator();

  for (const run of roadRuns) {
    sidewalkAcc.add(run.points, run.width + 6, 0.02);
    if (run.main) mainAcc.add(run.points, run.width, 0.05);
    else (run.axis === 'v' ? roadVAcc : roadHAcc).add(run.points, run.width, run.axis === 'v' ? 0.05 : 0.053);
    markAcc.add(offsetPolyline(run.points, run.width / 2 - 0.45), 0.12, 0.075);
    markAcc.add(offsetPolyline(run.points, -(run.width / 2 - 0.45)), 0.12, 0.075);
    if (run.main) addDashed(markAcc, run.points, 0.3, 3.5, 5, 0.085);
    else addDashed(markAcc, run.points, 0.13, 2.0, 7.5, 0.078);
  }

  const sideMat = new THREE.MeshStandardMaterial({ color: MAP.sidewalkColor, roughness: 0.86, side: THREE.DoubleSide });
  const roadMat = makeWetRoadMaterial(MAP.roadColor, 0.82);
  const mainMat = makeWetRoadMaterial(MAP.mainRoadColor, 0.78);
  const markMat = new THREE.MeshBasicMaterial({ color: MAP.markingColor, side: THREE.DoubleSide });

  scene.add(sidewalkAcc.toMesh(sideMat));
  const roadV = roadVAcc.toMesh(roadMat), roadH = roadHAcc.toMesh(roadMat), mainRoad = mainAcc.toMesh(mainMat);
  wetRoadMeshes.push(roadV, roadH, mainRoad);
  scene.add(roadV, roadH, mainRoad);
  scene.add(markAcc.toMesh(markMat));

  roadIndex = new SpatialHash(12);
  for (const run of roadRuns) {
    for (let d = 0; d < run.length; d += 6) {
      sampleRun(run, d, _v1, _v2);
      roadIndex.add(_v1.x, _v1.z, { x: _v1.x, z: _v1.z, dirX: _v2.x, dirZ: _v2.z, hw: run.width / 2 + 3 });
    }
  }
}


// ============================================================
// QARSHI-EXPAND: OpenStreetMap yo‘llari, suv yo‘llari va aholi punktlari
// Hudud: Qarshi markazidan taxminan 11.6 x 11.6 km.
// OSM ishlamasa, asosiy protsedurali yo‘llar zaxira sifatida qoladi.
// ============================================================
async function buildExpandedOSM() {
  const bbox = "38.81,65.725,38.91,65.855";
  const query = `[out:json][timeout:20];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential)$"](${bbox});
  way["waterway"~"^(river|canal|stream)$"](${bbox});
  node["place"~"^(city|town|village|suburb|hamlet)$"](${bbox});
);
out geom;`;
  const endpoints = [
    "https://overpass-api.de/api/interpreter?data=",
    "https://overpass.kumi.systems/api/interpreter?data="
  ];
  let data = null;
  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const response = await fetch(endpoint + encodeURIComponent(query), {
        signal: controller.signal,
        headers: { "Accept": "application/json" }
      });
      clearTimeout(timer);
      if (!response.ok) continue;
      const json = await response.json();
      if (Array.isArray(json.elements)) { data = json; break; }
    } catch (err) {
      console.warn("[Qarshi OSM] Manba vaqtincha ishlamadi:", err);
    }
  }
  if (!data) {
    console.warn("[Qarshi OSM] Tarmoq ma’lumoti olinmadi; zaxira yo‘llar ishlatiladi.");
    toast("Xarita serveri javob bermadi — zaxira yo‘llar ishlayapti", "#ffd27a");
    return false;
  }

  const project = (lat, lon) => ({
    x: (lon - 65.79) * 87400,
    z: (38.86 - lat) * 111000
  });
  const roadAcc = new RibbonAccumulator();
  const waterAcc = new RibbonAccumulator();
  let roadsAdded = 0, waterAdded = 0;

  let acceptedWays = 0;
  for (const el of data.elements) {
    if (el.type !== "way" || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
    if (el.tags?.highway && acceptedWays >= 70) continue;
    const tags = el.tags || {};
    let pts = el.geometry.map(p => {
      const q = project(p.lat, p.lon);
      return [q.x, q.z];
    });
    if (pts.length > 40) {
      pts = pts.filter((_, i) => i === 0 || i === pts.length - 1 || i % 4 === 0);
    }
    if (tags.highway) {
      acceptedWays++;
      const cls = tags.highway;
      const main = ["motorway","trunk","primary","secondary"].includes(cls);
      const width = cls === "motorway" ? 13 : cls === "trunk" ? 11 :
        cls === "primary" ? 9 : cls === "secondary" ? 7.5 :
        cls === "tertiary" ? 6 : cls === "track" ? 3.5 :
        cls === "service" ? 3.2 : 4.5;
      const runs = clipPolyline(pts, 0, 14);
      for (const points of runs) {
        const run = { points, width, main, axis: "osm" };
        finalizeRun(run);
        if (run.length < 18) continue;
        roadRuns.push(run);
        roadAcc.add(points, width, 0.058);
        for (let d = 0; d <= run.length; d += 10) {
          sampleRun(run, d, _v1, _v2);
          roadIndex.add(_v1.x, _v1.z, {
            x: _v1.x, z: _v1.z, dirX: _v2.x, dirZ: _v2.z,
            hw: width / 2 + 3
          });
        }
        roadsAdded++;
      }
    } else if (tags.waterway) {
      const width = tags.waterway === "river" ? 9 : tags.waterway === "canal" ? 5 : 2.8;
      for (const points of clipPolyline(pts, 0, 18)) {
        if (points.length < 2) continue;
        waterAcc.add(points, width, 0.015);
        waterAdded++;
      }
    }
  }

  if (roadsAdded) {
    scene.add(roadAcc.toMesh(new THREE.MeshStandardMaterial({
      color: 0x41464d, roughness: 0.94, side: THREE.DoubleSide
    })));
  }
  if (waterAdded) {
    scene.add(waterAcc.toMesh(new THREE.MeshStandardMaterial({
      color: 0x168fc2, roughness: 0.28, metalness: 0.12,
      transparent: true, opacity: 0.9, side: THREE.DoubleSide
    })));
  }

  for (const el of data.elements) {
    if (el.type !== "node" || !el.tags?.name) continue;
    const place = el.tags.place;
    if (!place) continue;
    const p = project(el.lat, el.lon);
    if (!insideWithMargin(p.x, p.z, 8)) continue;
    const label = makeLabelSprite(el.tags.name, "rgba(20,42,58,.82)");
    label.position.set(p.x, 20, p.z);
    label.scale.set(place === "city" || place === "town" ? 30 : 20, 7, 1);
    scene.add(label);
  }

  console.log(`[Qarshi OSM] ${roadsAdded} yo‘l bo‘lagi, ${waterAdded} suv yo‘li qo‘shildi.`);
  toast("Qarshi va atrof hududlar xaritasi yuklandi", "#7CFC9A");
  return roadsAdded > 0;
}

// ============================================================
// 9. UYLAR (GLB yoki zaxira, instanced)
// ============================================================
function addFallbackHouses(mats, cols) {
  const wallGeo = new THREE.BoxGeometry(12, 3.4, 10); wallGeo.translate(0, 1.7, 0);
  const roofGeo = new THREE.ConeGeometry(8.6, 2.6, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, 4.7, 0);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const w = new THREE.InstancedMesh(wallGeo, wallMat, mats.length);
  const r = new THREE.InstancedMesh(roofGeo, roofMat, mats.length);
  for (let i = 0; i < mats.length; i++) {
    w.setMatrixAt(i, mats[i]);
    r.setMatrixAt(i, mats[i]);
    w.setColorAt(i, cols[i].wall);
    r.setColorAt(i, cols[i].roof);
  }
  w.instanceMatrix.needsUpdate = true; r.instanceMatrix.needsUpdate = true;
  if (w.instanceColor) w.instanceColor.needsUpdate = true;
  if (r.instanceColor) r.instanceColor.needsUpdate = true;
  w.frustumCulled = r.frustumCulled = false;
  w.castShadow = r.castShadow = true;
  w.receiveShadow = r.receiveShadow = true;
  scene.add(w, r);
}

async function buildHouses() {
  houseHash = new SpatialHash(16);
  const houses = [];
  const placed = new SpatialHash(16);

  function tryPlace(x, z, rot) {
    if (houses.length >= 650) return;
    if (!insideWithMargin(x, z, 14)) return;
    if (inGreen(x, z)) return;
    for (const poi of POIS) if (Math.hypot(x - poi.x, z - poi.z) < poi.radius + 10) return;
    for (const sl of SALON_SPOTS) if (Math.hypot(x - sl.x, z - sl.z) < 36) return;
    for (const r of roadIndex.query(x, z, 26)) {
      if (Math.hypot(x - r.x, z - r.z) < r.hw + 6.5) return;
    }
    for (const h of placed.query(x, z, 16)) {
      if (Math.hypot(x - h.x, z - h.z) < 14.5) return;
    }
    const i = houses.length;
    const sx = 0.88 + hashRand(i * 3.17 + 1.1) * 0.24;
    const sy = hashRand(i * 5.71 + 2.3) < 0.16 ? 1.75 : 1.0;
    const h = { x, z, rot, sx, sy };
    houses.push(h);
    placed.add(x, z, { x, z });
  }

  // Yo‘llar bo‘ylab
  for (const run of roadRuns) {
    const off = run.width / 2 + 10.5;
    for (let i = 0; i < run.points.length - 1; i++) {
      const [ax, az] = run.points[i], [bx, bz] = run.points[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 1) continue;
      const tx = (bx - ax) / segLen, tz = (bz - az) / segLen;
      const nx = -tz, nz = tx;
      let d = 12;
      while (d < segLen) {
        const t = d / segLen;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        tryPlace(x + nx * off, z + nz * off, Math.atan2(-nx, -nz));
        tryPlace(x - nx * off, z - nz * off, Math.atan2(nx, nz));
        d += 19;
      }
    }
  }

  // Kvartal ichlari
  const vxs = STREETS.vertical.map(s => s.x).sort((a, b) => a - b);
  const hzs = STREETS.horizontal.map(s => s.z).sort((a, b) => a - b);
  for (let i = 0; i < vxs.length - 1; i++) {
    for (let j = 0; j < hzs.length - 1; j++) {
      const x0 = vxs[i], x1 = vxs[i + 1], z0 = hzs[j], z1 = hzs[j + 1];
      if (x1 - x0 < 95 || z1 - z0 < 95) continue;
      if (!insideWithMargin((x0 + x1) / 2, (z0 + z1) / 2, 30)) continue;
      for (let x = x0 + 36; x <= x1 - 36; x += 27) {
        for (let z = z0 + 36; z <= z1 - 36; z += 27) {
          const r = hashRand(x * 0.13 + z * 0.07);
          const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2][Math.floor(r * 4) % 4];
          tryPlace(x, z, rot);
        }
      }
    }
  }

  // Matritsalar
  const matsAll = [], colsAll = [], matsA = [], matsB = [];
  const dummy = new THREE.Object3D();
  const wallPal = [0xf2e8d5, 0xe9dcc6, 0xdccdb4, 0xf7f2e8, 0xe4d6bf, 0xefe2cc];
  const roofPal = [0x8c3b2e, 0x9e4b3a, 0x6f4a2c, 0x5b5b5b, 0x3f6f8f, 0x7c3f33];
  houses.forEach((h, i) => {
    dummy.position.set(h.x, 0, h.z);
    dummy.rotation.set(0, h.rot, 0);
    dummy.scale.set(h.sx, h.sy, h.sx);
    dummy.updateMatrix();
    const m = dummy.matrix.clone();
    matsAll.push(m);
    if (i % 2 === 0) matsA.push(m); else matsB.push(m);
    colsAll.push({
      wall: new THREE.Color(wallPal[Math.floor(hashRand(i * 7.7 + 4.1) * wallPal.length) % wallPal.length]),
      roof: new THREE.Color(roofPal[Math.floor(hashRand(i * 11.3 + 6.3) * roofPal.length) % roofPal.length])
    });
    houseHash.add(h.x, h.z, { x: h.x, z: h.z, r: 7.0 * h.sx });
  });

  const [gA, gB] = await Promise.all([loadGLB(WORLD_GLB.houseA), loadGLB(WORLD_GLB.houseB)]);
  let added = false;
  if (gA && matsA.length) {
    const inst = instancedFromGltf(gA, matsA, { footprint: 12, maxHeight: 13 });
    if (inst) { scene.add(inst); added = true; }
  }
  if (gB && matsB.length) {
    const inst = instancedFromGltf(gB, matsB, { footprint: 12, maxHeight: 13 });
    if (inst) { scene.add(inst); added = true; }
  }
  if (gA && !gB && matsB.length) {
    const inst = instancedFromGltf(gA, matsB, { footprint: 12, maxHeight: 13 });
    if (inst) scene.add(inst);
  }
  if (gB && !gA && matsA.length) {
    const inst = instancedFromGltf(gB, matsA, { footprint: 12, maxHeight: 13 });
    if (inst) scene.add(inst);
  }
  if (!gA && !gB) addFallbackHouses(matsAll, colsAll);

  // Har bir uyga ikkita deraza: tunda iliq sariq yorug‘lik beradi.
  const windowGeo = new THREE.BoxGeometry(1.05, 0.82, 0.09);
  const windowMat = new THREE.MeshBasicMaterial({ color: 0x263b50 });
  houseWindowInst = new THREE.InstancedMesh(windowGeo, windowMat, houses.length * 2);
  const winDummy = new THREE.Object3D();
  houses.forEach((h,i) => {
    for (const side of [-1,1]) {
      const lx = side * 2.35;
      winDummy.position.set(h.x + Math.cos(h.rot)*lx, 2.35*h.sy, h.z - Math.sin(h.rot)*lx);
      winDummy.rotation.set(0,h.rot,0);
      winDummy.scale.set(h.sx,h.sy,h.sx);
      winDummy.updateMatrix();
      houseWindowInst.setMatrixAt(i*2+(side>0?1:0),winDummy.matrix);
    }
  });
  houseWindowInst.instanceMatrix.needsUpdate = true;
  houseWindowInst.frustumCulled = false;
  scene.add(houseWindowInst);
  houseWindowsOn = false;
  console.log('[Qarshi] Uylar:', houses.length);
}

// ============================================================
// 10. DARAXTLAR / CHIROQLAR / BELGILAR / NASOSLAR
// ============================================================
async function buildTrees() {
  const mats = [];
  const dummy = new THREE.Object3D();
  GREEN_ZONES.forEach((zone, zi) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of zone) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    for (let x = minX; x <= maxX; x += 28) {
      for (let z = minZ; z <= maxZ; z += 28) {
        if (hashRand(x * 0.31 + z * 0.17 + zi * 5.3) > 0.62) continue;
        const px = x + (hashRand(x * 0.71 + z * 0.23) - 0.5) * 9;
        const pz = z + (hashRand(x * 0.53 + z * 0.37) - 0.5) * 9;
        if (!pointInPolygon(px, pz, zone)) continue;
        if (!insideWithMargin(px, pz, 6)) continue;
        let bad = false;
        for (const poi of POIS) if (Math.hypot(px - poi.x, pz - poi.z) < poi.radius + 6) { bad = true; break; }
        if (bad) continue;
        const s = 0.8 + hashRand(px * 0.9 + pz * 0.5) * 0.55;
        dummy.position.set(px, 0, pz);
        dummy.rotation.set(0, hashRand(px + pz) * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
    }
  });

  const gltf = await loadGLB(WORLD_GLB.tree);
  if (gltf) {
    const inst = instancedFromGltf(gltf, mats, { height: 8 });
    if (inst) { scene.add(inst); return; }
  }
  // Zaxira
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 3.0, 6); trunkGeo.translate(0, 1.5, 0);
  const crownGeo = new THREE.SphereGeometry(2.3, 8, 6); crownGeo.translate(0, 4.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const tI = new THREE.InstancedMesh(trunkGeo, trunkMat, mats.length);
  const cI = new THREE.InstancedMesh(crownGeo, crownMat, mats.length);
  const pal = [0x4c8a3f, 0x5d9a4a, 0x3f7a37, 0x6aa655];
  for (let i = 0; i < mats.length; i++) {
    tI.setMatrixAt(i, mats[i]); cI.setMatrixAt(i, mats[i]);
    cI.setColorAt(i, new THREE.Color(pal[Math.floor(hashRand(i * 3.7 + 1.3) * pal.length) % pal.length]));
  }
  tI.instanceMatrix.needsUpdate = true; cI.instanceMatrix.needsUpdate = true;
  if (cI.instanceColor) cI.instanceColor.needsUpdate = true;
  tI.frustumCulled = cI.frustumCulled = false;
  tI.castShadow = cI.castShadow = true;
  scene.add(tI, cI);
}

async function buildLamps() {
  const mats = [];
  lampGlowPositions = [];
  const dummy = new THREE.Object3D();
  const mains = roadRuns;
  for (const run of mains) {
    const off = run.width / 2 + 1.9;
    for (let i = 0; i < run.points.length - 1; i++) {
      const [ax, az] = run.points[i], [bx, bz] = run.points[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 1) continue;
      const tx = (bx - ax) / segLen, tz = (bz - az) / segLen;
      const nx = -tz, nz = tx;
      let d = 20;
      while (d < segLen) {
        const t = d / segLen;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        for (const side of [1, -1]) {
          const lx = x + nx * side * off, lz = z + nz * side * off;
          if (!insideWithMargin(lx, lz, 3)) continue;
          const dirX = -nx * side, dirZ = -nz * side;
          const rot = Math.atan2(dirX, dirZ);
          dummy.position.set(lx, 0, lz);
          dummy.rotation.set(0, rot, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mats.push(dummy.matrix.clone());
          lampGlowPositions.push(new THREE.Vector3(lx + dirX * 1.6, 6.9, lz + dirZ * 1.6));
        }
        d += 45;
      }
    }
  }

  const gltf = await loadGLB(WORLD_GLB.streetLamp);
  let ok = false;
  if (gltf) {
    const inst = instancedFromGltf(gltf, mats, { height: 7.2 });
    if (inst) { scene.add(inst); ok = true; }
  }
  if (!ok) {
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.17, 6.8, 6); poleGeo.translate(0, 3.4, 0);
    const armGeo = new THREE.BoxGeometry(0.14, 0.14, 2.0); armGeo.translate(0, 6.7, 1.0);
    const matPole = new THREE.MeshStandardMaterial({ color: 0x414a53, roughness: 0.55, metalness: 0.6 });
    const pI = new THREE.InstancedMesh(poleGeo, matPole, mats.length);
    const aI = new THREE.InstancedMesh(armGeo, matPole, mats.length);
    for (let i = 0; i < mats.length; i++) { pI.setMatrixAt(i, mats[i]); aI.setMatrixAt(i, mats[i]); }
    pI.instanceMatrix.needsUpdate = true; aI.instanceMatrix.needsUpdate = true;
    pI.frustumCulled = aI.frustumCulled = false;
    pI.castShadow = true;
    scene.add(pI, aI);
  }

  // Lampochka yorug‘ligi va kamera yaqinidagi haqiqiy yoritish manbalari.
  lampGlowMat = new THREE.MeshBasicMaterial({ color: 0x6e6a5c });
  localStreetLights = [];
  for (let i=0;i<4;i++) {
    const light = new THREE.PointLight(0xffd58a, 0, 42, 2);
    light.position.set(0,-100,0);
    scene.add(light);
    localStreetLights.push(light);
  }
  const glowGeo = new THREE.SphereGeometry(0.3, 8, 6);
  const gI = new THREE.InstancedMesh(glowGeo, lampGlowMat, lampGlowPositions.length);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  for (let i = 0; i < lampGlowPositions.length; i++) {
    dummy.position.copy(lampGlowPositions[i]);
    dummy.updateMatrix();
    gI.setMatrixAt(i, dummy.matrix);
  }
  gI.instanceMatrix.needsUpdate = true;
  gI.frustumCulled = false;
  scene.add(gI);
}

async function buildRoadSigns() {
  const mats = [];
  const dummy = new THREE.Object3D();
  const mains = roadRuns.filter(r => r.main);
  for (const run of mains) {
    const off = run.width / 2 + 2.4;
    for (let i = 0; i < run.points.length - 1; i++) {
      const [ax, az] = run.points[i], [bx, bz] = run.points[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 1) continue;
      const tx = (bx - ax) / segLen, tz = (bz - az) / segLen;
      const nx = -tz, nz = tx;
      let d = 70;
      while (d < segLen) {
        const t = d / segLen;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const sx = x - nx * off, sz = z - nz * off;
        if (insideWithMargin(sx, sz, 3)) {
          dummy.position.set(sx, 0, sz);
          dummy.rotation.set(0, Math.atan2(-tx, -tz), 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mats.push(dummy.matrix.clone());
        }
        d += 170;
      }
    }
  }
  if (!mats.length) return;
  const gltf = await loadGLB(WORLD_GLB.roadSign);
  if (gltf) {
    const inst = instancedFromGltf(gltf, mats, { height: 2.6 });
    if (inst) { scene.add(inst); return; }
  }
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6); poleGeo.translate(0, 1.3, 0);
  const plateGeo = new THREE.CircleGeometry(0.42, 12); plateGeo.translate(0, 2.3, 0.05);
  const pI = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: 0x888888 }), mats.length);
  const plI = new THREE.InstancedMesh(plateGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }), mats.length);
  for (let i = 0; i < mats.length; i++) { pI.setMatrixAt(i, mats[i]); plI.setMatrixAt(i, mats[i]); }
  pI.instanceMatrix.needsUpdate = true; plI.instanceMatrix.needsUpdate = true;
  pI.frustumCulled = plI.frustumCulled = false;
  scene.add(pI, plI);
}

async function buildGasPumps() {
  if (!gasPumpSpots.length) return;
  const mats = [];
  const dummy = new THREE.Object3D();
  for (const [x, z] of gasPumpSpots) {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mats.push(dummy.matrix.clone());
  }
  const gltf = await loadGLB(WORLD_GLB.gasPump);
  if (gltf) {
    const inst = instancedFromGltf(gltf, mats, { height: 1.9 });
    if (inst) { scene.add(inst); return; }
  }
  const geo = new THREE.BoxGeometry(0.9, 1.7, 0.6); geo.translate(0, 0.85, 0);
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xcf3f2e, roughness: 0.6 }), mats.length);
  for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = true;
  scene.add(inst);
}

// ============================================================
// 11. SVETOFORLAR VA JARIMA
// ============================================================
const C_R_ON = new THREE.Color(0xff2a1a), C_R_OFF = new THREE.Color(0x2a0503);
const C_Y_ON = new THREE.Color(0xffb300), C_Y_OFF = new THREE.Color(0x2a2000);
const C_G_ON = new THREE.Color(0x22ff55), C_G_OFF = new THREE.Color(0x032a08);

function signalState(inter, axis) {
  const t = (simTime + inter.offset) % 14;
  if (axis === 'h') {
    if (t < 6) return 'g';
    if (t < 7.2) return 'y';
    return 'r';
  } else {
    if (t < 7.2) return 'r';
    if (t < 13.2) return 'g';
    return 'y';
  }
}

function buildIntersections() {
  intersections = [];
  for (const v of STREETS.vertical) {
    for (const h of STREETS.horizontal) {
      const x = v.x, z = h.z;
      if (!insideWithMargin(x, z, 8)) continue;
      intersections.push({ x, z, vw: v.width, hw: h.width, offset: hashRand(x * 0.37 + z * 0.11) * 14, lastFine: -99 });
    }
  }
  trafficPoles = [];
  const poleMats = [], headMats = [], lampMats = [];
  const dummy = new THREE.Object3D();
  for (let ii = 0; ii < intersections.length; ii++) {
    const it = intersections[ii];
    const dx = it.vw / 2 + 1.8, dz = it.hw / 2 + 1.8;
    const corners = [
      { x: it.x - dx, z: it.z - dz, axis: 'v' },
      { x: it.x + dx, z: it.z - dz, axis: 'h' },
      { x: it.x + dx, z: it.z + dz, axis: 'h' },
      { x: it.x - dx, z: it.z + dz, axis: 'v' }
    ];
    for (const c of corners) {
      const rot = Math.atan2(it.x - c.x, it.z - c.z);
      dummy.position.set(c.x, 0, c.z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMats.push(dummy.matrix.clone());
      headMats.push(dummy.matrix.clone());
      for (let k = 0; k < 3; k++) {
        const ly = [6.25, 5.8, 5.35][k];
        const ox = Math.sin(rot) * 0.26, oz = Math.cos(rot) * 0.26;
        dummy.position.set(c.x + ox, ly, c.z + oz);
        dummy.rotation.set(0, rot, 0);
        dummy.updateMatrix();
        lampMats.push(dummy.matrix.clone());
      }
      trafficPoles.push({ inter: ii, axis: c.axis });
    }
  }
  if (!poleMats.length) return;

  const poleGeo = new THREE.CylinderGeometry(0.1, 0.13, 5.5, 6); poleGeo.translate(0, 2.75, 0);
  const headGeo = new THREE.BoxGeometry(0.5, 1.3, 0.45); headGeo.translate(0, 5.8, 0);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.6, metalness: 0.5 });
  const poleInst = new THREE.InstancedMesh(poleGeo, darkMat, poleMats.length);
  const headInst = new THREE.InstancedMesh(headGeo, darkMat, headMats.length);
  for (let i = 0; i < poleMats.length; i++) {
    poleInst.setMatrixAt(i, poleMats[i]);
    headInst.setMatrixAt(i, headMats[i]);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  poleInst.castShadow = headInst.castShadow = true;
  poleInst.frustumCulled = headInst.frustumCulled = false;
  scene.add(poleInst, headInst);

  const lampGeo = new THREE.SphereGeometry(0.16, 8, 6);
  trafficLampInst = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), lampMats.length);
  for (let i = 0; i < lampMats.length; i++) {
    trafficLampInst.setMatrixAt(i, lampMats[i]);
    trafficLampInst.setColorAt(i, C_R_OFF);
  }
  trafficLampInst.instanceMatrix.needsUpdate = true;
  if (trafficLampInst.instanceColor) trafficLampInst.instanceColor.needsUpdate = true;
  trafficLampInst.frustumCulled = false;
  scene.add(trafficLampInst);
}

let trafficUpdateAt = 0;
function updateNearbyStreetLights() {
  if (!localStreetLights.length || !lampGlowPositions.length || simTime-lastNearbyLightUpdate<0.45) return;
  lastNearbyLightUpdate=simTime;
  const focus=state.inCar?state.pos:(avatar?avatar.pos:state.pos);
  const night=state.nightF>0.24;
  const chosen=[];
  for (let i=0;i<lampGlowPositions.length;i++) {
    const p=lampGlowPositions[i];
    const d=(p.x-focus.x)*(p.x-focus.x)+(p.z-focus.z)*(p.z-focus.z);
    if (d<95*95) chosen.push({p,d});
  }
  chosen.sort((a,b)=>a.d-b.d);
  for(let i=0;i<localStreetLights.length;i++) {
    const l=localStreetLights[i], item=chosen[i];
    l.intensity=night&&item?34:0;
    if(item) l.position.set(item.p.x,item.p.y,item.p.z);
    else l.position.y=-100;
  }
}

function updateTrafficLights() {
  if (!trafficLampInst || !trafficPoles.length || simTime - trafficUpdateAt < 0.25) return;
  trafficUpdateAt = simTime;
  for (let i = 0; i < trafficPoles.length; i++) {
    const p = trafficPoles[i];
    const st = signalState(intersections[p.inter], p.axis);
    if (st === 'r') {
      trafficLampInst.setColorAt(i * 3, C_R_ON);
      trafficLampInst.setColorAt(i * 3 + 1, C_Y_OFF);
      trafficLampInst.setColorAt(i * 3 + 2, C_G_OFF);
    } else if (st === 'y') {
      trafficLampInst.setColorAt(i * 3, C_R_OFF);
      trafficLampInst.setColorAt(i * 3 + 1, C_Y_ON);
      trafficLampInst.setColorAt(i * 3 + 2, C_G_OFF);
    } else {
      trafficLampInst.setColorAt(i * 3, C_R_OFF);
      trafficLampInst.setColorAt(i * 3 + 1, C_Y_OFF);
      trafficLampInst.setColorAt(i * 3 + 2, C_G_ON);
    }
  }
  if (trafficLampInst.instanceColor) trafficLampInst.instanceColor.needsUpdate = true;
}

function checkFines() {
  if (!state.inCar || Math.abs(state.speed) < 3) return;
  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  const axis = Math.abs(fx) > Math.abs(fz) ? 'h' : 'v';
  for (const inter of intersections) {
    const dx = state.pos.x - inter.x, dz = state.pos.z - inter.z;
    if (Math.abs(dx) > inter.vw / 2 + 7 || Math.abs(dz) > inter.hw / 2 + 7) continue;
    if (signalState(inter, axis) !== 'r') continue;
    if (simTime - inter.lastFine < 8) continue;
    inter.lastFine = simTime;
    state.money = Math.max(0, state.money - 50000);
    toast('🚨 Qizil chiroqdan o‘tdingiz! Jarima −50 000 so‘m', '#ff6b6b');
    saveGame();
  }
}

// ============================================================
// 12. AVTOSALON / ZAPRAVKA / ISH NUQTALARI
// ============================================================
function buildSalons() {
  salons = [];
  for (const s of SALON_SPOTS) {
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(20, 24), new THREE.MeshStandardMaterial({ color: MAP.padColor, roughness: 0.95 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04; pad.receiveShadow = true; g.add(pad);
    const base = new THREE.Mesh(new THREE.BoxGeometry(24, 7, 17), new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.8 }));
    base.position.y = 3.5; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.7, 18.5), new THREE.MeshStandardMaterial({ color: s.type === 'national' ? 0x1e5aa8 : 0x2e8b57, roughness: 0.5, metalness: 0.3 }));
    roof.position.y = 7.35; g.add(roof);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(21, 5.8), new THREE.MeshPhysicalMaterial({ color: 0x9fd0e0, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.55 }));
    glass.position.set(0, 3.4, 8.56); g.add(glass);
    const sign = makeLabelSprite(s.name, s.type === 'national' ? '#1e5aa8' : '#2e8b57');
    sign.position.set(0, 9.6, 8.7); g.add(sign);
    scene.add(g);
    salons.push({ x: s.x, z: s.z, type: s.type, name: s.name, group: g });
  }
}

function buildStations() {
  stations = [];
  gasPumpSpots = [];
  for (const p of POIS) {
    if (p.type !== 'gas') continue;
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(14, 20), new THREE.MeshStandardMaterial({ color: 0x7d7d82, roughness: 0.95 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04; pad.receiveShadow = true; g.add(pad);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.6 }));
    canopy.position.y = 5.2; canopy.castShadow = true; g.add(canopy);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.5, metalness: 0.5 });
    for (const [ox, oz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5, 0.35), pillarMat);
      pil.position.set(ox, 2.5, oz); pil.castShadow = true; g.add(pil);
    }
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.85 }));
    kiosk.position.set(-9, 1.5, -6); kiosk.castShadow = true; g.add(kiosk);
    const sign = makeLabelSprite('YOQILG‘I', '#c0392b');
    sign.position.set(0, 6.6, 0); sign.scale.set(10, 2.5, 1); g.add(sign);
    scene.add(g);
    stations.push({ x: p.x, z: p.z });
    gasPumpSpots.push([p.x - 3, p.z + 1.5], [p.x + 3, p.z + 1.5]);
  }
}

function buildJobPOIs() {
  jobPOIs = [];
  for (const p of POIS) {
    if (p.type !== 'taxi' && p.type !== 'delivery') continue;
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    const booth = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.8, 3.6), new THREE.MeshStandardMaterial({ color: p.type === 'taxi' ? 0xe8c33a : 0xd97a3a, roughness: 0.8 }));
    booth.position.y = 1.4; booth.castShadow = true; g.add(booth);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 4.3), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    roof.position.y = 2.95; g.add(roof);
    const sign = makeLabelSprite(p.type === 'taxi' ? 'TAKSI' : 'YETKAZISH', p.type === 'taxi' ? '#b7950b' : '#a04000');
    sign.position.set(0, 4.0, 0); sign.scale.set(7, 1.8, 1); g.add(sign);
    scene.add(g);
    jobPOIs.push({ x: p.x, z: p.z, type: p.type });
  }
}

function buildDisplayCars() {
  for (const sl of salons) {
    const keys = sl.type === 'national' ? ['van', 'hatch', 'sedan'] : ['hatch', 'sedan', 'sedan'];
    keys.forEach((key, i) => {
      const mesh = makeFallbackCar(sl.type === 'national' ? 0xd0d0d0 : 0x40a060, key === 'van' ? 4.1 : key === 'hatch' ? 3.9 : 4.5, key);
      mesh.position.set(sl.x - 9 + i * 9, 0, sl.z + 17);
      mesh.rotation.y = Math.PI;
      scene.add(mesh);
    });
  }
}

function nearestSalon(r) {
  let best = null, bd = r;
  for (const s of salons) {
    const d = Math.hypot(state.pos.x - s.x, state.pos.z - s.z);
    const p = state.inCar ? state.pos : avatar.pos;
    const dd = Math.hypot(p.x - s.x, p.z - s.z);
    if (dd < bd) { bd = dd; best = s; }
  }
  return best;
}

function nearestStation(r) {
  const p = state.inCar ? state.pos : avatar.pos;
  let best = null, bd = r;
  for (const s of stations) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function nearestJobPOI(r) {
  const p = state.inCar ? state.pos : avatar.pos;
  let best = null, bd = r;
  for (const j of jobPOIs) {
    const d = Math.hypot(p.x - j.x, p.z - j.z);
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}

// ============================================================
// 13. QAYIQLAR / BULUTLAR / QOR / SALYUTLAR
// ============================================================
function buildBoats() {
  boats = [];
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x2e6ba8, roughness: 0.6 });
  const tracks = [
    { ax: -1400, az: -2050, bx: 1400, bz: -2050 },
    { ax: -1400, az: 2100, bx: 1400, bz: 2100 },
    { ax: -1800, az: -1000, bx: -1800, bz: 1000 },
    { ax: 1800, az: -1000, bx: 1800, bz: 1000 },
    { ax: -1900, az: -1800, bx: -1700, bz: 1500 },
    { ax: 1900, az: -1500, bx: 1700, bz: 1700 }
  ];
  for (const t of tracks) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 9), hullMat);
    hull.position.y = 0.6; hull.castShadow = true; g.add(hull);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 3.4), cabMat);
    cab.position.set(0, 1.9, -1.5); cab.castShadow = true; g.add(cab);
    scene.add(g);
    boats.push({ g, t, d: Math.random(), dir: 1, speed: 6 + Math.random() * 6 });
  }
}

function updateBoats(dt) {
  for (const b of boats) {
    const L = Math.hypot(b.t.bx - b.t.ax, b.t.bz - b.t.az);
    b.d += b.dir * (b.speed / L) * dt;
    if (b.d > 1) { b.d = 1; b.dir = -1; }
    if (b.d < 0) { b.d = 0; b.dir = 1; }
    const x = lerp(b.t.ax, b.t.bx, b.d), z = lerp(b.t.az, b.t.bz, b.d);
    b.g.position.set(x, -0.9, z);
    b.g.rotation.y = Math.atan2((b.t.bx - b.t.ax) * b.dir, (b.t.bz - b.t.az) * b.dir);
  }
}

function buildClouds() {
  clouds = [];
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.52, depthWrite: false });
  cloudMaterial = mat;
  const focus = state.pos;
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const s = 18 + Math.random() * 22;
      const m = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), mat);
      m.scale.y = 0.38;
      m.position.set((Math.random() - 0.5) * 46, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 26);
      g.add(m);
    }
    const a = i / 10 * Math.PI * 2;
    g.position.set(focus.x + Math.cos(a) * (260 + Math.random()*430), 145 + Math.random()*90, focus.z + Math.sin(a) * (260 + Math.random()*430));
    scene.add(g);
    clouds.push(g);
  }
}

function updateClouds(dt) {
  const focus = state.inCar ? state.pos : (avatar ? avatar.pos : state.pos);
  for (let i=0;i<clouds.length;i++) {
    const c=clouds[i];
    c.position.x += 1.4 * dt;
    if (Math.hypot(c.position.x-focus.x,c.position.z-focus.z)>1050) {
      const a=(i/clouds.length)*Math.PI*2 + simTime*0.002;
      c.position.set(focus.x+Math.cos(a)*520,125+(i%4)*17,focus.z+Math.sin(a)*520);
    }
  }
}

function buildSnow() {
  const N = 90;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  snowVel = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 160;
    pos[i * 3 + 1] = Math.random() * 70;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 160;
    snowVel[i * 2] = 1.2 + Math.random() * 1.8;
    snowVel[i * 2 + 1] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  snowSystem = new THREE.Points(geo, mat);
  snowSystem.frustumCulled = false;
  snowSystem.visible = false;
  scene.add(snowSystem);
  snowCount = N;
}

function updateSnow(dt) {
  if (!snowSystem || !state.winter) {
    if (snowSystem) snowSystem.visible = false;
    return;
  }
  snowSystem.visible = true;
  snowSystem.position.set(camera.position.x, 0, camera.position.z);
  const pos = snowSystem.geometry.attributes.position;
  const arr = pos.array;
  for (let i = 0; i < snowCount; i++) {
    const ix = i * 3;
    arr[ix + 1] -= snowVel[i * 2] * dt;
    arr[ix] += Math.sin(snowVel[i * 2 + 1] + simTime * 0.7) * dt * 0.7;
    if (arr[ix + 1] < 0) {
      arr[ix + 1] += 70;
      arr[ix] = (Math.random() - 0.5) * 160;
      arr[ix + 2] = (Math.random() - 0.5) * 160;
    }
    if (arr[ix] > 80) arr[ix] = -80;
    if (arr[ix] < -80) arr[ix] = 80;
  }
  pos.needsUpdate = true;
}

function buildFireworksAssets() {
  rocketGeo = new THREE.SphereGeometry(0.35, 6, 6);
  rocketMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
}

function spawnRocket() {
  const p = state.inCar ? state.pos : avatar.pos;
  const ang = Math.random() * Math.PI * 2, r = 70 + Math.random() * 150;
  const x = p.x + Math.cos(ang) * r, z = p.z + Math.sin(ang) * r;
  const mesh = new THREE.Mesh(rocketGeo, rocketMat);
  mesh.position.set(x, 2, z);
  scene.add(mesh);
  rockets.push({
    mesh,
    vel: new THREE.Vector3((Math.random() - 0.5) * 6, 55 + Math.random() * 25, (Math.random() - 0.5) * 6),
    fuse: 1.1 + Math.random() * 0.7
  });
}

function explodeAt(p) {
  playCrackerSound();
  const N = 130;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const vels = [];
  for (let i = 0; i < N; i++) {
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const sp = 12 + Math.random() * 12;
    vels.push(new THREE.Vector3(Math.cos(a) * s * sp, u * sp, Math.sin(a) * s * sp));
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const hue = Math.random();
  const col = new THREE.Color().setHSL(hue, 1, 0.6);
  const mat = new THREE.PointsMaterial({ color: col, size: 0.9, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  explosions.push({ pts, vels, life: 2.2, maxLife: 2.2 });
}

function updateFireworks(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.mesh.position.addScaledVector(r.vel, dt);
    r.vel.y -= 9.8 * dt * 0.6;
    r.fuse -= dt;
    if (r.fuse <= 0) {
      const p = r.mesh.position.clone();
      scene.remove(r.mesh);
      rockets.splice(i, 1);
      explodeAt(p);
    }
  }
  for (let i = explosions.length - 1; i >= 0; i--) {
    const e = explosions[i];
    const arr = e.pts.geometry.attributes.position.array;
    for (let k = 0; k < e.vels.length; k++) {
      const v = e.vels[k];
      v.y -= 9.8 * dt * 0.4;
      v.multiplyScalar(1 - 0.6 * dt);
      arr[k * 3] += v.x * dt;
      arr[k * 3 + 1] += v.y * dt;
      arr[k * 3 + 2] += v.z * dt;
    }
    e.pts.geometry.attributes.position.needsUpdate = true;
    e.life -= dt;
    e.pts.material.opacity = clamp(e.life / e.maxLife, 0, 1);
    if (e.life <= 0) {
      scene.remove(e.pts);
      e.pts.geometry.dispose();
      e.pts.material.dispose();
      explosions.splice(i, 1);
    }
  }
}

function nearbyRoadRuns(minLength = 70, maxDistance = 900) {
  const result = [];
  for (const run of roadRuns) {
    if (run.length < minLength) continue;
    let bestD2 = Infinity, bestDist = 0, travelled = 0;
    for (let i = 0; i < run.points.length; i++) {
      const pt = run.points[i];
      const dx = pt[0] - SPAWN.x, dz = pt[1] - SPAWN.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestDist = run.cum[i] || travelled; }
      if (i < run.points.length - 1) travelled += Math.hypot(run.points[i+1][0]-pt[0], run.points[i+1][1]-pt[1]);
    }
    if (bestD2 <= maxDistance * maxDistance) result.push({ run, dist: bestDist, d2: bestD2 });
  }
  result.sort((a,b) => a.d2 - b.d2);
  return result;
}

// ============================================================
// 14. NPC TRANSPORT VA PIYODALAR
// ============================================================
function buildNPCs() {
 const usable=roadRuns.filter(r=>r.length>100);if(!usable.length)return;
 const colors=[0x8a8f98,0xb0b4bb,0x2f3b52,0x7a2e2e,0x2e6b4f,0xd9d9d9,0xe8e8e8,0x345a82];
 const near=nearbyRoadRuns(100,1250),pool=near.length?near:usable.map(run=>({run,dist:run.length*.5}));
 for(let i=0;i<34;i++){const pick=pool[i%pool.length],run=pick.run,dir=i%2?1:-1;
  const mesh=makeFallbackCar(colors[i%colors.length],3.8+(i%4)*.16,'sedan');
  mesh.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  scene.add(mesh);npcCars.push({run,dist:clamp(pick.dist+(i-16)*24,0,run.length),dir,
   speed:8+hashRand(i*13.1+5.9)*9,lane:dir*Math.max(1.2,run.width*.2),mesh});
 }
}

function updateNPCs(dt) {
  for (const c of npcCars) {
    c.dist += c.dir * c.speed * dt;
    if (c.dist >= c.run.length) { c.dist = c.run.length; c.dir = -1; }
    if (c.dist <= 0) { c.dist = 0; c.dir = 1; }
    sampleRun(c.run, c.dist, tmpPos, tmpDir);
    const fx = tmpDir.x * c.dir, fz = tmpDir.z * c.dir;
    const rx = -fz, rz = fx;
    c.mesh.position.set(tmpPos.x + rx * c.lane, 0, tmpPos.z + rz * c.lane);
    c.mesh.rotation.y = Math.atan2(fx, fz);
  }
}

function buildBicycles() {
  bicycles=[];
  const usable=roadRuns.filter(r=>r.length>100);
  if(!usable.length)return;
  const frameMat=new THREE.MeshStandardMaterial({color:0xd43b2f,metalness:.45,roughness:.45});
  const tireMat=new THREE.MeshStandardMaterial({color:0x17191d,roughness:.9});
  const riderMat=new THREE.MeshStandardMaterial({color:0x2772ad,roughness:.85});
  const skinMat=new THREE.MeshStandardMaterial({color:0xe6b58e,roughness:.9});
  const near=nearbyRoadRuns(100,1100),pool=near.length?near:usable.map(run=>({run,dist:run.length*.5}));
  for(let i=0;i<18;i++){
    const bike=new THREE.Group();
    for(const z of [-.72,.72]){
      const wheel=new THREE.Mesh(new THREE.TorusGeometry(.38,.055,6,14),tireMat);
      wheel.rotation.y=Math.PI/2;wheel.position.set(0,.42,z);bike.add(wheel);
    }
    const rod=(a,b)=>{const d=new THREE.Vector3().subVectors(b,a),m=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,d.length(),6),frameMat);
      m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());bike.add(m);};
    const rear=new THREE.Vector3(0,.42,-.72),front=new THREE.Vector3(0,.42,.72),crank=new THREE.Vector3(0,.43,0),
      seat=new THREE.Vector3(0,.9,-.25),handle=new THREE.Vector3(0,.92,.57);
    rod(rear,crank);rod(crank,front);rod(rear,seat);rod(seat,handle);rod(handle,front);
    const torso=new THREE.Mesh(new THREE.BoxGeometry(.34,.48,.25),riderMat);torso.position.set(0,1.35,-.04);bike.add(torso);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.15,8,7),skinMat);head.position.set(0,1.72,.08);bike.add(head);
    scene.add(bike);
    const pick=pool[i%pool.length],run=pick.run,dir=i%2?1:-1;
    bicycles.push({run,dist:clamp(pick.dist+(i-9)*18,0,run.length),dir,speed:3.2+hashRand(i*7.3+1.2)*2.1,
      lane:dir*(run.width/2+1.2),mesh:bike});
  }
}
function updateBicycles(dt) {
  for(const b of bicycles){
    b.dist+=b.dir*b.speed*dt;
    if(b.dist>=b.run.length){b.dist=b.run.length;b.dir=-1;}
    if(b.dist<=0){b.dist=0;b.dir=1;}
    sampleRun(b.run,b.dist,tmpPos,tmpDir);
    const fx=tmpDir.x*b.dir,fz=tmpDir.z*b.dir;
    const rx=-fz,rz=fx;
    b.mesh.position.set(tmpPos.x+rx*b.lane,0,tmpPos.z+rz*b.lane);
    b.mesh.rotation.y=Math.atan2(fx,fz);
  }
}

function makeFallbackPerson(color=0x3a6ea8) {
 const g=new THREE.Group(),shirt=new THREE.MeshStandardMaterial({color,roughness:.88}),
 pants=new THREE.MeshStandardMaterial({color:0x252b35,roughness:.9}),skin=new THREE.MeshStandardMaterial({color:0xe6b58e,roughness:.9});
 const torso=new THREE.Mesh(new THREE.BoxGeometry(.38,.58,.24),shirt);torso.position.y=1.12;g.add(torso);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.16,9,7),skin);head.position.y=1.55;g.add(head);
 const leftLeg=new THREE.Group(),rightLeg=new THREE.Group(),leftArm=new THREE.Group(),rightArm=new THREE.Group();
 for(const [limb,x] of [[leftLeg,-.105],[rightLeg,.105]]){const m=new THREE.Mesh(new THREE.BoxGeometry(.13,.48,.15),pants);m.position.y=-.23;limb.position.set(x,.78,0);limb.add(m);g.add(limb);}
 for(const [limb,x] of [[leftArm,-.25],[rightArm,.25]]){const m=new THREE.Mesh(new THREE.BoxGeometry(.12,.46,.13),shirt);m.position.y=-.2;limb.position.set(x,1.34,0);limb.add(m);g.add(limb);}
 g.userData.walkParts={leftLeg,rightLeg,leftArm,rightArm};return g;
}

function buildPedestrians() {
 const usable=roadRuns.filter(r=>r.length>70);if(!usable.length)return;
 const near=nearbyRoadRuns(70,1100),pool=near.length?near:usable.map(run=>({run,dist:run.length*.5}));
 const colors=[0x3a6ea8,0x9a4e35,0x47734b,0x7b5b9e,0x9b7b36,0x3e7778];
 for(let i=0;i<30;i++){const pick=pool[i%pool.length],holder=new THREE.Group();
  const person=makeFallbackPerson(colors[i%colors.length]);holder.add(person);scene.add(holder);
  peds.push({run:pick.run,dist:clamp(pick.dist+(i-14)*9,0,pick.run.length),
   nextCracker:4+hashRand(i*7.9+2.1)*14,dir:hashRand(i*4.3+7.7)<.5?1:-1,
   speed:1+hashRand(i*8.1+2.6)*.85,holder,person,phase:hashRand(i*6.1+1.7)*Math.PI*2});
 }
}

function updatePedestrians(dt) {
  for (const m of mixers) m.update(dt);
  for (const p of peds) {
    p.dist += p.dir * p.speed * dt;
    if (p.dist >= p.run.length) { p.dist = p.run.length; p.dir = -1; }
    if (p.dist <= 0) { p.dist = 0; p.dir = 1; }
    sampleRun(p.run, p.dist, tmpPos, tmpDir);
    const fx = tmpDir.x * p.dir, fz = tmpDir.z * p.dir;
    const rx = -fz, rz = fx;
    const off = p.run.width / 2 + 2.1;
    p.holder.position.set(tmpPos.x + rx * off, 0, tmpPos.z + rz * off);
    p.holder.rotation.y = Math.atan2(fx, fz);
    if(p.person&&p.person.userData.walkParts){const w=Math.sin(simTime*6.5+p.phase),q=p.person.userData.walkParts;
      q.leftLeg.rotation.x=w*.48;q.rightLeg.rotation.x=-w*.48;q.leftArm.rotation.x=-w*.28;q.rightArm.rotation.x=w*.28;p.person.position.y=Math.abs(w)*.035;}
    if (state.nightF > 0.45 && simTime > (p.nextCracker || 0)) {
      p.nextCracker = simTime + 5 + Math.random() * 10;
      const pop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffc75a }));
      pop.position.set(p.holder.position.x + (Math.random() - 0.5) * 2, 0.9, p.holder.position.z + 0.5);
      scene.add(pop);
      const flash = new THREE.PointLight(0xff9b38, 5, 12, 2);
      flash.position.copy(pop.position);
      scene.add(flash);
      setTimeout(() => { scene.remove(pop); scene.remove(flash); pop.geometry.dispose(); pop.material.dispose(); }, 180);
      playCrackerSound();
    }
  }
}

// ============================================================
// 15. O‘YINCHI MASHINASI VA PIYODA
// ============================================================
function buildPlayerCar(def) {
  carGroup.clear();
  carLights = [];
  const lenMap = { van: 4.0, hatch: 3.8, sedan: 4.5 };
  const len = lenMap[def.modelKey] || 4.2;

  // Zaxira avtomobil darhol ko‘rinadi
  const fb = makeFallbackCar(def.color, len, def.modelKey);
  fb.name = 'fallback';
  carGroup.add(fb);

  // Faralar
  for (const sx of [-1, 1]) {
    const sp = new THREE.SpotLight(0xfff3d0, 0, 70, 0.55, 0.5, 1.1);
    sp.position.set(sx * 0.62, 0.7, len * 0.42);
    const tgt = new THREE.Object3D();
    tgt.position.set(sx * 0.3, 0.3, len * 0.42 + 22);
    carGroup.add(tgt);
    sp.target = tgt;
    carGroup.add(sp);
    carLights.push(sp);
  }

  // Fara ichidagi LED va tuman ichida ko'rinadigan yumshoq nur konuslari.
  carBeamMeshes = [];
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe7b5, transparent: true, opacity: 0.075,
    depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 1.55, 22, 28, 1, true), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(sx * 0.48, 0.67, len * 0.42 + 10.8);
    beam.renderOrder = 2;
    beam.visible = false;
    carGroup.add(beam);
    carBeamMeshes.push(beam);
  }
  // Avtomobil to'liq o'zimiz yasagan procedural geometriya; tashqi GLB ishlatilmaydi.
  setupCarReflection();
}

function buildAvatar() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0c39a, roughness: 0.85 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x2e6ba8, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x232a38, roughness: 0.9 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), shirt);
  torso.position.y = 1.12; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin);
  head.position.y = 1.6; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a1b0e }));
  hair.position.y = 1.63; g.add(hair);

  function mkLeg(x) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.85, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.18), pants);
    leg.position.y = -0.4; leg.castShadow = true; pivot.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.3), shoe);
    foot.position.set(0, -0.82, 0.05); pivot.add(foot);
    return pivot;
  }
  const legL = mkLeg(-0.11), legR = mkLeg(0.11);
  g.add(legL, legR);

  function mkArm(x) {
    const pivot = new THREE.Group(); pivot.position.set(x, 1.4, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.14), shirt);
    arm.position.y = -0.3; arm.castShadow = true; pivot.add(arm);
    return pivot;
  }
  const armL = mkArm(-0.28), armR = mkArm(0.28);
  g.add(armL, armR);

  g.visible = false;
  scene.add(g);
  avatar = { group: g, pos: new THREE.Vector3(), yaw: 0, phase: 0, moving: false, legL, legR, armL, armR };
}

// ============================================================
// 16. BOSHQARUV VA KAMERA
// ============================================================
function updateDriving(dt) {
  const def = state.vehicleDef;
  const blocked = state.menuOpen;
  const throttle = (!blocked && (keys['KeyW'] || keys['ArrowUp'])) ? 1 : 0;
  const back = (!blocked && (keys['KeyS'] || keys['ArrowDown'])) ? 1 : 0;
  const brake = (!blocked && (keys['ShiftLeft'] || keys['ShiftRight'])) ? 1 : 0;
  const hand = (!blocked && keys['Space']) ? 1 : 0;
  // Three.js da +yaw avtomobilni o‘ngga buradi; A/← chap, D/→ o‘ng.
  // D/→ is positive yaw (right); A/← is negative yaw (left).
  const steer = blocked ? 0 : ((keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0));

  const maxMs = def.max / 3.6;
  const acc = def.acc * 0.45;
  const hasFuel = state.fuel > 0.01;

  let a = 0;
  if (throttle && hasFuel) a += acc;
  if (back) {
    if (state.speed > 0.3) a -= acc * 1.5;
    else a -= acc * 0.6;
  }
  if (brake) a -= Math.sign(state.speed) * acc * 1.6;
  if (hand) a -= Math.sign(state.speed) * acc * 2.0;
  a -= state.speed * 0.045 + Math.sign(state.speed) * 0.35;

  if (Math.abs(state.speed) < 0.12 && !throttle && !back) {
    state.speed = 0; a = 0;
  }
  state.speed += a * dt;
  state.speed = clamp(state.speed, -maxMs * 0.32, maxMs);
  if (Math.abs(state.speed) < 0.05 && !throttle && !back) state.speed = 0;

  const speedFrac = Math.abs(state.speed) / maxMs;
  const steerF = clamp(Math.abs(state.speed) / 6, 0, 1);
  state.yaw += steer * 2.1 * steerF * dt * (state.speed >= 0 ? 1 : -1) * (1 - 0.45 * speedFrac);

  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  state.pos.x += fx * state.speed * dt;
  state.pos.z += fz * state.speed * dt;

  // Shahar chegarasi
  if (!insideWithMargin(state.pos.x, state.pos.z, 5)) {
    const b = closestBoundary(state.pos.x, state.pos.z);
    let nx = b.nx, nz = b.nz;
    if (!pointInPolygon(b.x + nx * 2, b.z + nz * 2)) { nx = -nx; nz = -nz; }
    state.pos.x = b.x + nx * 5;
    state.pos.z = b.z + nz * 5;
    state.speed *= 0.25;
  }

  // Uylar bilan to‘qnashuv
  if (houseHash) {
    for (const h of houseHash.query(state.pos.x, state.pos.z, 12)) {
      const dx = state.pos.x - h.x, dz = state.pos.z - h.z;
      const d = Math.hypot(dx, dz);
      const minD = h.r + 2.2;
      if (d < minD && d > 1e-3) {
        const nx = dx / d, nz = dz / d;
        state.pos.x = h.x + nx * minD;
        state.pos.z = h.z + nz * minD;
        state.speed *= -0.15;
      }
    }
  }

  // Salon / zapravka / ish binolari (solid)
  for (const s of salons) {
    const dx = state.pos.x - s.x, dz = state.pos.z - s.z;
    const d = Math.hypot(dx, dz), minD = 12 + 2.2;
    if (d < minD && d > 1e-3) {
      state.pos.x = s.x + dx / d * minD;
      state.pos.z = s.z + dz / d * minD;
      state.speed *= -0.1;
    }
  }
  for (const s of stations) {
    const dx = state.pos.x - s.x, dz = state.pos.z - s.z;
    const d = Math.hypot(dx, dz), minD = 7 + 2.2;
    if (d < minD && d > 1e-3) {
      state.pos.x = s.x + dx / d * minD;
      state.pos.z = s.z + dz / d * minD;
      state.speed *= 0.2;
    }
  }
  for (const j of jobPOIs) {
    const dx = state.pos.x - j.x, dz = state.pos.z - j.z;
    const d = Math.hypot(dx, dz), minD = 3.5 + 2.2;
    if (d < minD && d > 1e-3) {
      state.pos.x = j.x + dx / d * minD;
      state.pos.z = j.z + dz / d * minD;
      state.speed *= 0.2;
    }
  }

  // Yoqilg‘i sarfi
  if (Math.abs(state.speed) > 0.2) {
    const mult = def.fuel === 'electric' ? 0.55 : def.fuel === 'hybrid' ? 0.7 : 1.0;
    state.fuel = Math.max(0, state.fuel - (0.012 + Math.abs(state.speed) * 0.00045) * dt * mult);
  }
}

function updateWalking(dt) {
  const blocked = state.menuOpen;
  const f = (!blocked && (keys['KeyW'] || keys['ArrowUp'])) ? 1 : 0;
  const b = (!blocked && (keys['KeyS'] || keys['ArrowDown'])) ? 1 : 0;
  const l = (!blocked && (keys['KeyA'] || keys['ArrowLeft'])) ? 1 : 0;
  const r = (!blocked && (keys['KeyD'] || keys['ArrowRight'])) ? 1 : 0;

  _v1.subVectors(avatar.pos, camera.position); _v1.y = 0;
  if (_v1.lengthSq() < 1e-4) _v1.set(0, 0, -1);
  _v1.normalize();
  const rightX = -_v1.z, rightZ = _v1.x;

  let mx = _v1.x * (f - b) + rightX * (r - l);
  let mz = _v1.z * (f - b) + rightZ * (r - l);
  const ml = Math.hypot(mx, mz);
  const run = keys['ShiftLeft'] || keys['ShiftRight'];
  const speed = run ? 4.4 : 1.7;

  if (ml > 0.001) {
    mx /= ml; mz /= ml;
    avatar.pos.x += mx * speed * dt;
    avatar.pos.z += mz * speed * dt;
    avatar.yaw = Math.atan2(mx, mz);
    avatar.phase += speed * dt * 2.2;
    avatar.moving = true;
  } else {
    avatar.moving = false;
  }

  if (!insideWithMargin(avatar.pos.x, avatar.pos.z, 3)) {
    const bnd = closestBoundary(avatar.pos.x, avatar.pos.z);
    let nx = bnd.nx, nz = bnd.nz;
    if (!pointInPolygon(bnd.x + nx * 2, bnd.z + nz * 2)) { nx = -nx; nz = -nz; }
    avatar.pos.x = bnd.x + nx * 3;
    avatar.pos.z = bnd.z + nz * 3;
  }
  if (houseHash) {
    for (const h of houseHash.query(avatar.pos.x, avatar.pos.z, 10)) {
      const dx = avatar.pos.x - h.x, dz = avatar.pos.z - h.z;
      const d = Math.hypot(dx, dz), minD = h.r + 0.6;
      if (d < minD && d > 1e-3) {
        avatar.pos.x = h.x + dx / d * minD;
        avatar.pos.z = h.z + dz / d * minD;
      }
    }
  }

  avatar.group.position.copy(avatar.pos);
  avatar.group.rotation.y = avatar.yaw;
  const sw = avatar.moving ? Math.sin(avatar.phase) * 0.55 : 0;
  avatar.legL.rotation.x = sw;
  avatar.legR.rotation.x = -sw;
  avatar.armL.rotation.x = -sw * 0.7;
  avatar.armR.rotation.x = sw * 0.7;
}

function updateCamera(dt) {
  if (state.inCar) {
    if (state.cameraMode === 'cabin') {
      const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      const rx = -fz, rz = fx;
      camera.position.set(state.pos.x + fx * 0.15 - rx * 0.35, 1.18, state.pos.z + fz * 0.15 - rz * 0.35);
      camLook.set(state.pos.x + fx * 14, 1.05, state.pos.z + fz * 14);
      camera.lookAt(camLook);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 60 + 20 * clamp(Math.abs(state.speed) / (state.vehicleDef.max / 3.6), 0, 1), 1 - Math.exp(-dt * 4));
      camera.updateProjectionMatrix();
      return;
    }
    const yawCam = state.yaw + orbit.yaw;
    const dx = Math.sin(yawCam), dz = Math.cos(yawCam);
    const horiz = Math.cos(orbit.pitch) * orbit.dist;
    const height = 1.7 + Math.sin(orbit.pitch) * orbit.dist;
    _v1.set(state.pos.x - dx * horiz, height, state.pos.z - dz * horiz);
    camera.position.lerp(_v1, 1 - Math.exp(-dt * (state.cameraMode === 'orbit' ? 12 : 7)));
    _v2.set(state.pos.x + dx * 3, 1.25, state.pos.z + dz * 3);
    camLook.lerp(_v2, 1 - Math.exp(-dt * 9));
    camera.lookAt(camLook);
    camera.fov = THREE.MathUtils.lerp(camera.fov, 60 + 20 * clamp(Math.abs(state.speed) / (state.vehicleDef.max / 3.6), 0, 1), 1 - Math.exp(-dt * 4));
    camera.updateProjectionMatrix();
    if (state.cameraMode !== 'orbit' && Math.abs(state.speed) > 4) orbit.yaw *= Math.exp(-dt * 1.6);
  } else {
    camera.fov = THREE.MathUtils.lerp(camera.fov, 65, 1 - Math.exp(-dt * 4));
    camera.updateProjectionMatrix();
    const yawCam = avatar.yaw + orbit.yaw;
    const dx = Math.sin(yawCam), dz = Math.cos(yawCam);
    const horiz = Math.cos(orbit.pitch) * 5.4;
    const height = 1.9 + Math.sin(orbit.pitch) * 5.4;
    _v1.set(avatar.pos.x - dx * horiz, height, avatar.pos.z - dz * horiz);
    camera.position.lerp(_v1, 1 - Math.exp(-dt * 7));
    _v2.set(avatar.pos.x, 1.35, avatar.pos.z);
    camLook.lerp(_v2, 1 - Math.exp(-dt * 9));
    camera.lookAt(camLook);
  }
}

function syncCarVisual() {
  if (!carGroup) return;
  carGroup.position.copy(state.pos);
  carGroup.rotation.y = state.yaw;
  const fallback = carGroup.getObjectByName('fallback');
  const wheelPivots = fallback && fallback.userData.wheelPivots;
  if (wheelPivots) wheelPivots.forEach(p => { p.rotation.x = (state.speed * simTime) / Math.max(0.2, p.userData.radius); });
  const on = state.nightF > 0.25;
  for (const l of carLights) l.intensity = on ? 2.4 : 0;
  carBeamMeshes.forEach(b => { b.visible = on; });
}

// ============================================================
// 17. INTERAKSIYA / MENYU / TOAST
// ============================================================
function el(tag, css, id) {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (css) e.style.cssText = css;
  return e;
}


function createMobileControls() {
  if (document.getElementById("mobileControls")) return;
  const root = el("div", "", "mobileControls");
  root.className = "mobile-controls";
  const makeButton = (label, key, extra = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mobile-control " + extra;
    b.textContent = label;
    b.dataset.key = key;
    const down = (e) => {
      e.preventDefault();
      keys[key] = true;
      if (key === "KeyE" || key === "KeyF" || key === "KeyC") pressed.add(key);
      b.classList.add("active");
      if (b.setPointerCapture && e.pointerId !== undefined) b.setPointerCapture(e.pointerId);
    };
    const up = (e) => {
      if (e) e.preventDefault();
      keys[key] = false;
      b.classList.remove("active");
    };
    b.addEventListener("pointerdown", down);
    b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up);
    b.addEventListener("lostpointercapture", up);
    b.addEventListener("contextmenu", e => e.preventDefault());
    return b;
  };
  const steer = document.createElement("div");
  steer.className = "mobile-steer";
  steer.append(makeButton("◀", "KeyA"), makeButton("▶", "KeyD"));
  const drive = document.createElement("div");
  drive.className = "mobile-drive";
  drive.append(makeButton("GAZ", "KeyW", "gas"), makeButton("TORMOZ", "KeyS", "brake"));
  const actions = document.createElement("div");
  actions.className = "mobile-actions";
  actions.append(
    makeButton("TUSHISH", "KeyF", "action"),
    makeButton("INTERAKSIYA", "KeyE", "action"),
    makeButton("KAMERA", "KeyC", "action")
  );
  root.append(steer, drive, actions);
  document.body.appendChild(root);
}

function ensureUI() {
  moneyEl = document.getElementById('money');
  if (!moneyEl) {
    moneyEl = el('div', 'position:fixed;top:12px;left:12px;color:#ffd700;font:700 20px sans-serif;text-shadow:0 1px 3px #000;z-index:30;', 'money');
    document.body.appendChild(moneyEl);
  }
  speedoEl = document.getElementById('speedo');
  if (!speedoEl) {
    speedoEl = el('div', 'position:fixed;bottom:20px;right:20px;color:#fff;font:700 30px sans-serif;text-shadow:0 2px 6px #000;z-index:30;', 'speedo');
    document.body.appendChild(speedoEl);
  }
  fpsEl = document.getElementById('fps');
  drawEl = document.getElementById('draw');

  const extra = el('div', 'position:fixed;top:70px;left:12px;color:#fff;font:600 13px sans-serif;text-shadow:0 1px 3px #000;z-index:30;pointer-events:none;', 'extraInfo');
  extraLine1 = el('div'); extraLine2 = el('div');
  extra.appendChild(extraLine1); extra.appendChild(extraLine2);
  document.body.appendChild(extra);

  hintEl = el('div', 'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.58);color:#fff;padding:8px 16px;border-radius:8px;font:600 15px sans-serif;z-index:35;display:none;pointer-events:none;', 'hint');
  document.body.appendChild(hintEl);

  toastEl = el('div', 'position:fixed;top:20%;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.72);color:#fff;padding:10px 22px;border-radius:10px;font:600 17px sans-serif;z-index:95;opacity:0;transition:opacity .25s;pointer-events:none;text-align:center;max-width:80vw;', 'toast');
  document.body.appendChild(toastEl);

  salonMenuEl = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;z-index:85;', 'salonMenu');
  const panel = el('div', 'background:#1c2230;color:#e8eaf0;padding:18px;border-radius:14px;width:min(560px,92vw);max-height:82vh;overflow:auto;font:14px sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5);');
  panel.className = 'panel';
  salonMenuEl.appendChild(panel);
  document.body.appendChild(salonMenuEl);

  minimapCanvas = document.getElementById('minimap');
  if (!minimapCanvas) {
    minimapCanvas = el('canvas', 'position:fixed;right:12px;bottom:80px;z-index:20;background:rgba(0,0,0,.3);border-radius:8px;', 'minimap');
    document.body.appendChild(minimapCanvas);
  }
  minimapCanvas.width = 260;
  minimapCanvas.height = 340;
  minimapCtx = minimapCanvas.getContext('2d');
  createMobileControls();
}

function toast(msg, color = '#ffffff') {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.style.color = color;
  toastEl.style.opacity = 1;
  toastTimer = 2.4;
}

function openSalonMenu(salon) {
  state.menuOpen = true;
  state.activeSalon = salon;
  renderSalonMenu();
  salonMenuEl.style.display = 'flex';
}

function closeSalonMenu() {
  state.menuOpen = false;
  state.activeSalon = null;
  salonMenuEl.style.display = 'none';
}

function renderSalonMenu() {
  const salon = state.activeSalon;
  if (!salon) return;
  const panel = salonMenuEl.querySelector('.panel');
  panel.innerHTML = '';
  const head = el('div', 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;');
  head.innerHTML = `<b style="font-size:18px;">${salon.name}</b><span style="color:#ffd700;font-weight:700;">${fmtMoney(state.money)} so‘m</span>`;
  panel.appendChild(head);

  const list = VEHICLES.filter(v => v.salon === salon.type);
  for (const v of list) {
    const row = el('div', 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid #2c3446;');
    const info = el('div');
    info.innerHTML = `<div style="font-weight:600;">${v.name}</div><div style="font-size:12px;opacity:.75;">${v.max} km/soat · ${fuelName(v.fuel)}</div>`;
    row.appendChild(info);
    const btn = el('button', 'padding:8px 14px;border:none;border-radius:8px;cursor:pointer;font-weight:600;color:#fff;');
    const owned = state.owned.has(v.id);
    const current = state.vehicleId === v.id;
    if (owned) {
      btn.textContent = current ? 'Tanlangan' : 'Tanlash';
      btn.style.background = current ? '#555' : '#2e8b57';
      btn.disabled = current;
      btn.onclick = () => { selectVehicle(v.id); renderSalonMenu(); };
    } else {
      btn.textContent = 'Sotib olish · ' + fmtMoney(v.price);
      btn.style.background = state.money >= v.price ? '#2e6ba8' : '#444';
      btn.disabled = state.money < v.price;
      btn.onclick = () => {
        if (state.money < v.price) return;
        state.money -= v.price;
        state.owned.add(v.id);
        selectVehicle(v.id);
        saveGame();
        toast('🚗 Sotib olindi: ' + v.name, '#7CFC9A');
        renderSalonMenu();
      };
    }
    row.appendChild(btn);
    panel.appendChild(row);
  }

  const close = el('button', 'margin-top:12px;width:100%;padding:10px;border:none;border-radius:8px;background:#8a2f2f;color:#fff;font-weight:700;cursor:pointer;');
  close.textContent = 'Yopish';
  close.onclick = closeSalonMenu;
  panel.appendChild(close);
}

function selectVehicle(id) {
  const def = VEHICLES.find(v => v.id === id);
  if (!def) return;
  const oldFuelType = state.vehicleDef.fuel;
  state.vehicleId = def.id;
  state.vehicleDef = def;
  state.speed = 0;
  if (oldFuelType !== def.fuel) state.fuel = 100;
  buildPlayerCar(def);
  syncCarVisual();
  saveGame();
}

function refuel() {
  const def = state.vehicleDef;
  const unit = def.fuel === 'petrol' ? 90 : def.fuel === 'methane' ? 55 : 70;
  const need = 100 - state.fuel;
  if (need <= 0.5) { toast('Bak to‘la'); return; }
  const afford = Math.floor(state.money / unit);
  const fill = Math.min(need, afford);
  if (fill <= 0) { toast('Pul yetarli emas', '#ff9a9a'); return; }
  const cost = Math.ceil(fill * unit);
  state.money -= cost;
  state.fuel += fill;
  toast(`⛽ Quyildi: ${fill.toFixed(0)}% · −${fmtMoney(cost)} so‘m`, '#7CFC9A');
  saveGame();
}

function randomDestination(fromX, fromZ) {
  for (let tries = 0; tries < 40; tries++) {
    const run = roadRuns[Math.floor(Math.random() * roadRuns.length)];
    if (!run || run.points.length < 2) continue;
    const p = run.points[Math.floor(Math.random() * run.points.length)];
    const d = Math.hypot(p[0] - fromX, p[1] - fromZ);
    if (d > 180) return { x: p[0], z: p[1], dist: d };
  }
  const p = roadRuns[0].points[0];
  return { x: p[0], z: p[1], dist: 0 };
}

function startJob(type) {
  if (state.job) { toast('Avval joriy vazifani tugating', '#ffd27a'); return; }
  const from = state.inCar ? state.pos : avatar.pos;
  const dest = randomDestination(from.x, from.z);
  const reward = type === 'taxi' ? Math.round(6000 + dest.dist * 2.2) : Math.round(9000 + dest.dist * 2.6);
  state.job = { type, x: dest.x, z: dest.z, radius: 15, reward };

  const beacon = new THREE.Group();
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 28, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: type === 'taxi' ? 0xffd24a : 0xff8a3a, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })
  );
  cyl.position.y = 14;
  beacon.add(cyl);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.4, 0.22, 8, 24),
    new THREE.MeshBasicMaterial({ color: type === 'taxi' ? 0xffd24a : 0xff8a3a })
  );
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.15;
  beacon.add(ring);
  beacon.position.set(dest.x, 0, dest.z);
  scene.add(beacon);
  state.job.beacon = beacon;

  toast(type === 'taxi' ? '🚕 Taksi vazifasi boshlandi' : '📦 Yetkazib berish boshlandi', '#ffe28a');
}

function updateJob(dt) {
  if (!state.job) return;
  const b = state.job.beacon;
  b.rotation.y += dt * 0.9;
  const pulse = 1 + Math.sin(simTime * 4) * 0.06;
  b.scale.set(pulse, 1, pulse);
  if (!state.inCar) return;
  const d = Math.hypot(state.pos.x - state.job.x, state.pos.z - state.job.z);
  if (d < state.job.radius && Math.abs(state.speed) < 6) {
    state.money += state.job.reward;
    toast('✅ Vazifa bajarildi! +' + fmtMoney(state.job.reward) + ' so‘m', '#7CFC9A');
    scene.remove(b);
    state.job = null;
    saveGame();
  }
}

function interact() {
  if (state.menuOpen) return;
  if (state.inCar) {
    const s = nearestSalon(20);
    if (s) { openSalonMenu(s); return; }
    const g = nearestStation(13);
    if (g && Math.abs(state.speed) < 3) { refuel(); return; }
    const j = nearestJobPOI(15);
    if (j) { startJob(j.type); return; }
  } else {
    const s = nearestSalon(14);
    if (s) { openSalonMenu(s); return; }
    const j = nearestJobPOI(14);
    if (j) { startJob(j.type); return; }
  }
}

function toggleCar() {
  if (state.menuOpen) return;
  if (state.inCar) {
    if (Math.abs(state.speed) > 6) { toast('Avval to‘xtang'); return; }
    const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
    const rx = -fz, rz = fx;
    const spots = [
      [rx * 2.7, rz * 2.7],
      [-rx * 2.7, -rz * 2.7],
      [-fx * 4.0, -fz * 4.0]
    ];
    let chosen = null;
    for (const [ox, oz] of spots) {
      const x = state.pos.x + ox, z = state.pos.z + oz;
      if (!insideWithMargin(x, z, 2.5)) continue;
      let ok = true;
      if (houseHash) {
        for (const h of houseHash.query(x, z, 10)) {
          if (Math.hypot(x - h.x, z - h.z) < h.r + 0.8) { ok = false; break; }
        }
      }
      if (ok) { chosen = [x, z]; break; }
    }
    if (!chosen) return;
    avatar.pos.set(chosen[0], 0, chosen[1]);
    avatar.yaw = state.yaw;
    avatar.group.visible = true;
    avatar.group.position.copy(avatar.pos);
    state.inCar = false;
    state.speed = 0;
    syncCarVisual();
  } else {
    const d = Math.hypot(avatar.pos.x - state.pos.x, avatar.pos.z - state.pos.z);
    if (d > 4.6) { toast('Mashina yonida emas'); return; }
    state.inCar = true;
    avatar.group.visible = false;
  }
}

function toggleCamera() {
  if (!state.inCar) return;
  const modes = ['third', 'cabin', 'orbit'];
  const labels = { third: 'Kamera: orqadan', cabin: 'Kamera: salon ichi', orbit: 'Kamera: 360° aylantirish — sichqonchani torting' };
  const i = modes.indexOf(state.cameraMode);
  state.cameraMode = modes[(i + 1) % modes.length];
  toast(labels[state.cameraMode]);
}

function resetToRoad() {
  if (state.menuOpen || !roadIndex) return;
  const p = state.inCar ? state.pos : avatar.pos;
  let best = null, bd = Infinity;
  for (const r of roadIndex.query(p.x, p.z, 150)) {
    const d = Math.hypot(r.x - p.x, r.z - p.z);
    if (d < bd) { bd = d; best = r; }
  }
  if (!best) return;
  if (state.inCar) {
    state.pos.set(best.x, 0, best.z);
    state.speed = 0;
    state.yaw = Math.atan2(best.dirX, best.dirZ);
    syncCarVisual();
    toast('Yo‘lga qaytarildi');
  } else {
    avatar.pos.set(best.x, 0, best.z);
    avatar.group.position.copy(avatar.pos);
    toast('Yo‘lga qaytarildi');
  }
}

function updateInteractions() {
  let hint = '';
  if (!state.menuOpen) {
    if (state.inCar) {
      const s = nearestSalon(20);
      const g = nearestStation(13);
      const j = nearestJobPOI(15);
      if (s) hint = 'E — Avtosalon';
      else if (g && Math.abs(state.speed) < 3) hint = 'E — Yoqilg‘i quyish';
      else if (j) hint = 'E — Ish boshlash (' + (j.type === 'taxi' ? 'Taksi' : 'Yetkazish') + ')';
      else if (state.job) {
        const d = Math.hypot(state.pos.x - state.job.x, state.pos.z - state.job.z);
        hint = `Vazifa: ${Math.round(d)} m`;
      }
    } else {
      const d = Math.hypot(avatar.pos.x - state.pos.x, avatar.pos.z - state.pos.z);
      if (d < 4.6) hint = 'F — Mashinaga o‘tirish';
      else {
        const s = nearestSalon(14);
        if (s) hint = 'E — Avtosalon';
        else {
          const j = nearestJobPOI(14);
          if (j) hint = 'E — Ish boshlash';
        }
      }
    }
  }
  if (hintEl) {
    hintEl.style.display = hint ? 'block' : 'none';
    if (hint) hintEl.textContent = hint;
  }
}

// ============================================================
// 18. SAQLASH / YUKLASH
// ============================================================
function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      money: state.money,
      owned: Array.from(state.owned),
      vehicleId: state.vehicleId,
      fuel: state.fuel
    }));
  } catch (e) { /* ignore */ }
  lastSaveTime = simTime;
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (typeof d.money === 'number') state.money = d.money;
      if (Array.isArray(d.owned)) state.owned = new Set(d.owned);
      if (typeof d.vehicleId === 'string' && VEHICLES.some(v => v.id === d.vehicleId)) state.vehicleId = d.vehicleId;
      if (typeof d.fuel === 'number') state.fuel = clamp(d.fuel, 0, 100);
    }
  } catch (e) { console.warn('Save o‘qilmadi', e); }
  if (!state.owned.has('damas_petrol')) state.owned.add('damas_petrol');
  if (!state.owned.has(state.vehicleId)) state.owned.add(state.vehicleId);
  state.vehicleDef = VEHICLES.find(v => v.id === state.vehicleId) || VEHICLES[0];
}

// ============================================================
// 19. HUD / MINIMAP
// ============================================================
function updateHUD(dt) {
  if (moneyEl) moneyEl.textContent = fmtMoney(state.money) + ' so‘m';
  if (speedoEl) {
    speedoEl.textContent = Math.round(Math.abs(state.speed) * 3.6) + ' KM/H';
    speedoEl.classList.toggle('show', state.inCar);
  }
  if (extraLine1) {
    const hour = Math.floor(gameTime / 3600) % 24;
    const min = Math.floor((gameTime % 3600) / 60);
    extraLine1.textContent = `Yoqilg‘i: ${state.fuel.toFixed(0)}% · ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')} · ${state.winter ? '−2°C ❄️' : '22°C ☀️'}`;
  }
  if (extraLine2) {
    if (state.job) {
      const p = state.inCar ? state.pos : avatar.pos;
      const d = Math.hypot(p.x - state.job.x, p.z - state.job.z);
      extraLine2.textContent = `${state.job.type === 'taxi' ? '🚕 Taksi' : '📦 Yetkazish'}: ${Math.round(d)} m · +${fmtMoney(state.job.reward)} so‘m`;
    } else extraLine2.textContent = '';
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0 && toastEl) toastEl.style.opacity = 0;
  }
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= 0.5) {
    if (fpsEl) fpsEl.textContent = Math.round(fpsFrames / fpsAcc);
    if (drawEl) drawEl.textContent = drawCalls;
    fpsAcc = 0; fpsFrames = 0;
  }
}

function buildMinimapBase() {
  const scale = 0.1;
  const w = Math.round(MAP.width * scale);
  const h = Math.round(MAP.depth * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const b = c.getContext('2d');
  const px = x => (x + MAP.halfW) * scale;
  const pz = z => (z + MAP.halfD) * scale;

  b.fillStyle = '#0f9fe0';
  b.fillRect(0, 0, w, h);

  b.beginPath();
  CITY_POLYGON.forEach(([x, z], i) => i ? b.lineTo(px(x), pz(z)) : b.moveTo(px(x), pz(z)));
  b.closePath();
  b.fillStyle = '#f2ead8'; b.fill();
  b.strokeStyle = '#ffffff'; b.lineWidth = 2; b.stroke();

  for (const zone of GREEN_ZONES) {
    b.beginPath();
    zone.forEach(([x, z], i) => i ? b.lineTo(px(x), pz(z)) : b.moveTo(px(x), pz(z)));
    b.closePath();
    b.fillStyle = '#d7f0cf'; b.fill();
  }

  b.lineCap = 'round'; b.lineJoin = 'round';
  const drawRuns = (main) => {
    b.strokeStyle = main ? '#5c5c66' : '#9a9aa2';
    b.lineWidth = main ? 2.2 : 1.1;
    for (const run of roadRuns) {
      if (!!run.main !== main) continue;
      b.beginPath();
      run.points.forEach(([x, z], i) => i ? b.lineTo(px(x), pz(z)) : b.moveTo(px(x), pz(z)));
      b.stroke();
    }
  };
  drawRuns(false);
  drawRuns(true);

  b.font = 'bold 13px sans-serif';
  b.textAlign = 'center';
  b.textBaseline = 'middle';
  b.lineWidth = 3;
  b.strokeStyle = '#ffffff';
  b.strokeText('11.60 km', w / 2, h - 8);
  b.fillStyle = '#0a0a0a';
  b.fillText('2.60 km', w / 2, h - 8);
  b.save();
  b.translate(14, h / 2);
  b.rotate(-Math.PI / 2);
  b.strokeText('11.60 km', 0, 0);
  b.fillText('3.40 km', 0, 0);
  b.restore();

  minimapBase = c;
}

let minimapUpdateAt = 0;
function drawMinimap() {
  if (!minimapCtx || !minimapBase || simTime - minimapUpdateAt < 0.12) return;
  minimapUpdateAt = simTime;
  const s = 0.1;
  const px = x => (x + MAP.halfW) * s;
  const pz = z => (z + MAP.halfD) * s;
  minimapCtx.drawImage(minimapBase, 0, 0);

  for (const sl of salons) {
    minimapCtx.fillStyle = '#2e6ba8';
    minimapCtx.fillRect(px(sl.x) - 3, pz(sl.z) - 3, 6, 6);
  }
  for (const st of stations) {
    minimapCtx.fillStyle = '#d94a3a';
    minimapCtx.beginPath();
    minimapCtx.arc(px(st.x), pz(st.z), 2.5, 0, Math.PI * 2);
    minimapCtx.fill();
  }
  for (const jp of jobPOIs) {
    minimapCtx.fillStyle = '#e8b400';
    minimapCtx.fillRect(px(jp.x) - 3, pz(jp.z) - 3, 6, 6);
  }
  if (state.job) {
    minimapCtx.strokeStyle = '#00e070';
    minimapCtx.lineWidth = 2;
    minimapCtx.beginPath();
    minimapCtx.arc(px(state.job.x), pz(state.job.z), 6, 0, Math.PI * 2);
    minimapCtx.stroke();
  }

  const pos = state.inCar ? state.pos : avatar.pos;
  const yaw = state.inCar ? state.yaw : avatar.yaw;
  minimapCtx.save();
  minimapCtx.translate(px(pos.x), pz(pos.z));
  minimapCtx.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
  minimapCtx.fillStyle = '#e53935';
  minimapCtx.strokeStyle = '#ffffff';
  minimapCtx.lineWidth = 1.5;
  minimapCtx.beginPath();
  minimapCtx.moveTo(0, -7);
  minimapCtx.lineTo(5, 6);
  minimapCtx.lineTo(-5, 6);
  minimapCtx.closePath();
  minimapCtx.fill();
  minimapCtx.stroke();
  minimapCtx.restore();
}

// ============================================================
// 20. HODISALAR
// ============================================================
function bindInput() {
  window.addEventListener('keydown', (e) => {
    startCityAudio();
    keys[e.code] = true;
    if (!e.repeat) pressed.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let dragging = false, lastX = 0, lastY = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (state.cameraMode !== 'orbit' || state.menuOpen) return;
    startCityAudio();
    dragging = true;
    lastX = e.clientX; lastY = e.clientY;
    renderer.domElement.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!dragging || state.cameraMode !== 'orbit') return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    // Gorizontal harakat: to‘liq 360° va undan ortiq aylanish.
    orbit.yaw -= dx * 0.006;
    orbit.pitch = clamp(orbit.pitch + dy * 0.004, -0.12, 1.28);
  });
  const stopOrbitDrag = () => { dragging = false; };
  renderer.domElement.addEventListener('pointerup', stopOrbitDrag);
  renderer.domElement.addEventListener('pointercancel', stopOrbitDrag);
  window.addEventListener('blur', stopOrbitDrag);

  renderer.domElement.addEventListener('wheel', (e) => {
    if (state.cameraMode !== 'orbit') return;
    e.preventDefault();
    orbit.dist = clamp(orbit.dist + e.deltaY * 0.012, 4.5, 28);
  }, { passive: false });

  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
}


// ============================================================
// HO'L ASFALT: real-time planar reflection + procedural puddles
// ============================================================
function makeWetRoadMaterial(color, baseRoughness) {
  const uniforms = {
    uWetReflection: { value: null },
    uReflectMatrix: { value: new THREE.Matrix4() },
    uWetTime: { value: 0 },
    uWetAmount: { value: 0.82 }
  };
  if (wetReflectionTarget) uniforms.uWetReflection.value = wetReflectionTarget.texture;
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: Math.min(baseRoughness, 0.34), metalness: 0.16,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWetReflection = uniforms.uWetReflection;
    shader.uniforms.uReflectMatrix = uniforms.uReflectMatrix;
    shader.uniforms.uWetTime = uniforms.uWetTime;
    shader.uniforms.uWetAmount = uniforms.uWetAmount;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vWetReflectCoord;\nvarying vec3 vWetWorld;\nuniform mat4 uReflectMatrix;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWetWorld = worldPosition.xyz;\nvWetReflectCoord = uReflectMatrix * worldPosition;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWetReflection;\nuniform float uWetTime;\nuniform float uWetAmount;\nvarying vec4 vWetReflectCoord;\nvarying vec3 vWetWorld;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat asphaltWear = sin(vWetWorld.x * 0.31) * cos(vWetWorld.z * 0.27);\nroughnessFactor = clamp(roughnessFactor + abs(asphaltWear) * 0.12, 0.18, 0.92);')
      .replace('#include <output_fragment>', `
        vec2 wetUV = vWetReflectCoord.xy / max(vWetReflectCoord.w, 0.0001);
        float n1 = sin(vWetWorld.x * 0.17 + uWetTime * 0.12) * cos(vWetWorld.z * 0.13 - uWetTime * 0.09);
        float n2 = sin(vWetWorld.x * 0.047 + vWetWorld.z * 0.061 + uWetTime * 0.035);
        float puddleMask = smoothstep(0.12, 0.78, n1 * 0.34 + n2 * 0.42 + 0.42);
        float edgeFade = smoothstep(0.02, 0.16, wetUV.x) * smoothstep(0.02, 0.16, wetUV.y)
                       * (1.0 - smoothstep(0.84, 0.99, wetUV.x)) * (1.0 - smoothstep(0.84, 0.99, wetUV.y));
        vec3 wetReflection = texture2D(uWetReflection, clamp(wetUV, 0.001, 0.999)).rgb;
        float grazing = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
        float reflectionMix = uWetAmount * edgeFade * (0.10 + puddleMask * 0.42 + grazing * 0.2);
        outgoingLight = mix(outgoingLight, wetReflection, clamp(reflectionMix, 0.0, 0.68));
        #include <output_fragment>
      `);
  };
  mat.customProgramCacheKey = () => 'qarshi-wet-asphalt-v1';
  wetReflectionMaterials.push(uniforms);
  return mat;
}

function setupWetReflection() {
  if (wetReflectionTarget) return;
  wetReflectionTarget = new THREE.WebGLRenderTarget(768, 768, {
    depthBuffer: true, stencilBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
  });
  wetReflectionTarget.texture.colorSpace = THREE.SRGBColorSpace;
  wetReflectionCamera = new THREE.PerspectiveCamera(65, 1, 0.5, VIEW.cameraFar);
  wetReflectionMaterials.forEach(u => { u.uWetReflection.value = wetReflectionTarget.texture; });
}

function updateWetReflection() {
  if (!renderer || !camera || !wetReflectionTarget || !wetReflectionCamera || !wetRoadMeshes.length) return;
  if ((wetFrame++ % 3) !== 0) return;
  const p = camera.position;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  wetReflectionCamera.position.set(p.x, -p.y, p.z);
  const target = new THREE.Vector3(p.x + dir.x * 30, -(p.y + dir.y * 30), p.z + dir.z * 30);
  wetReflectionCamera.up.set(0, -1, 0);
  wetReflectionCamera.lookAt(target);
  wetReflectionCamera.near = camera.near;
  wetReflectionCamera.far = camera.far;
  wetReflectionCamera.fov = camera.fov;
  wetReflectionCamera.updateProjectionMatrix();
  wetReflectionCamera.updateMatrixWorld(true);
  const bias = new THREE.Matrix4().set(
    0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1
  );
  wetReflectionMatrix.multiplyMatrices(bias, wetReflectionCamera.projectionMatrix);
  wetReflectionMatrix.multiply(wetReflectionCamera.matrixWorldInverse);
  wetReflectionMaterials.forEach(u => {
    u.uReflectMatrix.value.copy(wetReflectionMatrix);
    u.uWetTime.value = simTime;
  });
  wetRoadMeshes.forEach(m => { m.visible = false; });
  const oldTarget = renderer.getRenderTarget();
  const oldAutoClear = renderer.autoClear;
  renderer.autoClear = true;
  renderer.setRenderTarget(wetReflectionTarget);
  renderer.clear(true, true, true);
  renderer.render(scene, wetReflectionCamera);
  renderer.setRenderTarget(oldTarget);
  renderer.autoClear = oldAutoClear;
  wetRoadMeshes.forEach(m => { m.visible = true; });
}

function setupCarReflection() {
  if (carCubeCamera) scene.remove(carCubeCamera);
  if (carCubeTarget) carCubeTarget.dispose();
  carCubeTarget = new THREE.WebGLCubeRenderTarget(256, {
    type: THREE.HalfFloatType, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter
  });
  carCubeCamera = new THREE.CubeCamera(0.1, 180, carCubeTarget);
  scene.add(carCubeCamera);
  carGroup.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (m && m.isMeshPhysicalMaterial && m.clearcoat !== undefined) {
        m.envMap = carCubeTarget.texture;
        m.envMapIntensity = 1.1;
        m.needsUpdate = true;
      }
    });
  });
}

function updateCarReflection() {
  if (!carCubeCamera || !state.inCar) return;
  if ((carCubeFrame++ % 24) !== 0) return;
  carCubeCamera.position.set(state.pos.x, 1.25, state.pos.z);
  carCubeCamera.updateMatrixWorld(true);
  carGroup.visible = false;
  carCubeCamera.update(renderer, scene);
  carGroup.visible = true;
}

function buildRain() {
  const count = 520;
  rainPositions = new Float32Array(count * 6);
  rainVelocities = [];
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 90, y = Math.random() * 38 + 2, z = (Math.random() - 0.5) * 90;
    const k = i * 6;
    rainPositions[k] = x; rainPositions[k+1] = y; rainPositions[k+2] = z;
    rainPositions[k+3] = x - 0.08; rainPositions[k+4] = y - 0.75; rainPositions[k+5] = z - 0.04;
    rainVelocities.push({ x, y, z, speed: 15 + Math.random() * 10 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainLines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
    color: 0xb8d9ed, transparent: true, opacity: 0.28,
    depthWrite: false, blending: THREE.AdditiveBlending
  }));
  rainLines.frustumCulled = false;
  scene.add(rainLines);
}

function updateRain(dt) {
  if (!rainLines || !rainPositions) return;
  const cx = state.inCar ? state.pos.x : avatar.pos.x;
  const cz = state.inCar ? state.pos.z : avatar.pos.z;
  for (let i = 0; i < rainVelocities.length; i++) {
    const v = rainVelocities[i];
    v.y -= v.speed * dt;
    if (v.y < 0) { v.y = 25 + Math.random() * 18; v.x = (Math.random()-.5)*90; v.z = (Math.random()-.5)*90; }
    const k = i * 6;
    rainPositions[k] = cx + v.x; rainPositions[k+1] = v.y; rainPositions[k+2] = cz + v.z;
    rainPositions[k+3] = cx + v.x - 0.08; rainPositions[k+4] = v.y - 0.75; rainPositions[k+5] = cz + v.z - 0.04;
  }
  rainLines.geometry.attributes.position.needsUpdate = true;
}

// ============================================================
// 21. ASOSIY TSIKL
// ============================================================
function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  simTime += dt;

  if (pressed.has('KeyF')) toggleCar();
  if (pressed.has('KeyE')) interact();
  if (pressed.has('KeyC')) toggleCamera();
  if (pressed.has('KeyR')) resetToRoad();
  if (pressed.has('Escape') && state.menuOpen) closeSalonMenu();

  if (state.inCar) updateDriving(dt); else updateWalking(dt);

  updateNPCs(dt);
  updateBicycles(dt);
  updatePedestrians(dt);
  updateTrafficLights();
  checkFines();
  updateJob(dt);
  updateBoats(dt);
  updateClouds(dt);
  updateSnow(dt);
  updateFireworks(dt);
  updateCamera(dt);
  updateSky(dt);
  updateRain(dt);
  updateCarReflection();
  updateNearbyStreetLights();
  syncCarVisual();
  updateInteractions();
  updateHUD(dt);
  drawMinimap();

  updateWetReflection();
  renderer.render(scene, camera);
  drawCalls = renderer.info.render.calls;

  pressed.clear();

  if (simTime - lastSaveTime > 5) saveGame();
}

// ============================================================
// 22. ISHGA TUSHIRISH
// ============================================================
function hideLoading() {
  const l = document.getElementById('loading');
  if (l) l.classList.add('hide');
}

async function init() {
  setupRenderer();
  setupScene();
  buildSky();
  setupWetReflection();
  buildRain();

  // Sana: qish / yangi yil
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  state.winter = month === 11 || month === 0 || month === 1;
  state.newYear = (month === 11 && day >= 25) || (month === 0 && day <= 7);

  buildSea();
  buildCityGround();
  buildRoadNetwork();
  await buildExpandedOSM();
  buildIntersections();
  buildSalons();
  buildStations();
  buildJobPOIs();
  buildBoats();
  buildClouds();
  buildSnow();
  buildFireworksAssets();
  buildAvatar();
  buildBicycles();

  loadGame();
  state.yaw = SPAWN.heading;
  state.pos.set(SPAWN.x, 0, SPAWN.z);

  carGroup = new THREE.Group();
  scene.add(carGroup);
  buildPlayerCar(state.vehicleDef);
  syncCarVisual();

  ensureUI();
  buildMinimapBase();
  bindInput();
  updateSky(0);

  // Async aktivlar
  Promise.allSettled([
    buildHouses(),
    buildTrees(),
    buildLamps(),
    buildRoadSigns(),
    buildGasPumps(),
    Promise.resolve().then(buildNPCs),
    Promise.resolve().then(buildPedestrians),
    buildDisplayCars()
  ]).then(hideLoading);

  setTimeout(hideLoading, 8000);

  renderer.setAnimationLoop(animate);
}

init();
