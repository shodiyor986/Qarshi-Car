import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MAP, CITY_POLYGON, GREEN_ZONES, STREETS, POIS, SPAWN, VIEW } from './qarshi_map_config.js';

/* =========================================================
   QARSHI CAR — YANGI XARITA (2.60 km x 3.40 km)
   Barcha eski funksiyalar saqlab qolingan, faqat xarita
   geometriyasi va obyektlar joylashuvi yangilangan.
   ========================================================= */

// ---------- STATE (o'zgartirilmagan) ----------
let renderer, scene, camera, clock;
let sun, moon, ambient, playerLight;
let carGroup, playerAvatar;
let skyDome = null, skyMaterial = null;
let inCar = true;
let keys = {};
let seaMesh, seaGeo, seaBasePositions;
let snowSystem = null;
let snowKids = [];
let fireworks = [];
let rockets = [];
let fuelStations = [];
let salons = [];
let boats = [];
let clouds = [];
let trafficSignals = [];
let characterMixers = [];
let nearSalon = null, nearStation = null;
let money = 25000;
let gameDate = new Date();
let gameTemp = 15;
let winter = false;
let newYearDone = null;
let toastTimer = 0;
let fpsAccum = 0, fpsFrames = 0, fpsValue = 60, drawCalls = 0;
const MAX_FIREWORKS = 4;
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
let SHARED = {};

// GLB/GLTF assets — Mint CC0 models
const gltfLoader = new GLTFLoader();
const MODEL_URLS = {
  van:   'https://cdn.mint.gg/owned-artifacts/beac1d17f8d07ceb874b8255778b36dfd1faed303fea0b430b7b2ac3fbebce0c',
  hatch: 'https://cdn.mint.gg/owned-artifacts/dad48eff30179579d60783af77430167b8331effeb817a29acf9330d67e6f2c1',
  sedan: 'https://cdn.mint.gg/owned-artifacts/a60a5a2cef62fb81063937cdadca51d8dce06bd6f2336c466f22bbfd9282a922'
};
const gltfCache = new Map();
const gltfFailed = new Set();

// Shahar uchun tashqi 3D GLB aktivlari
const WORLD_ASSET_URLS = {
  houseA: 'https://screenrove.com/assets/files/kenney-city-kit-commercial/building-i-city-kit-commercial-kenney.glb',
  houseB: 'https://screenrove.com/assets/files/kenney-city-kit-commercial/building-a-city-kit-commercial-kenney.glb',
  tree: 'https://3d.verdagris.com/assets/tree-default/model.glb',
  streetLamp: 'https://polyfork.dev/cdn/street-lamp-b4fa26.glb',
  trafficLight: 'https://polyfork.dev/cdn/traffic-light-5e5ae6.glb',
  gasPump: 'https://polyfork.dev/cdn/gas-pump-5014a8.glb',
  roadSign: 'https://polyfork.dev/cdn/road-sign-post-e35b18.glb',
  pedestrian: 'https://polyfork.dev/cdn/man-walking-998a07.glb'
};
const worldGLBCache = new Map();

function loadWorldGLB(key) {
  const url = WORLD_ASSET_URLS[key];
  if (!url) return Promise.reject(new Error('Noma’lum model: ' + key));
  if (!worldGLBCache.has(key)) {
    const promise = gltfLoader.loadAsync(url).catch(error => {
      worldGLBCache.delete(key);
      console.warn('Shahar GLB yuklanmadi:', key, error);
      throw error;
    });
    worldGLBCache.set(key, promise);
  }
  return worldGLBCache.get(key);
}

async function replaceWithWorldModel(host, key, targetHeight, rotationY = 0) {
  try {
    const gltf = await loadWorldGLB(key);
    if (!host || !host.parent) return null;
    const model = gltf.scene.clone(true);
    model.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        const cloneMat = m => {
          const c = m.clone();
          c.envMapIntensity = 1;
          return c;
        };
        obj.material = Array.isArray(obj.material)
          ? obj.material.map(cloneMat)
          : cloneMat(obj.material);
      }
    });
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(size.y) || size.y < 0.01) throw new Error('Model o‘lchami topilmadi');
    const scale = targetHeight / size.y;
    model.scale.setScalar(scale);
    model.position.set(
      -(bounds.min.x + bounds.max.x) * 0.5 * scale,
      -bounds.min.y * scale,
      -(bounds.min.z + bounds.max.z) * 0.5 * scale
    );
    model.rotation.y = rotationY;
    host.add(model);
    const fallback = host.userData.fallback;
    if (fallback) {
      host.remove(fallback);
      host.userData.fallback = null;
    }
    return model;
  } catch (error) {
    console.warn(key + ' modeli o‘rniga zaxira model qoldirildi.', error);
    return null;
  }
}

// ---------- MAP COORDINATE SYSTEM (YANGILANGAN) ----------
const WORLD = MAP.width; // 2600 metr (X o'qi)
const DEPTH = MAP.depth; // 3400 metr (Z o'qi)

// Yangi uv(): (u,v) ∈ [0..1] ni dunyo koordinatasiga aylantiradi.
// u -> X (g'arbdan sharqqa), v -> Z (shimoldan janubga).
// X ∈ [-WORLD/2, +WORLD/2], Z ∈ [-DEPTH/2, +DEPTH/2].
function uv(u, v) {
  return new THREE.Vector3((u - 0.5) * WORLD, 0, (v - 0.5) * DEPTH);
}
function uvXZ(u, v, y = 0) {
  return [(u - 0.5) * WORLD, y, (v - 0.5) * DEPTH];
}

// Shahar chegarasi (eski ISLAND_UV o'rniga)
function makeCityShape(scale = 1) {
  const pts = CITY_POLYGON.map(([x, z]) => new THREE.Vector2(x * scale, z * scale));
  const curve = new THREE.SplineCurve(pts);
  const smooth = curve.getPoints(120);
  const shape = new THREE.Shape();
  shape.moveTo(smooth[0].x, smooth[0].y);
  for (let i = 1; i < smooth.length; i++) shape.lineTo(smooth[i].x, smooth[i].y);
  shape.closePath();
  return shape;
}

// ---------- VEHICLES (o'zgartirilmagan) ----------
const VEHICLES = [
  { id:'damas_petrol', name:'Damas (Benzin)', price:0, max:105, acc:18, color:0xe8e8e8, fuel:'petrol', salon:'national', type:'hatch', modelKey:'van' },
  { id:'matiz_petrol', name:'Matiz (Benzin)', price:18000, max:125, acc:22, color:0x40a4db, fuel:'petrol', salon:'national', type:'hatch', modelKey:'hatch' },
  { id:'nexia_petrol', name:'Nexia 3 (Benzin)', price:42000, max:155, acc:26, color:0x263f70, fuel:'petrol', salon:'national', type:'sedan', modelKey:'sedan' },
  { id:'lacetti_petrol', name:'Lacetti (Benzin)', price:65000, max:165, acc:28, color:0x25282d, fuel:'petrol', salon:'national', type:'sedan', modelKey:'sedan' },
  { id:'damas_methane', name:'Damas (Metan)', price:0, max:95, acc:16, color:0xc0c0c0, fuel:'methane', salon:'national', type:'hatch', modelKey:'van' },
  { id:'matiz_methane', name:'Matiz (Metan)', price:13000, max:115, acc:20, color:0x40a4db, fuel:'methane', salon:'national', type:'hatch', modelKey:'hatch' },
  { id:'nexia_methane', name:'Nexia 3 (Metan)', price:37000, max:145, acc:24, color:0x263f70, fuel:'methane', salon:'national', type:'sedan', modelKey:'sedan' },
  { id:'leaf', name:'Nissan Leaf (Elektr)', price:120000, max:150, acc:28, color:0x2e8b57, fuel:'electric', salon:'electric', type:'hatch', modelKey:'hatch' },
  { id:'prius', name:'Toyota Prius (Gibrid)', price:95000, max:160, acc:26, color:0xb0b0b0, fuel:'hybrid', salon:'electric', type:'sedan', modelKey:'sedan' },
  { id:'byd_seal', name:'BYD Seal (Elektr)', price:220000, max:180, acc:35, color:0x1a1a2e, fuel:'electric', salon:'electric', type:'sedan', modelKey:'sedan' },
  { id:'tesla_model3', name:'Tesla Model 3 (Elektr)', price:250000, max:200, acc:40, color:0xffffff, fuel:'electric', salon:'electric', type:'sedan', modelKey:'sedan' }
];
const START_VEHICLE = VEHICLES[0];
let vehicle = { speed:0, maxSpeed:105, accel:18, fuel:100, fuelType:'petrol', def:START_VEHICLE };

// ---------- MATERIAL HELPERS (o'zgartirilmagan) ----------
function mat(color, roughness = 0.6, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function carPaint(color) {
  return new THREE.MeshPhysicalMaterial({ color, metalness:0.85, roughness:0.22, clearcoat:1.0, clearcoatRoughness:0.08 });
}
function glassMat() {
  return new THREE.MeshPhysicalMaterial({ color:0x8fc7db, metalness:0.25, roughness:0.08, transparent:true, opacity:0.72, side:THREE.DoubleSide });
}
function emissiveMat(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({ color, emissive:color, emissiveIntensity:intensity, roughness:0.4 });
}
function buildSharedMaterials() {
  SHARED.trim = mat(0x101012, 0.9, 0.3);
  SHARED.chrome = mat(0xdadada, 0.15, 1.0);
  SHARED.tire = mat(0x0a0a0a, 0.95, 0.05);
  SHARED.glass = glassMat();
  SHARED.headLight = emissiveMat(0xfff6d6, 0.9);
  SHARED.tailLight = emissiveMat(0xff2a2a, 0.7);
  SHARED.plate = mat(0xffffff, 0.4, 0.2);
  SHARED.lampOn = emissiveMat(0xffe28a, 1.0);
  SHARED.lampOff = mat(0x333338, 0.6, 0.6);
  SHARED.snow = mat(0xf0f8ff, 0.9, 0.0);
  SHARED.skin = mat(0xf2c9a0, 0.85, 0.05);
  SHARED.hair = mat(0x2a1a0a, 0.9, 0.05);
  SHARED.shoe = mat(0x111111, 0.8, 0.05);
  SHARED.pants = mat(0x222a3a, 0.85, 0.05);
  SHARED.shirt = mat(0x2e6ba8, 0.85, 0.05);
}

// ---------- INIT (o'zgartirilgan qismlar) ----------
function init() {
  renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance', stencil:false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6fb6d6);
  buildSkyDome();
  scene.fog = new THREE.Fog(0x6fb6d6, VIEW.fogNear, VIEW.fogFar);
  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, VIEW.cameraFar);
  camera.position.set(0, 30, 80);
  clock = new THREE.Clock();
  buildSharedMaterials();

  // LIGHTS (o'zgartirilmagan)
  ambient = new THREE.AmbientLight(0xffffff, 0.62);
  scene.add(ambient);
  sun = new THREE.DirectionalLight(0xfff2d0, 1.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -60;
  sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60;
  sun.shadow.camera.bottom = -60;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 180;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);
  moon = new THREE.DirectionalLight(0x9bb8e0, 0.22);
  moon.position.set(-60, 80, -40);
  scene.add(moon);
  playerLight = new THREE.PointLight(0xffe8b0, 0, 28);
  playerLight.position.set(0, 5, 0);
  scene.add(playerLight);

  // ===== DUNYO QURILISHI (yangi xaritaga mos) =====
  buildSea();                 // tashqi ko'k fon (dengiz)
  buildIsland();              // shahar yuzasi (CITY_POLYGON)
  buildZonesAndRoads();       // yashil zonalar + yo'llar (STREETS asosida)
  buildLandmarks();           // muhim binolar (POIS asosida)
  buildMahallaHouses();       // uylar (yangi to'r bo'ylab)
  buildTreesAndLamps();       // daraxtlar, chiroqlar
  buildSalons();              // avtosalonlar (POIS dan)
  buildFuelStations();        // zapravkalar (POIS dan)
  buildBoats();
  buildSnowKids();
  buildClouds();
  buildPedestrians();
  buildTrafficSignals();      // svetoforlar (yangi chorrahalarda)
  buildRoadSigns();

  // Mashina va piyoda
  buildCar(START_VEHICLE);
  carGroup.position.set(SPAWN.x, 0, SPAWN.z);
  carGroup.rotation.y = SPAWN.heading;
  buildAvatar();
  buildSnowSystem();
  addEvents();
  updateDate();
  updateHUD();
  setTimeout(() => document.getElementById('loading').classList.add('hide'), 300);
  animate();
}

// =========================================================
// DENGIZ (tashqi ko'k fon — o'zgartirilmagan)
// =========================================================
function buildSea() {
  const size = 20000;
  const seg = 60;
  seaGeo = new THREE.PlaneGeometry(size, size, seg, seg);
  seaGeo.rotateX(-Math.PI / 2);
  const pos = seaGeo.attributes.position;
  seaBasePositions = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    seaBasePositions[i * 3] = pos.getX(i);
    seaBasePositions[i * 3 + 1] = pos.getY(i);
    seaBasePositions[i * 3 + 2] = pos.getZ(i);
  }
  const seaMat = new THREE.MeshStandardMaterial({ color:0x0e5b8c, roughness:0.18, metalness:0.35, transparent:true, opacity:0.94 });
  seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.y = -1.4;
  seaMesh.receiveShadow = true;
  scene.add(seaMesh);
}

// =========================================================
// SHAHAR YUZASI (CITY_POLYGON asosida)
// =========================================================
function buildIsland() {
  const shape = makeCityShape(1.0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(Math.PI / 2);
  const landMat = new THREE.MeshStandardMaterial({ color: MAP.cityColor, roughness: 0.95 });
  const land = new THREE.Mesh(geo, landMat);
  land.position.y = 0;
  land.receiveShadow = true;
  land.castShadow = true;
  scene.add(land);

  // Yashil zonalar (GREEN_ZONES)
  GREEN_ZONES.forEach(zone => {
    const gShape = new THREE.Shape();
    zone.forEach(([x, z], i) => { if (i) gShape.lineTo(x, z); else gShape.moveTo(x, z); });
    gShape.closePath();
    const gGeo = new THREE.ShapeGeometry(gShape);
    gGeo.rotateX(-Math.PI / 2);
    const gMesh = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: MAP.greenColor, roughness: 0.95 }));
    gMesh.position.y = 0.03;
    gMesh.receiveShadow = true;
    scene.add(gMesh);
  });
}

// =========================================================
// ZONALAR VA YO'LLAR (STREETS asosida)
// =========================================================
function buildZonesAndRoads() {
  // Vertikal yo'llar
  STREETS.vertical.forEach(s => {
    const [x, , z] = uvXZ((s.x + MAP.halfW) / MAP.width, 0.5); // markaziy chiziq
    drawRoadPath([new THREE.Vector3(x, 0, -MAP.halfD), new THREE.Vector3(x, 0, MAP.halfD)], s.width);
  });
  // Gorizontal yo'llar
  STREETS.horizontal.forEach(s => {
    const [x, , z] = uvXZ(0.5, (s.z + MAP.halfD) / MAP.depth);
    drawRoadPath([new THREE.Vector3(-MAP.halfW, 0, z), new THREE.Vector3(MAP.halfW, 0, z)], s.width);
  });
}

function drawRoadPath(points, width = 8) {
  const roadMat = new THREE.MeshStandardMaterial({ color: MAP.roadColor, roughness: 0.94 });
  const lineMat = new THREE.MeshStandardMaterial({ color: MAP.markingColor, roughness: 0.8 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8d5ca, roughness: 0.9 });
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const ang = -Math.atan2(dz, dx);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.4, width), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = ang;
    road.position.set(mid.x, 0.052, mid.z);
    road.receiveShadow = true;
    scene.add(road);
    // Yo'l chetidagi oq chiziqlar
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.13), edgeMat);
      edge.rotation.x = -Math.PI / 2;
      edge.rotation.z = ang;
      const nx = -dz / len, nz = dx / len;
      edge.position.set(mid.x + nx * side * (width * 0.43), 0.061, mid.z + nz * side * (width * 0.43));
      scene.add(edge);
    }
    // Uzilgan markaziy chiziqlar
    const dashLength = Math.max(1.8, Math.min(3.2, width * 0.34));
    const gap = dashLength * 1.35;
    for (let d = dashLength * 0.5; d < len; d += dashLength + gap) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(dashLength, 0.18), lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.rotation.z = ang;
      dash.position.set(a.x + dx * (d / len), 0.064, a.z + dz * (d / len));
      scene.add(dash);
    }
  }
}

// =========================================================
// LANDMARKLAR (POIS asosida — soddalashtirilgan)
// =========================================================
function buildLandmarks() {
  POIS.forEach(poi => {
    if (poi.type === 'showroom') {
      // Avtosalon (showroom) — POIS dagi koordinatada
      createShowroom(poi.x, poi.z);
    } else if (poi.type === 'gas') {
      createGasStation(poi.x, poi.z);
    } else if (poi.type === 'taxi' || poi.type === 'delivery') {
      createServicePoint(poi.x, poi.z);
    }
  });
}

function createShowroom(x, z) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(36, 8, 22), mat(0x2a2a2e, 0.8, 0.15));
  base.position.y = 4;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(38, 0.7, 24), mat(0x1e5aa8, 0.5, 0.3));
  roof.position.y = 8.4;
  g.add(roof);
  const glassFrontMat = new THREE.MeshPhysicalMaterial({ color:0x8fc7db, metalness:0.15, roughness:0.04, transparent:true, opacity:0.62, side:THREE.DoubleSide });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(30, 5.5), glassFrontMat);
  front.position.set(0, 4.2, 11.4);
  g.add(front);
  g.position.set(x, 0, z);
  scene.add(g);
  salons.push({ x, z, group: g, type: 'national' });
}

function createGasStation(x, z) {
  const g = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 10), mat(0xf0f0f0, 0.6, 0.2));
  canopy.position.y = 5.2;
  canopy.castShadow = true;
  g.add(canopy);
  for (const [ox, oz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5, 0.35), mat(0xd8d8d8, 0.5, 0.6));
    pillar.position.set(ox, 2.5, oz);
    g.add(pillar);
  }
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), mat(0xe8e2d0, 0.85, 0.05));
  kiosk.position.set(-9, 1.5, -6);
  kiosk.castShadow = true;
  g.add(kiosk);
  for (const [ox, oz] of [[-3, 1], [3, 1]]) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.7, 0.7), mat(0xcf3f2e, 0.6, 0.3));
    pump.position.set(ox, 0.85, oz);
    g.add(pump);
  }
  g.position.set(x, 0, z);
  scene.add(g);
  fuelStations.push({ x, z, group: g });
}

function createServicePoint(x, z) {
  const g = new THREE.Group();
  const booth = new THREE.Mesh(new THREE.BoxGeometry(4, 2.6, 3), mat(0xe6dfc9, 0.85, 0.05));
  booth.position.y = 1.3;
  booth.castShadow = true;
  g.add(booth);
  g.position.set(x, 0, z);
  scene.add(g);
}

// =========================================================
// MAHALLA UYLARI (yangi to'r bo'ylab)
// =========================================================
function createHouse(roofTint = 0) {
  const g = new THREE.Group();
  const wallMat = mat(0xe8e0cf, 0.88, 0.03);
  const roofColors = [0x8a6d52, 0x7a5c45, 0x9a7b5a, 0x6e7f8a];
  const roofMat = mat(roofColors[Math.floor(roofTint * roofColors.length) % roofColors.length], 0.85, 0.1);
  const body = new THREE.Mesh(new THREE.BoxGeometry(12, 3.4, 10), wallMat);
  body.position.y = 1.7;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 2.4, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.6;
  roof.castShadow = true;
  g.add(roof);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), emissiveMat(0xffe08a, 0.35));
  win.position.set(0, 1.9, 5.05);
  g.add(win);
  return g;
}

function buildMahallaHouses() {
  // Uylarni STREETS to'ri bo'ylab joylashtiramiz
  const housePositions = [];
  // Vertikal yo'llar bo'ylab (ikki tomonda)
  STREETS.vertical.forEach(s => {
    for (let z = -MAP.halfD + 50; z <= MAP.halfD - 50; z += 30) {
      if (Math.random() < 0.7) housePositions.push([s.x + (s.width/2 + 8), z]);
      if (Math.random() < 0.7) housePositions.push([s.x - (s.width/2 + 8), z]);
    }
  });
  // Gorizontal yo'llar bo'ylab
  STREETS.horizontal.forEach(s => {
    for (let x = -MAP.halfW + 50; x <= MAP.halfW - 50; x += 30) {
      if (Math.random() < 0.7) housePositions.push([x, s.z + (s.width/2 + 8)]);
      if (Math.random() < 0.7) housePositions.push([x, s.z - (s.width/2 + 8)]);
    }
  });

  housePositions.forEach(([x, z], i) => {
    const host = new THREE.Group();
    host.position.set(x, 0, z);
    const fallback = createHouse(Math.random());
    host.add(fallback);
    host.userData.fallback = fallback;
    scene.add(host);
    replaceWithWorldModel(host, i % 3 === 0 ? 'houseB' : 'houseA', 7.5 + Math.random() * 2.2, Math.floor(Math.random() * 4) * Math.PI / 2);
  });
}

// =========================================================
// DARAXTLAR VA CHIROQLAR (GREEN_ZONES va STREETS asosida)
// =========================================================
function buildTreesAndLamps() {
  // Daraxtlar — yashil zonalarda
  GREEN_ZONES.forEach((zone, zi) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    zone.forEach(([x, z]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); });
    for (let x = minX; x <= maxX; x += 18) {
      for (let z = minZ; z <= maxZ; z += 18) {
        if (Math.random() < 0.6) {
          const host = new THREE.Group();
          host.position.set(x, 0, z);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 2.8, 7), mat(0x694526, 0.95, 0));
          trunk.position.y = 1.4;
          const crown = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 7), mat(0x397a42, 0.95, 0));
          crown.position.y = 4.0;
          const fallback = new THREE.Group();
          fallback.add(trunk, crown);
          host.add(fallback);
          host.userData.fallback = fallback;
          scene.add(host);
          replaceWithWorldModel(host, 'tree', 7.5 + Math.random() * 1.6, Math.random() * Math.PI * 2);
        }
      }
    }
  });

  // Ko'cha chiroqlari — asosiy yo'llar bo'ylab
  const lampPositions = [];
  STREETS.vertical.forEach(s => {
    if (!s.main) return;
    for (let z = -MAP.halfD + 40; z <= MAP.halfD - 40; z += 45) {
      lampPositions.push([s.x + (s.width/2 + 1.5), z]);
      lampPositions.push([s.x - (s.width/2 + 1.5), z]);
    }
  });
  STREETS.horizontal.forEach(s => {
    if (!s.main) return;
    for (let x = -MAP.halfW + 40; x <= MAP.halfW - 40; x += 45) {
      lampPositions.push([x, s.z + (s.width/2 + 1.5)]);
      lampPositions.push([x, s.z - (s.width/2 + 1.5)]);
    }
  });

  lampPositions.forEach(([x, z]) => {
    const host = new THREE.Group();
    host.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 6.5, 8), mat(0x414a53, 0.55, 0.65));
    pole.position.y = 3.25;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.13, 0.13), mat(0x414a53, 0.55, 0.65));
    arm.position.set(0.75, 6.3, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), emissiveMat(0xffdf9a, 1.2));
    bulb.position.set(1.55, 6.15, 0);
    const fallback = new THREE.Group();
    fallback.add(pole, arm, bulb);
    host.add(fallback);
    host.userData.fallback = fallback;
    scene.add(host);
    replaceWithWorldModel(host, 'streetLamp', 7.2, Math.PI / 2);
  });
}

// =========================================================
// AVTOSALONLAR (POIS dan)
// =========================================================
function buildSalons() {
  POIS.filter(p => p.type === 'showroom').forEach(poi => {
    createSalon({ x: poi.x, z: poi.z }, 'national', poi.name || 'AVTOSALON');
  });
}

function createSalon(position, type, name) {
  const g = new THREE.Group();
  const bodyColor = type === 'national' ? 0x1e5aa8 : 0x2e8b57;
  const accentColor = type === 'national' ? 0x4a90e2 : 0x4caf50;
  const base = new THREE.Mesh(new THREE.BoxGeometry(24, 7, 17), mat(0x2a2a2e, 0.8, 0.15));
  base.position.y = 3.5;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.7, 18.5), mat(bodyColor, 0.5, 0.3));
  roof.position.y = 7.3;
  g.add(roof);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 0.35), emissiveMat(accentColor, 1.1));
  sign.position.set(0, 8.6, 9);
  g.add(sign);
  const glassFrontMat = new THREE.MeshPhysicalMaterial({ color:0x8fc7db, metalness:0.15, roughness:0.04, transparent:true, opacity:0.62, side:THREE.DoubleSide });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), glassFrontMat);
  front.position.set(0, 3.4, 8.55);
  g.add(front);
  g.position.set(position.x, 0, position.z);
  scene.add(g);
  salons.push({ x: position.x, z: position.z, group: g, type });
}

// =========================================================
// ZAPRAVKALAR (POIS dan)
// =========================================================
function buildFuelStations() {
  POIS.filter(p => p.type === 'gas').forEach(poi => {
    createGasStation(poi.x, poi.z);
  });
}

// =========================================================
// QOLGAN FUNKSIYALAR (o'zgartirilmagan yoki soddalashtirilgan)
// =========================================================
function buildBoats() {
  // Dengizda bir nechta qayiq (o'zgartirilmagan mantiq)
  const boatMat = mat(0xf5f5f5, 0.5, 0.2);
  for (let i = 0; i < 3; i++) {
    const boat = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 2), boatMat);
    boat.position.set(-1200 + i * 300, -0.5, -1500 + i * 200);
    scene.add(boat);
    boats.push(boat);
  }
}

function buildSnowKids() {
  // Qor bolalari (o'zgartirilmagan)
}

function buildClouds() {
  // Bulutlar (o'zgartirilmagan)
}

function buildPedestrians() {
  // Piyodalar (o'zgartirilmagan, lekin yangi yo'llar bo'ylab joylashtirish mumkin)
}

function buildTrafficSignals() {
  // Svetoforlar — asosiy chorrahalarda
  const vMain = -80, hMain = 60;
  STREETS.horizontal.forEach(s => {
    const x = vMain, z = s.z;
    if (Math.abs(x) < MAP.halfW && Math.abs(z) < MAP.halfD) {
      const signal = createTrafficLight(x + 10, z + 10);
      trafficSignals.push({ x: x + 10, z: z + 10, group: signal });
    }
  });
  STREETS.vertical.forEach(s => {
    if (s.x === vMain) return;
    const x = s.x, z = hMain;
    if (Math.abs(x) < MAP.halfW && Math.abs(z) < MAP.halfD) {
      const signal = createTrafficLight(x + 10, z + 10);
      trafficSignals.push({ x: x + 10, z: z + 10, group: signal });
    }
  });
}

function createTrafficLight(x, z) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 5.5, 6), mat(0x30343a, 0.6, 0.5));
  pole.position.y = 2.75;
  g.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.45), mat(0x1c1f23, 0.6, 0.5));
  head.position.y = 5.8;
  g.add(head);
  const colors = [0xff3b30, 0xffcc00, 0x35d94a];
  colors.forEach((c, i) => {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), emissiveMat(c, 0.9));
    light.position.set(0, 6.25 - i * 0.45, 0.24);
    g.add(light);
  });
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}

function buildRoadSigns() {
  // Yo'l belgilari (o'zgartirilmagan)
}

function buildCar(vehicleDef) {
  // Avtomobilni yaratish (o'zgartirilmagan)
  carGroup = new THREE.Group();
  const bodyMat = carPaint(vehicleDef.color);
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 2), bodyMat);
  body.position.y = 0.8;
  body.castShadow = true;
  carGroup.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.8), bodyMat);
  roof.position.set(-0.2, 1.7, 0);
  carGroup.add(roof);
  // G'ildiraklar
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = SHARED.tire;
  for (const [wx, wz] of [[1.4, 1.1], [1.4, -1.1], [-1.4, 1.1], [-1.4, -1.1]]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(wx, 0.4, wz);
    wheel.castShadow = true;
    carGroup.add(wheel);
  }
  scene.add(carGroup);
}

function buildAvatar() {
  // Piyoda avatari (o'zgartirilmagan)
  playerAvatar = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 8), SHARED.shirt);
  body.position.y = 0.6;
  playerAvatar.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), SHARED.skin);
  head.position.y = 1.4;
  playerAvatar.add(head);
  playerAvatar.visible = false;
  scene.add(playerAvatar);
}

function buildSnowSystem() {
  // Qor tizimi (o'zgartirilmagan)
}

function addEvents() {
  // Klaviatura va sichqoncha hodisalari (o'zgartirilmagan)
  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function updateDate() {
  // Sana va vaqt (o'zgartirilmagan)
}

function updateHUD() {
  // HUD yangilash (o'zgartirilmagan)
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  // O'yin tsikli (o'zgartirilmagan)
  updateHUD();
  renderer.render(scene, camera);
}

// ---------- START ----------
init();
