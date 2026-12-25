import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* =========================================================
   QARSHI CAR — HILOL XARITASI 3D OLAM
   Rasm bo‘yicha: qizil chiziq ichi — quruqlik (Hilol),
   tashqarisi — dengiz.
   ========================================================= */

// ---------- STATE ----------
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

// Perf
let fpsAccum = 0, fpsFrames = 0, fpsValue = 60, drawCalls = 0;
const MAX_FIREWORKS = 4;

// Reusable
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

let SHARED = {};

// GLB/GLTF assets — Mint CC0 models (textures embedded in each GLB).
// Damas uses a realistic minivan, Matiz/Leaf use a compact hatchback,
// and sedan-class vehicles use a realistic four-door sedan.
const gltfLoader = new GLTFLoader();
const MODEL_URLS = {
  van: 'https://cdn.mint.gg/owned-artifacts/beac1d17f8d07ceb874b8255778b36dfd1faed303fea0b430b7b2ac3fbebce0c',
  hatch: 'https://cdn.mint.gg/owned-artifacts/dad48eff30179579d60783af77430167b8331effeb817a29acf9330d67e6f2c1',
  sedan: 'https://cdn.mint.gg/owned-artifacts/a60a5a2cef62fb81063937cdadca51d8dce06bd6f2336c466f22bbfd9282a922'
};
const gltfCache = new Map();
const gltfFailed = new Set();

// Shahar uchun tashqi 3D GLB aktivlari. Barchasi alohida yuklanadi,
// xotirada keshlanadi va yuklanmasa geometrik zaxira model qoladi.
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
          ? obj.material.map(cloneMat) : cloneMat(obj.material);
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

// ---------- MAP COORDINATE SYSTEM ----------
// Image normalized (u,v) in [0..1] -> world (x,z)
const WORLD = 900;
function uv(u, v) {
  return new THREE.Vector3((u - 0.5) * WORLD, 0, (v - 0.5) * WORLD);
}
function uvXZ(u, v, y = 0) {
  return [(u - 0.5) * WORLD, y, (v - 0.5) * WORLD];
}

// Qizil chiziq (qirg‘oq) nuqtalari — rasmga moslab olingan
const ISLAND_UV = [
  [0.47, 0.07], [0.56, 0.055], [0.66, 0.07], [0.76, 0.10],
  [0.85, 0.17], [0.90, 0.28], [0.92, 0.42], [0.92, 0.56],
  [0.90, 0.68], [0.86, 0.79], [0.81, 0.88], [0.70, 0.93],
  [0.56, 0.95], [0.44, 0.95], [0.32, 0.92], [0.20, 0.86],
  [0.12, 0.76], [0.07, 0.63], [0.07, 0.49], [0.11, 0.36],
  [0.18, 0.25], [0.28, 0.15], [0.38, 0.095]
];

// Landmarklar (rasmdagi yozuvlar)
const LANDMARKS = [
  { id:'qurilish1', name:'Hilol Osiyo qurilish mollari', icon:'🏗️', u:0.485, v:0.225, type:'warehouse' },
  { id:'qurilish2', name:'Hilol Qarshi tum. Qurilish mollari', icon:'🧱', u:0.435, v:0.39, type:'warehouse' },
  { id:'bekobod',   name:'Bekobod mahalla', icon:'🏘️', u:0.68, v:0.175, type:'mahalla' },
  { id:'maktab',    name:'2-son kasb hunar maktabi', icon:'🎓', u:0.135, v:0.63, type:'school' },
  { id:'market',    name:'Hilol Market', icon:'🛒', u:0.44, v:0.66, type:'market' },
  { id:'masjid',    name:'Hilol Jomiy Masjidi', icon:'🕌', u:0.34, v:0.71, type:'mosque' },
  { id:'dorixona',  name:'Dorixona / Do‘kon', icon:'💊', u:0.505, v:0.725, type:'shop' }
];

// ---------- VEHICLES ----------
const VEHICLES = [
  { id:'damas_petrol',   name:'Damas (Benzin)',    price:0,      max:105, acc:18, color:0xe8e8e8, fuel:'petrol',   salon:'national', type:'hatch', modelKey:'van' },
  { id:'matiz_petrol',   name:'Matiz (Benzin)',    price:18000,  max:125, acc:22, color:0x40a4db, fuel:'petrol',   salon:'national', type:'hatch', modelKey:'hatch' },
  { id:'nexia_petrol',   name:'Nexia 3 (Benzin)',  price:42000,  max:155, acc:26, color:0x263f70, fuel:'petrol',   salon:'national', type:'sedan', modelKey:'sedan' },
  { id:'lacetti_petrol', name:'Lacetti (Benzin)',  price:65000,  max:165, acc:28, color:0x25282d, fuel:'petrol',   salon:'national', type:'sedan', modelKey:'sedan' },
  { id:'damas_methane',  name:'Damas (Metan)',     price:0,      max:95,  acc:16, color:0xc0c0c0, fuel:'methane',  salon:'national', type:'hatch', modelKey:'van' },
  { id:'matiz_methane',  name:'Matiz (Metan)',     price:13000,  max:115, acc:20, color:0x40a4db, fuel:'methane',  salon:'national', type:'hatch', modelKey:'hatch' },
  { id:'nexia_methane',  name:'Nexia 3 (Metan)',   price:37000,  max:145, acc:24, color:0x263f70, fuel:'methane',  salon:'national', type:'sedan', modelKey:'sedan' },
  { id:'leaf',           name:'Nissan Leaf (Elektr)', price:120000, max:150, acc:28, color:0x2e8b57, fuel:'electric', salon:'electric', type:'hatch', modelKey:'hatch' },
  { id:'prius',          name:'Toyota Prius (Gibrid)',price:95000,  max:160, acc:26, color:0xb0b0b0, fuel:'hybrid',   salon:'electric', type:'sedan', modelKey:'sedan' },
  { id:'byd_seal',       name:'BYD Seal (Elektr)',   price:220000, max:180, acc:35, color:0x1a1a2e, fuel:'electric', salon:'electric', type:'sedan', modelKey:'sedan' },
  { id:'tesla_model3',   name:'Tesla Model 3 (Elektr)',price:250000,max:200, acc:40, color:0xffffff, fuel:'electric', salon:'electric', type:'sedan', modelKey:'sedan' }
];
const START_VEHICLE = VEHICLES[0];

let vehicle = { speed:0, maxSpeed:105, accel:18, fuel:100, fuelType:'petrol', def:START_VEHICLE };

// ---------- MATERIAL HELPERS ----------
function mat(color, roughness = 0.6, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function carPaint(color) {
  return new THREE.MeshPhysicalMaterial({
    color, metalness: 0.85, roughness: 0.22,
    clearcoat: 1.0, clearcoatRoughness: 0.08
  });
}
function glassMat() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x8fc7db, metalness: 0.25, roughness: 0.08,
    transparent: true, opacity: 0.72, side: THREE.DoubleSide
  });
}
function emissiveMat(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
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

// ---------- INIT ----------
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
  scene.fog = new THREE.Fog(0x6fb6d6, 160, 520);

  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 900);
  camera.position.set(0, 30, 80);

  clock = new THREE.Clock();
  buildSharedMaterials();

  // LIGHTS (optimallashtirilgan: 3 ta asosiy)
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

  // ===== DUNYO QURILISHI =====
  buildSea();
  buildIsland();
  buildZonesAndRoads();
  buildLandmarks();
  buildMahallaHouses();
  buildTreesAndLamps();
  buildSalons();
  buildFuelStations();
  buildBoats();
  buildSnowKids();
  buildClouds();
  buildPedestrians();
  buildTrafficSignals();
  buildRoadSigns();

  // Mashina va piyoda
  buildCar(START_VEHICLE);
  carGroup.position.copy(uv(0.455, 0.55));
  carGroup.rotation.y = Math.PI;

  buildAvatar();
  buildSnowSystem();

  addEvents();
  updateDate();
  updateHUD();

  setTimeout(() => document.getElementById('loading').classList.add('hide'), 300);
  animate();
}

// =========================================================
// DENGIZ (qizil chiziqdan tashqarisi)
// =========================================================
function buildSea() {
  // Katta tekislik + to‘lqinli vertex animatsiya
  const size = 2600;
  const seg = 50;
  seaGeo = new THREE.PlaneGeometry(size, size, seg, seg);
  seaGeo.rotateX(-Math.PI / 2);

  const pos = seaGeo.attributes.position;
  seaBasePositions = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    seaBasePositions[i * 3] = pos.getX(i);
    seaBasePositions[i * 3 + 1] = pos.getY(i);
    seaBasePositions[i * 3 + 2] = pos.getZ(i);
  }

  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x0e5b8c,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.94
  });
  seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.y = -1.4;
  seaMesh.receiveShadow = true;
  scene.add(seaMesh);

  // Qirg‘oq bo‘yi sayoz suv / ko‘pik halqasi
  const shoreShape = makeIslandShape(1.045);
  const shoreGeo = new THREE.ShapeGeometry(shoreShape);
  shoreGeo.rotateX(-Math.PI / 2);
  const shoreMat = new THREE.MeshBasicMaterial({
    color: 0x7fd4f0, transparent: true, opacity: 0.55, depthWrite: false
  });
  const shore = new THREE.Mesh(shoreGeo, shoreMat);
  shore.position.y = -1.15;
  scene.add(shore);
}

// =========================================================
// OROL (Hilol quruqligi — qizil chiziq ichi)
// =========================================================
function makeIslandShape(scale = 1) {
  const pts = ISLAND_UV.map(([u, v]) => {
    const [x, , z] = uvXZ(0.5 + (u - 0.5) * scale, 0.5 + (v - 0.5) * scale);
    return new THREE.Vector2(x, z);
  });
  const curve = new THREE.SplineCurve(pts);
  const smooth = curve.getPoints(120);
  const shape = new THREE.Shape();
  shape.moveTo(smooth[0].x, smooth[0].y);
  for (let i = 1; i < smooth.length; i++) shape.lineTo(smooth[i].x, smooth[i].y);
  shape.closePath();
  return shape;
}

function buildIsland() {
  // Quruqlik qatlami (ExtrudeGeometry pastga)
  const shape = makeIslandShape(1.0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4,
    bevelEnabled: false,
    curveSegments: 6
  });
  geo.rotateX(Math.PI / 2); // shape XY -> XZ, extrude pastga (-Y)

  const landMat = new THREE.MeshStandardMaterial({
    color: 0xcfc3a4, // qumli / ochiq tuproq
    roughness: 0.95
  });
  const land = new THREE.Mesh(geo, landMat);
  land.position.y = 0;
  land.receiveShadow = true;
  land.castShadow = true;
  scene.add(land);

  // Yashil maysa ustki qatlam (ichki hududlar)
  const grassShape = makeIslandShape(0.995);
  const grassGeo = new THREE.ShapeGeometry(grassShape, 6);
  grassGeo.rotateX(-Math.PI / 2);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x8fb56b, roughness: 0.95 });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.position.y = 0.02;
  grass.receiveShadow = true;
  scene.add(grass);
}

// =========================================================
// ZONALAR, DALALAR, DARYO, YO‘LLAR
// =========================================================
function buildZonesAndRoads() {
  // --- Yashil dalalar (rasmdagi och-yashil joylar) ---
  const fields = [
    { u:0.17, v:0.20, w:0.25, h:0.22, color:0x9ccf7a }, // shimoli-g‘arbiy dala
    { u:0.60, v:0.54, w:0.28, h:0.18, color:0x9ccf7a }, // sharqiy dala
    { u:0.30, v:0.80, w:0.18, h:0.10, color:0x94c471 }  // janubiy yashillik
  ];
  fields.forEach(f => {
    const [x, , z] = uvXZ(f.u, f.v);
    const w = f.w * WORLD, h = f.h * WORLD;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(f.color, 0.95, 0.0));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.035, z);
    m.receiveShadow = true;
    scene.add(m);
  });

  // --- Urban / mahalla hududi (och kulrang-oq) ---
  const urbanPatches = [
    { u:0.32, v:0.57, w:0.27, h:0.38 }, // g‘arbiy mahalla bloklari
    { u:0.55, v:0.30, w:0.20, h:0.36 }  // shimoliy-sharqiy bloklar
  ];
  urbanPatches.forEach(p => {
    const [x, , z] = uvXZ(p.u, p.v);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w * WORLD, p.h * WORLD),
      mat(0xdcdbd5, 0.9, 0.02)
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.03, z);
    m.receiveShadow = true;
    scene.add(m);
  });

  // --- Kashkadarya daryosi (janubda) ---
  const riverPts = [
    uv(0.86, 0.68), uv(0.79, 0.79), uv(0.68, 0.87),
    uv(0.55, 0.91), uv(0.42, 0.90), uv(0.30, 0.85)
  ];
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x3ca4d8, roughness: 0.15, metalness: 0.3,
    emissive: 0x0a2a3a, emissiveIntensity: 0.3
  });
  for (let i = 0; i < riverPts.length - 1; i++) {
    const a = riverPts[i], b = riverPts[i + 1];
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(len + 4, 10), riverMat);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -Math.atan2(b.z - a.z, b.x - a.x);
    seg.position.set(mid.x, 0.06, mid.z);
    scene.add(seg);
  }

  // --- Asosiy yo‘l (shimol-janub umurtqasi) ---
  const mainRoadPts = [
    uv(0.50, 0.095), uv(0.485, 0.18), uv(0.47, 0.28),
    uv(0.455, 0.42), uv(0.45, 0.56), uv(0.445, 0.72),
    uv(0.44, 0.86)
  ];
  drawRoadPath(mainRoadPts, 10);

  // --- Bekobodga shoxobcha yo‘l ---
  const branchPts = [uv(0.475, 0.25), uv(0.56, 0.30), uv(0.67, 0.36)];
  drawRoadPath(branchPts, 7);

  // --- G‘arbiy mahalla to‘r yo‘llari ---
  const gridX = [0.20, 0.26, 0.32, 0.38, 0.44];
  for (const u of gridX) {
    drawRoadPath([uv(u, 0.39), uv(u, 0.78)], 5);
  }
  const gridV = [0.42, 0.50, 0.58, 0.66, 0.74, 0.80];
  for (const v of gridV) {
    drawRoadPath([uv(0.19, v), uv(0.45, v)], 5);
  }

  // --- Shimoliy-sharqiy mahalla to‘rlari ---
  for (const u of [0.48, 0.53, 0.58, 0.63]) {
    drawRoadPath([uv(u, 0.12), uv(u, 0.46)], 4.5);
  }
  for (const v of [0.16, 0.24, 0.32, 0.40]) {
    drawRoadPath([uv(0.46, v), uv(0.66, v)], 4.5);
  }

  // --- Qirg‘oq bo‘yi aylanma yo‘l (qizil chiziqdan ichkarida) ---
  const coastPts = ISLAND_UV.map(([u, v]) => {
    const c = uv(0.5, 0.5);
    const p = uv(u, v);
    return p.lerp(c, 0.10);
  });
  drawRoadPath([...coastPts, coastPts[0]], 6);
}

function drawRoadPath(points, width = 8) {
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.94 });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf6f2df, roughness: 0.8 });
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

    // Yo‘l chetidagi oq chiziqlar.
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.13), edgeMat);
      edge.rotation.x = -Math.PI / 2;
      edge.rotation.z = ang;
      const nx = -dz / len, nz = dx / len;
      edge.position.set(mid.x + nx * side * (width * 0.43), 0.061, mid.z + nz * side * (width * 0.43));
      scene.add(edge);
    }

    // Uzluksiz markaziy chiziq o‘rniga haqiqiy uzilgan yo‘l chiziqlari.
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
// LANDMARKLAR

// =========================================================
// LANDMARKLAR (rasmdagi nomlar)
// =========================================================
function buildLandmarks() {
  LANDMARKS.forEach(lm => {
    const p = uv(lm.u, lm.v);
    let group;

    if (lm.type === 'mosque') group = createMosque();
    else if (lm.type === 'market') group = createMarket();
    else if (lm.type === 'school') group = createSchool();
    else if (lm.type === 'warehouse') group = createWarehouse();
    else if (lm.type === 'mahalla') group = createMahallaSign();
    else group = createShop();

    group.position.set(p.x, 0, p.z);
    scene.add(group);

    // Suzuvchi yozuv (3D label)
    const label = makeTextSprite(`${lm.icon} ${lm.name}`, {
      fontSize: 44, color: '#ffffff', bgColor: 'rgba(10,20,35,0.72)'
    });
    label.position.set(p.x, 13, p.z);
    label.scale.set(22, 4.2, 1);
    scene.add(label);
  });
}

function createMosque() {
  const g = new THREE.Group();
  const wall = mat(0xf2ead7, 0.85, 0.05);
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0x2fa8a0, metalness: 0.5, roughness: 0.2, clearcoat: 0.8
  });

  // Asosiy bino
  const hall = new THREE.Mesh(new THREE.BoxGeometry(18, 7, 18), wall);
  hall.position.y = 3.5; hall.castShadow = true; hall.receiveShadow = true;
  g.add(hall);

  // Gumbaz
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.y = 7;
  dome.castShadow = true;
  g.add(dome);

  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(6, 6.3, 1.2, 16), wall);
  domeBase.position.y = 7.2;
  g.add(domeBase);

  // 2 ta minoralar
  for (const sx of [-9.5, 9.5]) {
    const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 18, 10), wall);
    minaret.position.set(sx, 9, 0);
    minaret.castShadow = true;
    g.add(minaret);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.5, 10), domeMat);
    cap.position.set(sx, 19.5, 0);
    g.add(cap);
  }

  // Kirish peshtog‘i
  const arch = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 1.5), wall);
  arch.position.set(0, 4, 9.2);
  g.add(arch);

  return g;
}

function createMarket() {
  const g = new THREE.Group();
  const roof = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 16), mat(0x1e6fa8, 0.5, 0.3));
  roof.position.y = 6;
  roof.castShadow = true;
  g.add(roof);

  const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(24.3, 0.4, 16.3), emissiveMat(0x4fc3f7, 0.8));
  roofStripe.position.y = 5.6;
  g.add(roofStripe);

  const pillarMat = mat(0xdddddd, 0.5, 0.4);
  for (const sx of [-11, -5.5, 0, 5.5, 11]) {
    for (const sz of [-7, 7]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.6, 0.6), pillarMat);
      p.position.set(sx, 2.8, sz);
      p.castShadow = true;
      g.add(p);
    }
  }

  // Rastalar
  const stallColors = [0xd9534f, 0xf0ad4e, 0x5cb85c, 0x5bc0de, 0x9b59b6];
  for (let i = 0; i < 5; i++) {
    const stall = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.3, 2.2),
      mat(stallColors[i], 0.8, 0.1)
    );
    stall.position.set(-8 + i * 4, 0.9, 0);
    stall.castShadow = true;
    g.add(stall);
  }

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), mat(0xcfd3d6, 0.7, 0.1));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.08;
  g.add(floor);

  return g;
}

function createSchool() {
  const g = new THREE.Group();
  const body = mat(0xd9c7a3, 0.85, 0.05);
  const main = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 12), body);
  main.position.y = 5; main.castShadow = true; main.receiveShadow = true;
  g.add(main);

  // Qanotlar
  for (const sx of [-13, 13]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6, 7, 10), body);
    wing.position.set(sx, 3.5, 1);
    wing.castShadow = true;
    g.add(wing);
  }

  // Derazalar (emissiv)
  const winMat = emissiveMat(0xffe08a, 0.6);
  for (let i = -2; i <= 2; i++) {
    for (let j = 1; j <= 2; j++) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.6), winMat);
      w.position.set(i * 4, j * 3.5, 6.05);
      g.add(w);
    }
  }
  return g;
}

function createWarehouse() {
  const g = new THREE.Group();
  const wall = mat(0xb0b8c0, 0.7, 0.25);
  const roof = mat(0x2b6cb0, 0.5, 0.35);

  const body = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 14), wall);
  body.position.y = 4; body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  const roofM = new THREE.Mesh(new THREE.BoxGeometry(21, 0.8, 15), roof);
  roofM.position.y = 8.3;
  g.add(roofM);

  // Qurilish materiallari (g‘isht uyumlari, quvurlar)
  const brickMat = mat(0xb5523b, 0.9, 0);
  for (let i = 0; i < 3; i++) {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 2), brickMat);
    stack.position.set(-7 + i * 4, 0.8, 9);
    stack.castShadow = true;
    g.add(stack);
  }
  const pipeMat = mat(0x888888, 0.4, 0.8);
  for (let i = 0; i < 4; i++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 8, 10), pipeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(7, 0.5 + Math.floor(i / 2) * 0.9, 8 + (i % 2) * 1.1);
    g.add(pipe);
  }
  return g;
}

function createMahallaSign() {
  const g = new THREE.Group();
  // Kichik mahalla uylari klasteri
  for (let i = 0; i < 5; i++) {
    const h = createHouse((i % 3) * 0.2 + 0.1);
    h.position.set((i - 2) * 7, 0, (i % 2) * 6);
    g.add(h);
  }
  return g;
}

function createShop() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 7), mat(0xe6e2d8, 0.85, 0.05));
  body.position.y = 2; body.castShadow = true;
  g.add(body);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 0.3), emissiveMat(0x4fc3f7, 1.0));
  sign.position.set(0, 4.4, 3.6);
  g.add(sign);
  return g;
}

// =========================================================
// MAHALLA UYLARI (barcha bloklarda — InstancedMesh)
// =========================================================
function createHouse(roofTint = 0) {
  const g = new THREE.Group();
  const wallMat = mat(0xe8e0cf, 0.88, 0.03);
  const roofColors = [0x8a6d52, 0x7a5c45, 0x9a7b5a, 0x6e7f8a];
  const roofMat = mat(roofColors[Math.floor(roofTint * roofColors.length) % roofColors.length], 0.85, 0.1);

  const body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 5.5), wallMat);
  body.position.y = 1.6;
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.8, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.1;
  roof.castShadow = true;
  g.add(roof);

  // Eshik/deraza detali
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), emissiveMat(0xffe08a, 0.35));
  win.position.set(0, 1.9, 2.78);
  g.add(win);

  return g;
}

function buildMahallaHouses() {
  const housePositions = [];
  for (let u = 0.21; u <= 0.42; u += 0.045) {
    for (let v = 0.43; v <= 0.77; v += 0.055) {
      if (isNearLandmark(u, v, 0.055) || isOnGridRoad(u, v)) continue;
      housePositions.push([u + (Math.random() - 0.5) * 0.012, v + (Math.random() - 0.5) * 0.012]);
    }
  }
  for (let u = 0.47; u <= 0.64; u += 0.048) {
    for (let v = 0.14; v <= 0.44; v += 0.058) {
      if (isNearLandmark(u, v, 0.055) || isOnGridRoad(u, v)) continue;
      housePositions.push([u + (Math.random() - 0.5) * 0.012, v + (Math.random() - 0.5) * 0.012]);
    }
  }
  for (let i = 0; i < 12; i++) housePositions.push([0.66 + Math.random() * 0.12, 0.14 + Math.random() * 0.12]);

  // Har bir uy zaxira geometriya bilan darhol ko‘rinadi; GLB kelganda almashtiriladi.
  housePositions.forEach(([u, v], i) => {
    const [x, , z] = uvXZ(u, v);
    const host = new THREE.Group();
    host.position.set(x, 0, z);
    const fallback = createHouse(Math.random());
    host.add(fallback);
    host.userData.fallback = fallback;
    scene.add(host);
    replaceWithWorldModel(host, i % 3 === 0 ? 'houseB' : 'houseA', 7.5 + Math.random() * 2.2,
      Math.floor(Math.random() * 4) * Math.PI / 2);
  });
}



function isNearLandmark(u, v, r) {
  for (const lm of LANDMARKS) {
    if (Math.hypot(u - lm.u, v - lm.v) < r) return true;
  }
  return false;
}

function isOnGridRoad(u, v) {
  // Asosiy yo‘l yaqinida
  if (Math.abs(u - 0.465) < 0.025) return true;
  // G‘arbiy grid chiziqlari
  for (const gu of [0.20, 0.26, 0.32, 0.38, 0.44]) {
    if (Math.abs(u - gu) < 0.016) return true;
  }
  for (const gv of [0.42, 0.50, 0.58, 0.66, 0.74, 0.80]) {
    if (Math.abs(v - gv) < 0.017) return true;
  }
  // Shimoliy-sharqiy grid
  for (const gu of [0.48, 0.53, 0.58, 0.63]) {
    if (Math.abs(u - gu) < 0.015) return true;
  }
  for (const gv of [0.16, 0.24, 0.32, 0.40]) {
    if (Math.abs(v - gv) < 0.016) return true;
  }
  return false;
}

// =========================================================
// DARAXTLAR VA CHIROQLAR
// =========================================================
function buildTreesAndLamps() {
  const treePos = [
    [0.16,0.22],[0.22,0.16],[0.30,0.22],[0.14,0.30],[0.26,0.26],
    [0.65,0.55],[0.75,0.58],[0.80,0.64],[0.68,0.66],[0.25,0.84],
    [0.35,0.84],[0.50,0.87],[0.20,0.72],[0.75,0.45],[0.82,0.32],[0.30,0.30],
    [0.12,0.48],[0.18,0.82],[0.58,0.78],[0.78,0.78],[0.84,0.48],[0.36,0.18]
  ];
  treePos.forEach(([u,v],i) => {
    const [x,,z] = uvXZ(u,v);
    const host = new THREE.Group();
    host.position.set(x,0,z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.42,2.8,7),mat(0x694526,0.95,0));
    trunk.position.y=1.4;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(2.2,8,7),mat(0x397a42,0.95,0));
    crown.position.y=4.0;
    host.add(trunk,crown);
    host.userData.fallback = new THREE.Group();
    host.userData.fallback.add(trunk,crown);
    host.add(host.userData.fallback);
    scene.add(host);
    replaceWithWorldModel(host,'tree',7.5 + (i%3)*0.8, i*0.7);
  });

  const lampUV=[];
  for(let v=0.12;v<=0.86;v+=0.09){lampUV.push([0.445,v],[0.485,v]);}
  for(let v=0.44;v<=0.78;v+=0.12){lampUV.push([0.26,v],[0.38,v]);}
  lampUV.forEach(([u,v],i)=>{
    const [x,,z]=uvXZ(u,v);
    const host=new THREE.Group();
    host.position.set(x,0,z);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.17,6.5,8),mat(0x414a53,0.55,0.65));
    pole.position.y=3.25;
    const arm=new THREE.Mesh(new THREE.BoxGeometry(1.8,0.13,0.13),mat(0x414a53,0.55,0.65));
    arm.position.set(0.75,6.3,0);
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.32,10,8),emissiveMat(0xffdf9a,1.2));
    bulb.position.set(1.55,6.15,0);
    const fallback=new THREE.Group(); fallback.add(pole,arm,bulb);
    host.add(fallback); host.userData.fallback=fallback; scene.add(host);
    replaceWithWorldModel(host,'streetLamp',7.2,Math.PI/2);
  });
}

// =========================================================
// AVTOSALONLAR

// =========================================================
// AVTOSALONLAR (oynali, ichida mashinalar)
// =========================================================
function buildSalons() {
  createSalon(uv(0.22, 0.52), 'national', 'MILLIY AVTOSALON');
  createSalon(uv(0.72, 0.50), 'electric', 'ELEKTR / GIBRID SALON');
  createSalon(uv(0.55, 0.28), 'national', 'MILLIY AVTOSALON 2');
}

function createSalon(position, type, name) {
  const g = new THREE.Group();
  const bodyColor = type === 'national' ? 0x1e5aa8 : 0x2e8b57;
  const accentColor = type === 'national' ? 0x4a90e2 : 0x4caf50;

  const base = new THREE.Mesh(new THREE.BoxGeometry(24, 7, 17), mat(0x2a2a2e, 0.8, 0.15));
  base.position.y = 3.5; base.castShadow = true; base.receiveShadow = true;
  g.add(base);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.7, 18.5), mat(bodyColor, 0.5, 0.3));
  roof.position.y = 7.3;
  g.add(roof);

  const sign = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 0.35), emissiveMat(accentColor, 1.1));
  sign.position.set(0, 8.6, 9);
  g.add(sign);

  const signText = makeTextSprite(name, { fontSize: 56, color: '#fff', bgColor: 'rgba(0,0,0,0)' });
  signText.position.set(0, 8.6, 9.25);
  signText.scale.set(18, 1.6, 1);
  g.add(signText);

  // Katta shisha fasad (haqiqiy oynali salon)
  const glassFrontMat = new THREE.MeshPhysicalMaterial({
    color: 0x8fc7db, metalness: 0.15, roughness: 0.04,
    transparent: true, opacity: 0.62, side: THREE.DoubleSide,
    clearcoat: 1, clearcoatRoughness: 0.05
  });

  const front = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), glassFrontMat);
  front.position.set(0, 3.4, 8.55);
  g.add(front);

  for (const sx of [-1, 1]) {
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(15, 6), glassFrontMat);
    sg.position.set(sx * 12.05, 3.4, 0);
    sg.rotation.y = sx * -Math.PI / 2;
    g.add(sg);
  }

  // Shisha ramkalari
  const frameMat = mat(0x18181c, 0.5, 0.6);
  for (const x of [-11, -5.5, 0, 5.5, 11]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.2, 0.3), frameMat);
    bar.position.set(x, 3.4, 8.7);
    g.add(bar);
  }

  // Ichki zamin va ko‘rgazma mashinalari
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 15), mat(0xd5d8dc, 0.35, 0.35));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.15;
  g.add(floor);

  const c1 = buildDisplayCar(type === 'national' ? 0xe8e8e8 : 0x2e8b57, type === 'national' ? 'van' : 'sedan');
  c1.position.set(-6, 0.25, 2.5); c1.rotation.y = 0.4;
  g.add(c1);

  const c2 = buildDisplayCar(type === 'national' ? 0x263f70 : 0xffffff, type === 'national' ? 'hatch' : 'sedan');
  c2.position.set(6, 0.25, 2.5); c2.rotation.y = -0.4;
  g.add(c2);

  g.position.copy(position);
  scene.add(g);

  salons.push({ group: g, position: position.clone(), type, name, radius: 27 });
}

function buildDisplayCar(color, modelKey = 'sedan') {
  const g = new THREE.Group();
  const fallbackDef = {
    name: 'Salon avtomobili', color, type: modelKey === 'hatch' ? 'hatch' : 'sedan',
    modelKey, max: 120, acc: 20, fuel: 'petrol'
  };
  const fallback = createDetailedVehicle(fallbackDef);
  g.add(fallback);
  const length = modelKey === 'van' ? 4.3 : modelKey === 'hatch' ? 3.75 : 4.2;
  createGLBVehicle(fallbackDef, length).then(model => {
    if (!model) return;
    g.remove(fallback);
    disposeFallback(fallback);
    g.add(model);
  });
  return g;
}

// =========================================================
// ZAPRAVKALAR (Benzin, Metan, Elektr)
// =========================================================
function buildFuelStations() {
  [
    { u:0.50, v:0.62, type:'petrol', label:'BENZIN' },
    { u:0.30, v:0.66, type:'methane', label:'METAN' },
    { u:0.61, v:0.42, type:'methane', label:'METAN' },
    { u:0.44, v:0.20, type:'electric', label:'ELEKTR' },
    { u:0.74, v:0.66, type:'petrol', label:'BENZIN' }
  ].forEach(s => createFuelStation(s.u, s.v, s.type, s.label));
}

function createFuelStation(u, v, type, label) {
  const [x, , z] = uvXZ(u, v);
  const g = new THREE.Group();
  const colors = { petrol:0xd32f2f, methane:0x2e7d32, electric:0x1565c0 };
  const c = colors[type] || 0x888888;

  const forecourt = new THREE.Mesh(new THREE.PlaneGeometry(24,20),mat(0x55585c,0.95,0.02));
  forecourt.rotation.x=-Math.PI/2; forecourt.position.y=0.045; g.add(forecourt);
  const canopyTop=new THREE.Mesh(new THREE.BoxGeometry(15,0.45,11),mat(0x25282d,0.55,0.35));
  canopyTop.position.y=5.4; canopyTop.castShadow=true; g.add(canopyTop);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(15.2,0.25,11.2),emissiveMat(c,0.8));
  stripe.position.y=5.1; g.add(stripe);
  const pillarGeo=new THREE.CylinderGeometry(0.25,0.3,5.1,8);
  for(const sx of [-6.4,6.4]) for(const sz of [-4.5,4.5]){
    const pillar=new THREE.Mesh(pillarGeo,mat(0xd5d9df,0.5,0.35));
    pillar.position.set(sx,2.55,sz); pillar.castShadow=true; g.add(pillar);
  }
  for(const px of [-4.2,0,4.2]){
    const host=new THREE.Group(); host.position.set(px,0,0);
    const fallback=new THREE.Group();
    const pump=new THREE.Mesh(new THREE.BoxGeometry(0.9,2.1,0.75),mat(0xe9edf2,0.45,0.15));
    pump.position.y=1.05;
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(0.62,0.42),emissiveMat(c,1.1));
    screen.position.set(0,1.55,0.39);
    fallback.add(pump,screen);
    host.add(fallback); host.userData.fallback=fallback; g.add(host);
    replaceWithWorldModel(host,'gasPump',2.35,Math.PI);
  }
  const sign=makeTextSprite(label,{fontSize:64,color:'#fff',bgColor:'rgba(0,0,0,0.65)'});
  sign.position.set(0,7.1,0); sign.scale.set(9,1.6,1); g.add(sign);
  g.position.set(x,0,z); scene.add(g);
  fuelStations.push({group:g,position:new THREE.Vector3(x,0,z),type,label,radius:17,open:true});
}

// =========================================================
// DENGIZDAGI KEMALAR

// =========================================================
// DENGIZDAGI KEMALAR (qizil chiziqdan tashqarida)
// =========================================================
function buildBoats() {
  const boatConfigs = [
    { u:0.04, v:0.35, angle:0.4, color:0xc0392b },
    { u:0.94, v:0.55, angle:-0.8, color:0x2980b9 },
    { u:0.55, v:0.03, angle:0.1, color:0xf39c12 },
    { u:0.88, v:0.90, angle:2.2, color:0x8e44ad },
    { u:0.12, v:0.85, angle:1.1, color:0x27ae60 }
  ];
  boatConfigs.forEach(bc => {
    const boat = createBoat(bc.color);
    const [x, , z] = uvXZ(bc.u, bc.v);
    boat.position.set(x, -1.0, z);
    boat.rotation.y = bc.angle;
    scene.add(boat);
    boats.push({ group: boat, baseU: bc.u, baseV: bc.v, phase: Math.random() * 6 });
  });
}

function createBoat(color) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.2, 8.5),
    mat(color, 0.6, 0.2)
  );
  hull.position.y = 0.6; hull.castShadow = true;
  g.add(hull);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.6, 3.2),
    mat(0xffffff, 0.7, 0.1)
  );
  cabin.position.set(0, 1.9, -1);
  g.add(cabin);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5, 6), mat(0xdddddd, 0.4, 0.8));
  mast.position.set(0, 4.5, 0.5);
  g.add(mast);

  const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), new THREE.MeshStandardMaterial({
    color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8
  }));
  sail.position.set(0, 4.2, 1.4);
  sail.rotation.y = Math.PI / 2;
  g.add(sail);

  return g;
}

// =========================================================
// QOR BOLALARI
// =========================================================
function buildSkyDome() {
  skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color(0x2879b7) },
      horizonColor: { value: new THREE.Color(0xb8dff0) }
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        float blend = smoothstep(-0.12, 0.82, h);
        vec3 color = mix(horizonColor, topColor, blend);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  skyDome = new THREE.Mesh(new THREE.SphereGeometry(880, 32, 20), skyMaterial);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  scene.add(skyDome);
}

function buildClouds() {
  const cloudMat = new THREE.MeshStandardMaterial({color:0xf7fbff,roughness:1,transparent:true,opacity:0.88});
  for(let i=0;i<22;i++){
    const g=new THREE.Group();
    const baseX=(Math.random()-0.5)*900, baseZ=(Math.random()-0.5)*900;
    const count=4+Math.floor(Math.random()*4);
    for(let j=0;j<count;j++){
      const puff=new THREE.Mesh(new THREE.SphereGeometry(5+Math.random()*4,10,8),cloudMat);
      puff.position.set((Math.random()-0.5)*17,Math.random()*3,(Math.random()-0.5)*10);
      puff.scale.y=0.48;
      g.add(puff);
    }
    g.position.set(baseX,58+Math.random()*32,baseZ);
    g.userData={speed:1.0+Math.random()*2.2,originX:baseX};
    scene.add(g); clouds.push(g);
  }
}

function updateClouds(dt,time) {
  for(const cloud of clouds){
    cloud.position.x += cloud.userData.speed*dt;
    if(cloud.position.x-cloud.userData.originX>260) cloud.position.x=cloud.userData.originX-260;
    cloud.position.z += Math.sin(time*0.05+cloud.userData.originX)*0.015;
  }
}

function buildPedestrians() {
  const places=[[0.28,0.48],[0.36,0.54],[0.40,0.70],[0.52,0.34],[0.59,0.39],[0.24,0.68],[0.66,0.22],[0.72,0.57]];
  places.forEach(([u,v],i)=>{
    const [x,,z]=uvXZ(u,v);
    const host=new THREE.Group(); host.position.set(x,0,z); host.rotation.y=(i%4)*Math.PI/2;
    const fallback=new THREE.Group();
    const body=new THREE.Mesh(new THREE.CapsuleGeometry(0.25,0.75,4,8),mat([0x315b9b,0x9a4c36,0x356d4b,0x454b59][i%4],0.8,0));
    body.position.y=0.82;
    const head=new THREE.Mesh(new THREE.SphereGeometry(0.19,10,8),SHARED.skin); head.position.y=1.48;
    fallback.add(body,head); host.add(fallback); host.userData.fallback=fallback; scene.add(host);
    loadWorldGLB('pedestrian').then(gltf=>{
      if(!host.parent)return;
      const model=gltf.scene.clone(true);
      model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      model.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3());
      const scale=1.8/Math.max(size.y,0.01);
      model.scale.setScalar(scale);
      model.position.set(-(box.min.x+box.max.x)*0.5*scale,-box.min.y*scale,-(box.min.z+box.max.z)*0.5*scale);
      host.add(model); host.remove(fallback); host.userData.fallback=null;
      if(gltf.animations && gltf.animations.length){
        const mixer=new THREE.AnimationMixer(model);
        mixer.clipAction(gltf.animations[0]).play();
        characterMixers.push(mixer);
      }
    }).catch(()=>{});
  });
}

function updateCharacterMixers(dt) {
  for(const mixer of characterMixers) mixer.update(dt);
}

function buildTrafficSignals() {
  const positions=[[0.455,0.42],[0.45,0.58],[0.485,0.25],[0.32,0.58],[0.58,0.32]];
  positions.forEach(([u,v],i)=>{
    const [x,,z]=uvXZ(u,v);
    const host=new THREE.Group(); host.position.set(x,0,z); host.rotation.y=(i%2)*Math.PI;
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.2,5.2,8),mat(0x343a40,0.55,0.65));
    pole.position.y=2.6;
    const box=new THREE.Mesh(new THREE.BoxGeometry(0.65,1.75,0.48),mat(0x171b20,0.45,0.5));
    box.position.set(0,5.0,0.18);
    const fallback=new THREE.Group(); fallback.add(pole,box);
    host.add(fallback); host.userData.fallback=fallback; scene.add(host);
    replaceWithWorldModel(host,'trafficLight',5.8,Math.PI);
    const lamps=[];
    [0xff2020,0xffc928,0x28e66b].forEach((color,j)=>{
      const material=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0.15,roughness:0.3});
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.16,12,10),material);
      lamp.position.set(0,5.55-j*0.52,0.47);
      host.add(lamp); lamps.push(lamp);
    });
    trafficSignals.push({lamps,offset:i*2.3});
  });
}

function updateTrafficSignals(time) {
  for(const signal of trafficSignals){
    const t=(time+signal.offset)%12;
    const active=t<5?0:t<6.5?1:2;
    signal.lamps.forEach((lamp,i)=>lamp.material.emissiveIntensity=i===active?2.4:0.08);
  }
}

function buildRoadSigns() {
  const signs=[
    [0.465,0.34,'40'],[0.45,0.69,'STOP'],[0.27,0.49,'P'],
    [0.38,0.65,'50'],[0.55,0.24,'STOP'],[0.62,0.40,'40'],
    [0.24,0.74,'P'],[0.60,0.43,'50']
  ];
  signs.forEach(([u,v,label],i)=>{
    const [x,,z]=uvXZ(u,v);
    const host=new THREE.Group(); host.position.set(x,0,z); host.rotation.y=(i%2)*Math.PI/2;
    const fallback=new THREE.Group();
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.09,2.8,8),mat(0x747d86,0.6,0.65));
    pole.position.y=1.4;
    const board=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.75,0.12),mat(label==='STOP'?0xc62828:0xf4f4ed,0.55,0.1));
    board.position.set(0,2.45,0);
    fallback.add(pole,board); host.add(fallback); host.userData.fallback=fallback; scene.add(host);
    replaceWithWorldModel(host,'roadSign',3.25,(i%4)*Math.PI/2);
    const textSprite=makeTextSprite(label,{fontSize:58,color:label==='STOP'?'#ffffff':'#20252b',bgColor:'rgba(0,0,0,0)'});
    textSprite.position.set(0,2.5,0.18); textSprite.scale.set(0.85,0.45,1); host.add(textSprite);
  });
}

function buildSnowKids() {
  const positions = [
    [0.55, 0.58], [0.25, 0.58], [0.58, 0.35], [0.22, 0.72]
  ];
  positions.forEach(([u, v], i) => {
    const [x, , z] = uvXZ(u, v);
    const kid = createKid(i);
    kid.position.set(x, 0, z);
    kid.userData = { basePos: new THREE.Vector3(x, 0, z), phase: i * 1.7 };
    scene.add(kid);
    snowKids.push(kid);
  });
}

function createKid(index) {
  const g = new THREE.Group();
  const jacketColors = [0xd94f4f, 0x4f7fd9, 0xd9a84f, 0x4fd97f];
  const jacketMat = mat(jacketColors[index % jacketColors.length], 0.85, 0.05);

  const legGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.6, 6);
  for (const sx of [-0.12, 0.12]) {
    const leg = new THREE.Mesh(legGeo, SHARED.pants);
    leg.position.set(sx, 0.3, 0); leg.castShadow = true; g.add(leg);
  }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.75, 8), jacketMat);
  body.position.y = 0.95; body.castShadow = true; g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), SHARED.skin);
  head.position.y = 1.55; head.castShadow = true; g.add(head);

  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.35, 8), jacketMat);
  hat.position.y = 1.85; g.add(hat);

  const armGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.55, 6);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, jacketMat);
    arm.position.set(sx * 0.3, 1.0, 0);
    arm.rotation.z = sx * 0.5;
    arm.castShadow = true; g.add(arm);
  }

  const snowball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), SHARED.snow);
  snowball.name = 'snowball';
  snowball.position.set(0.25, 1.15, 0.3);
  g.add(snowball);

  return g;
}

// =========================================================
// MASHINA MODELI
// =========================================================
function getGLTFSource(modelKey) {
  const url = MODEL_URLS[modelKey] || MODEL_URLS.sedan;
  if (!gltfCache.has(url)) {
    const promise = gltfLoader.loadAsync(url)
      .then(gltf => gltf.scene)
      .catch(error => {
        gltfCache.delete(url);
        gltfFailed.add(url);
        throw error;
      });
    gltfCache.set(url, promise);
  }
  return gltfCache.get(url);
}

async function createGLBVehicle(def, targetLength = 4.3) {
  const modelKey = def.modelKey || (def.type === 'hatch' ? 'hatch' : 'sedan');
  try {
    const source = await getGLTFSource(modelKey);
    const model = source.clone(true);

    model.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      // GLB textures/materials are preserved. Only untextured materials are recolored.
      const recolor = material => {
        const copy = material.clone();
        if (!copy.map) copy.color.setHex(def.color);
        copy.envMapIntensity = 1.15;
        return copy;
      };
      obj.material = Array.isArray(obj.material)
        ? obj.material.map(recolor)
        : recolor(obj.material);
    });

    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(size.z) || size.z < 0.01) throw new Error('GLB o‘lchami noto‘g‘ri');

    // Mint modellari Z bo‘ylab uzun, Y bo‘ylab baland. Barcha o‘qlar bir xil masshtablanadi.
    const scale = targetLength / size.z;
    model.scale.setScalar(scale);
    model.position.set(
      -(bounds.min.x + bounds.max.x) * 0.5 * scale,
      -bounds.min.y * scale,
      -(bounds.min.z + bounds.max.z) * 0.5 * scale
    );
    // Avvalgi model old tomoni noto‘g‘ri qaragan edi. GLB ichidagi burilish
    // root harakat yo‘nalishi bilan bir xil bo‘lishi uchun 180° tuzatildi.
    model.rotation.y = Math.PI;
    model.userData.isExternalGLB = true;
    return model;
  } catch (error) {
    console.warn('GLB yuklanmadi:', modelKey, error);
    if (!gltfFailed.has(MODEL_URLS[modelKey])) {
      toast('3D model yuklanmadi — vaqtinchalik model ishlatilmoqda', true);
    }
    return null;
  }
}

function disposeFallback(group) {
  group.traverse(obj => {
    if (!obj.isMesh) return;
    if (obj.geometry) obj.geometry.dispose();
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of materials) {
      if (material && !Object.values(SHARED).includes(material)) material.dispose();
    }
  });
}

function buildCar(def) {
  if (carGroup) scene.remove(carGroup);

  const root = new THREE.Group();
  root.name = 'player-car-root';
  const fallback = createDetailedVehicle(def);
  fallback.rotation.y = Math.PI; // zaxira kuzov ham GLB bilan bir xil old tomonga qaraydi
  root.add(fallback);
  carGroup = root;
  scene.add(carGroup);

  vehicle.def = def;
  vehicle.maxSpeed = def.max;
  vehicle.accel = def.acc;
  vehicle.fuelType = def.fuel;
  vehicle.fuel = 100;
  vehicle.speed = 0;

  const targetLength = def.modelKey === 'van' ? 4.45 : def.modelKey === 'hatch' ? 3.85 : 4.35;
  createGLBVehicle(def, targetLength).then(model => {
    if (!model || carGroup !== root) return;
    root.remove(fallback);
    disposeFallback(fallback);
    root.add(model);
    toast(def.name + ' 3D modeli yuklandi');
  });
}

function createDetailedVehicle(def) {
  const g = new THREE.Group();
  const paint = carPaint(def.color);
  const isHatch = def.type === 'hatch';
  const L = isHatch ? 3.7 : 4.4;
  const W = 1.78;

  const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 0.55, L), paint);
  lower.position.y = 0.55; lower.castShadow = true; lower.receiveShadow = true; g.add(lower);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.15, L * 0.32), paint);
  hood.position.set(0, 0.88, L * 0.31); hood.castShadow = true; g.add(hood);

  if (!isHatch) {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.15, L * 0.22), paint);
    trunk.position.set(0, 0.88, -L * 0.36); trunk.castShadow = true; g.add(trunk);
  }

  const cabinL = L * 0.48;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.48, cabinL), paint);
  cabin.position.set(0, 1.05, -0.05); cabin.castShadow = true; g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.06, cabinL * 0.95), paint);
  roof.position.set(0, 1.31, -0.05); g.add(roof);

  const ws = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.55, 0.06), SHARED.glass);
  ws.position.set(0, 1.15, cabinL * 0.5 + 0.4); ws.rotation.x = -0.55; g.add(ws);

  const rw = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.5, 0.06), SHARED.glass);
  rw.position.set(0, 1.15, -cabinL * 0.5 - 0.05);
  rw.rotation.x = isHatch ? 0.3 : 0.55; g.add(rw);

  const swGeo = new THREE.BoxGeometry(0.05, 0.38, cabinL * 0.82);
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(swGeo, SHARED.glass);
    sw.position.set(sx * W * 0.44, 1.15, -0.05); g.add(sw);
  }

  // G‘ildiraklar
  const wheelR = 0.35, wheelW = 0.24;
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, wheelW * 1.05, 10);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.2, wheelR * 0.2, wheelW * 1.1, 8);
  for (const sz of [L * 0.32, -L * 0.32]) {
    for (const sx of [-1, 1]) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, SHARED.tire);
      tire.rotation.z = Math.PI / 2; tire.castShadow = true; wg.add(tire);
      const rim = new THREE.Mesh(rimGeo, SHARED.chrome);
      rim.rotation.z = Math.PI / 2; wg.add(rim);
      const hub = new THREE.Mesh(hubGeo, SHARED.trim);
      hub.rotation.z = Math.PI / 2; wg.add(hub);
      wg.position.set(sx * (W / 2 - 0.12), wheelR, sz);
      g.add(wg);
    }
  }

  const hlGeo = new THREE.BoxGeometry(0.35, 0.16, 0.05);
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, SHARED.headLight);
    hl.position.set(sx * 0.55, 0.72, L / 2 + 0.01); g.add(hl);
  }
  const tlGeo = new THREE.BoxGeometry(0.38, 0.16, 0.05);
  for (const sx of [-1, 1]) {
    const tl = new THREE.Mesh(tlGeo, SHARED.tailLight);
    tl.position.set(sx * 0.55, 0.72, -L / 2 - 0.01); g.add(tl);
  }

  const bF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 0.18, 0.12), SHARED.trim);
  bF.position.set(0, 0.35, L / 2 + 0.02); g.add(bF);
  const bR = bF.clone(); bR.position.z = -L / 2 - 0.02; g.add(bR);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.05), SHARED.trim);
  grille.position.set(0, 0.55, L / 2 + 0.02); g.add(grille);

  const plateGeo = new THREE.BoxGeometry(0.45, 0.12, 0.02);
  const plate = new THREE.Mesh(plateGeo, SHARED.plate);
  plate.position.set(0, 0.42, L / 2 + 0.08); g.add(plate);
  const plateR = new THREE.Mesh(plateGeo, SHARED.plate);
  plateR.position.set(0, 0.42, -L / 2 - 0.08); g.add(plateR);

  const mirGeo = new THREE.BoxGeometry(0.14, 0.1, 0.22);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(mirGeo, paint);
    m.position.set(sx * (W / 2 + 0.05), 1.05, 0.6); g.add(m);
  }
  return g;
}

// =========================================================
// PIYODA AVATAR
// =========================================================
function buildAvatar() {
  playerAvatar = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.85, 8);
  const shoeGeo = new THREE.BoxGeometry(0.14, 0.08, 0.24);
  for (const sx of [-0.12, 0.12]) {
    const leg = new THREE.Mesh(legGeo, SHARED.pants);
    leg.position.set(sx, 0.42, 0); leg.castShadow = true; playerAvatar.add(leg);
    const s = new THREE.Mesh(shoeGeo, SHARED.shoe);
    s.position.set(sx, 0.04, 0.05); s.castShadow = true; playerAvatar.add(s);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.7, 10), SHARED.shirt);
  torso.position.y = 1.2; torso.castShadow = true; playerAvatar.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), SHARED.skin);
  head.position.y = 1.78; head.castShadow = true; playerAvatar.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 10, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    SHARED.hair
  );
  hair.position.y = 1.79; playerAvatar.add(hair);
  const armGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.6, 6);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, SHARED.shirt);
    arm.position.set(sx * 0.32, 1.25, 0);
    arm.rotation.z = sx * 0.15; arm.castShadow = true; playerAvatar.add(arm);
  }
  playerAvatar.position.set(0, 0, 0);
  playerAvatar.visible = false;
  scene.add(playerAvatar);
}

// =========================================================
// QOR
// =========================================================
function buildSnowSystem() {
  const COUNT = 2200;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);
  const drift = new Float32Array(COUNT * 2);

  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 260;
    positions[i * 3 + 1] = Math.random() * 65;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    speeds[i] = 2.5 + Math.random() * 3.5;
    drift[i * 2] = (Math.random() - 0.5) * 0.4;
    drift[i * 2 + 1] = (Math.random() - 0.5) * 0.4;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const m = new THREE.PointsMaterial({
    color: 0xffffff, size: 0.38, transparent: true, opacity: 0.92,
    sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  snowSystem = new THREE.Points(geo, m);
  snowSystem.userData = { speeds, drift, count: COUNT };
  snowSystem.frustumCulled = false;
  snowSystem.visible = false;
  scene.add(snowSystem);
}

// =========================================================
// TEXT SPRITE
// =========================================================
function makeTextSprite(text, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // fon
  if (opts.bgColor && opts.bgColor !== 'rgba(0,0,0,0)') {
    ctx.fillStyle = opts.bgColor;
    const r = 26;
    ctx.beginPath();
    ctx.roundRect(4, 4, canvas.width - 8, canvas.height - 8, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  ctx.font = `bold ${opts.fontSize || 52}px Segoe UI, Arial`;
  ctx.fillStyle = opts.color || '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  return new THREE.Sprite(sm);
}

// =========================================================
// EVENTS
// =========================================================
function addEvents() {
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyE') toggleCarMode();
    if (e.code === 'KeyF') {
      if (nearSalon) openSalonUI(nearSalon);
      else if (nearStation) tryRefuel(nearStation);
    }
    if (e.code === 'Escape') closeSalonUI();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clock.stop(); else clock.start();
  });
}

function toggleCarMode() {
  if (inCar) {
    inCar = false;
    vehicle.speed = 0;
    playerAvatar.visible = true;
    _v1.set(2.2, 0, 0).applyQuaternion(carGroup.quaternion);
    playerAvatar.position.copy(carGroup.position).add(_v1);
    playerAvatar.position.y = 0;
    toast('Mashinadan tushdingiz');
  } else {
    const d = playerAvatar.position.distanceTo(carGroup.position);
    if (d < 7) {
      inCar = true;
      playerAvatar.visible = false;
      toast('Mashinaga o‘tirdingiz');
    } else {
      toast('Mashina yaqinida emas', true);
    }
  }
}

// =========================================================
// SANA / QISH / HARORAT
// =========================================================
function updateDate() {
  gameDate = new Date();
  const m = gameDate.getMonth();
  const d = gameDate.getDate();
  const h = gameDate.getHours();

  winter = (m === 11 && d >= 10) || (m === 0 && d <= 10);

  if (winter) {
    gameTemp = -3 + Math.sin((h / 24) * Math.PI * 2) * 6 + (Math.random() - 0.5) * 2;
  } else {
    gameTemp = 22 + Math.sin((h / 24) * Math.PI * 2) * 8;
  }
}

// =========================================================
// ASOSIY LOOP
// =========================================================
let minimapCtx = null;
let minimapTimer = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  updateDate();
  updateSea(time);
  updateBoats(dt, time);
  updateWeather(dt, time);
  updateCarMovement(dt);
  updatePlayerMovement(dt, time);
  updateSnowKids(dt, time);
  updateClouds(dt, time);
  updateTrafficSignals(time);
  updateCharacterMixers(dt);
  updateFireworks(dt);
  updateNearest();
  updateCamera(dt);
  updateLighting();
  updateHUD();

  // Minimap har 0.08s da yangilanadi
  minimapTimer += dt;
  if (minimapTimer > 0.08) {
    minimapTimer = 0;
    drawMinimap();
  }

  updatePerf(dt);

  renderer.render(scene, camera);
  drawCalls = renderer.info.render.calls;
}

// =========================================================
// DENGIZ TO‘LQINLARI
// =========================================================
function updateSea(time) {
  if (!seaGeo) return;
  const pos = seaGeo.attributes.position;
  const base = seaBasePositions;

  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3];
    const z = base[i * 3 + 2];
    const y = Math.sin(x * 0.015 + time * 1.1) * 0.25
            + Math.cos(z * 0.018 + time * 0.85) * 0.22;
    pos.setY(i, y);
  }
  pos.needsUpdate = true;
}

function updateBoats(dt, time) {
  for (const b of boats) {
    // Kema suvda suzadi (kichik aylana harakat)
    const u = b.baseU + Math.sin(time * 0.08 + b.phase) * 0.012;
    const v = b.baseV + Math.cos(time * 0.06 + b.phase) * 0.012;
    const [x, , z] = uvXZ(u, v);
    b.group.position.x = x;
    b.group.position.z = z;
    b.group.position.y = -1.0 + Math.sin(time * 1.2 + b.phase) * 0.18;
    b.group.rotation.z = Math.sin(time * 0.9 + b.phase) * 0.06;
  }
}

// =========================================================
// HARAKAT
// =========================================================
function updateCarMovement(dt) {
  if (!inCar) return;

  const forward = keys['KeyW'] || keys['ArrowUp'];
  const reverse = keys['KeyS'] || keys['ArrowDown'];

  if (vehicle.fuel <= 0) {
    vehicle.speed = THREE.MathUtils.damp(vehicle.speed, 0, 10, dt);
  } else if (forward) {
    vehicle.speed = Math.min(vehicle.maxSpeed, vehicle.speed + vehicle.accel * dt);
  } else if (reverse) {
    if (vehicle.speed > 0) {
      vehicle.speed = Math.max(0, vehicle.speed - vehicle.accel * 2.0 * dt);
    } else {
      vehicle.speed = Math.max(-18, vehicle.speed - vehicle.accel * 0.65 * dt);
    }
  } else {
    vehicle.speed = THREE.MathUtils.damp(vehicle.speed, 0, 3.5, dt);
  }

  let steer = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) steer = 1;
  if (keys['KeyD'] || keys['ArrowRight']) steer = -1;

  const speedAbs = Math.abs(vehicle.speed);
  if (speedAbs > 1) {
    const turnRate = 1.6 * Math.min(1, speedAbs / 40);
    carGroup.rotation.y += steer * turnRate * Math.sign(vehicle.speed) * dt;
  }

  if (speedAbs > 0.05) {
    _v1.set(0, 0, -1).applyQuaternion(carGroup.quaternion);
    const nextX = carGroup.position.x + _v1.x * vehicle.speed * dt;
    const nextZ = carGroup.position.z + _v1.z * vehicle.speed * dt;

    if (isInsideIsland(nextX, nextZ, 0.94)) {
      carGroup.position.x = nextX;
      carGroup.position.z = nextZ;
    } else {
      vehicle.speed = 0;
      toast('🌊 Dengiz! Quruqlik chegarasidan chiqmang', true);
    }

    if (vehicle.fuel > 0) {
      const rate = vehicle.fuelType === 'electric' ? 0.25 : 0.45;
      vehicle.fuel = Math.max(0, vehicle.fuel - rate * dt * (speedAbs / 35));
    }
  }

  carGroup.position.y = 0;
  const targetTilt = steer * 0.03 * Math.min(1, speedAbs / 60) * (vehicle.speed < 0 ? -1 : 1);
  carGroup.rotation.z = THREE.MathUtils.lerp(carGroup.rotation.z, targetTilt, dt * 5);

  const speedo = document.getElementById('speedo');
  speedo.classList.toggle('show', speedAbs > 3);
  if (speedAbs > 3) {
    document.getElementById('speedoNum').textContent =
      (vehicle.speed < 0 ? 'R ' : '') + Math.round(speedAbs);
    const pct = Math.min(1, speedAbs / vehicle.maxSpeed);
    const arc = document.getElementById('speedoArc');
    arc.style.strokeDashoffset = (301.6 * (1 - pct)).toFixed(1);
    arc.style.stroke = pct > 0.85 ? '#ff5252' : pct > 0.6 ? '#ffb74d' : '#ffd54f';
  }
}

function updatePlayerMovement(dt, time) {
  if (inCar || !playerAvatar.visible) return;

  const speed = keys['ShiftLeft'] ? 10 : 5;
  _v1.set(0, 0, 0);
  if (keys['KeyW'] || keys['ArrowUp']) _v1.z -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) _v1.z += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) _v1.x -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) _v1.x += 1;

  if (_v1.lengthSq() > 0) {
    _v1.normalize();
    camera.getWorldDirection(_v2);
    _v2.y = 0; _v2.normalize();
    _v3.crossVectors(_v2, new THREE.Vector3(0, 1, 0)).normalize();

    const wm = _v2.clone().multiplyScalar(-_v1.z).addScaledVector(_v3, _v1.x);
    const nx = playerAvatar.position.x + wm.x * speed * dt;
    const nz = playerAvatar.position.z + wm.z * speed * dt;

    if (isInsideIsland(nx, nz, 0.95)) {
      playerAvatar.position.x = nx;
      playerAvatar.position.z = nz;
    }

    const targetY = Math.atan2(wm.x, wm.z);
    let delta = targetY - playerAvatar.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    playerAvatar.rotation.y += delta * Math.min(1, dt * 10);
    playerAvatar.position.y = Math.abs(Math.sin(time * 10)) * 0.05;
  } else {
    playerAvatar.position.y = 0;
  }
}

// Nuqta orol ichidami? (ray-casting polygon test, normalized uv da)
function isInsideIsland(worldX, worldZ, shrink = 1) {
  const u = worldX / WORLD + 0.5;
  const v = worldZ / WORLD + 0.5;
  // Markazga nisbatan kichraytirish
  const cu = 0.5 + (u - 0.5) / shrink;
  const cv = 0.5 + (v - 0.5) / shrink;

  let inside = false;
  for (let i = 0, j = ISLAND_UV.length - 1; i < ISLAND_UV.length; j = i++) {
    const xi = ISLAND_UV[i][0], yi = ISLAND_UV[i][1];
    const xj = ISLAND_UV[j][0], yj = ISLAND_UV[j][1];
    const intersect = ((yi > cv) !== (yj > cv)) &&
      (cu < (xj - xi) * (cv - yi) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// =========================================================
// OB-HAVO (QOR)
// =========================================================
function updateWeather(dt, time) {
  if (!snowSystem) return;
  snowSystem.visible = winter;
  if (!winter) return;

  const pos = snowSystem.geometry.attributes.position.array;
  const speeds = snowSystem.userData.speeds;
  const drift = snowSystem.userData.drift;
  const COUNT = snowSystem.userData.count;

  const cx = camera.position.x;
  const cz = camera.position.z;

  for (let i = 0; i < COUNT; i++) {
    const i3 = i * 3;
    pos[i3 + 1] -= speeds[i] * dt;
    pos[i3] += drift[i * 2] * dt;
    pos[i3 + 2] += drift[i * 2 + 1] * dt;

    if (pos[i3 + 1] < 0) {
      pos[i3 + 1] = 45 + Math.random() * 20;
      pos[i3] = cx + (Math.random() - 0.5) * 100;
      pos[i3 + 2] = cz + (Math.random() - 0.5) * 100;
    }
  }
  snowSystem.geometry.attributes.position.needsUpdate = true;
}

function updateSnowKids(dt, time) {
  if (!snowKids.length) return;
  for (let i = 0; i < snowKids.length; i++) {
    const kid = snowKids[i];
    kid.visible = winter;
    if (!winter) continue;

    const t = time * 1.5 + kid.userData.phase;
    kid.rotation.x = Math.abs(Math.sin(t)) * 0.35;

    const sb = kid.getObjectByName('snowball');
    if (sb) {
      sb.scale.setScalar(0.7 + Math.sin(t * 0.5) * 0.4);
      sb.position.y = 0.3 + Math.sin(t) * 0.05;
    }

    kid.position.x = kid.userData.basePos.x + Math.sin(t * 0.3) * 0.6;
    kid.position.z = kid.userData.basePos.z + Math.cos(t * 0.25) * 0.6;
  }
}

// =========================================================
// SALYUT
// =========================================================
function spawnFirework() {
  if (fireworks.length + rockets.length >= MAX_FIREWORKS + 2) return;

  const startX = (Math.random() - 0.5) * 140 + camera.position.x;
  const startZ = (Math.random() - 0.5) * 140 + camera.position.z;

  const rocket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 1.8, 5),
    new THREE.MeshBasicMaterial({ color: 0xffcc00 })
  );
  rocket.position.set(startX, 0, startZ);
  scene.add(rocket);

  rockets.push({ mesh: rocket, vy: 36 + Math.random() * 14, targetY: 42 + Math.random() * 24 });
}

function explodeFirework(x, y, z) {
  const colors = [0xff2a2a, 0xffaa00, 0xffee00, 0x2aff5a, 0x2a99ff, 0xaa2aff, 0xffffff];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const COUNT = 60;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(COUNT * 3);
  const velocities = new Float32Array(COUNT * 3);

  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = 6 + Math.random() * 6;
    velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
    velocities[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
    velocities[i * 3 + 2] = Math.cos(phi) * speed;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const m = new THREE.PointsMaterial({
    color, size: 0.75, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const points = new THREE.Points(geo, m);
  scene.add(points);

  const flash = new THREE.PointLight(color, 3, 70);
  flash.position.set(x, y, z);
  scene.add(flash);

  fireworks.push({ points, velocities, age: 0, life: 2.2, flash, flashLife: 0.3 });
}

function updateFireworks(dt) {
  const h = gameDate.getHours();
  const isNight = h >= 19 || h <= 5;

  const isNewYear =
    gameDate.getMonth() === 11 && gameDate.getDate() === 31 &&
    gameDate.getHours() === 23 && gameDate.getMinutes() >= 55;

  if (isNewYear && newYearDone !== gameDate.toDateString()) {
    newYearDone = gameDate.toDateString();
    for (let i = 0; i < 10; i++) setTimeout(() => spawnFirework(), i * 400);
    toast('🎆 YANGI YIL BILAN! 🎆');
  }

  if (winter && isNight && Math.random() < 0.005) spawnFirework();

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.mesh.position.y += r.vy * dt;
    r.vy -= 15 * dt;
    if (r.mesh.position.y >= r.targetY || r.vy <= 0) {
      explodeFirework(r.mesh.position.x, r.mesh.position.y, r.mesh.position.z);
      scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      rockets.splice(i, 1);
    }
  }

  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i];
    f.age += dt;
    const pos = f.points.geometry.attributes.position.array;
    for (let j = 0; j < f.velocities.length / 3; j++) {
      const j3 = j * 3;
      pos[j3] += f.velocities[j3] * dt;
      pos[j3 + 1] += f.velocities[j3 + 1] * dt;
      pos[j3 + 2] += f.velocities[j3 + 2] * dt;
      f.velocities[j3] *= 0.985;
      f.velocities[j3 + 1] = f.velocities[j3 + 1] * 0.985 - 6 * dt;
      f.velocities[j3 + 2] *= 0.985;
    }
    f.points.geometry.attributes.position.needsUpdate = true;
    f.points.material.opacity = Math.max(0, 1 - f.age / f.life);

    if (f.flash) {
      f.flashLife -= dt;
      f.flash.intensity = Math.max(0, 3 * (f.flashLife / 0.3));
      if (f.flashLife <= 0) { scene.remove(f.flash); f.flash = null; }
    }

    if (f.age >= f.life) {
      scene.remove(f.points);
      f.points.geometry.dispose();
      f.points.material.dispose();
      if (f.flash) scene.remove(f.flash);
      fireworks.splice(i, 1);
    }
  }
}

// =========================================================
// YAQIN OBYEKTLAR
// =========================================================
function updateNearest() {
  const pos = inCar ? carGroup.position : playerAvatar.position;

  nearSalon = null;
  let minS = 999;
  for (const s of salons) {
    const d = pos.distanceTo(s.position);
    if (d < s.radius && d < minS) { minS = d; nearSalon = s; }
  }

  nearStation = null;
  let minSt = 999;
  for (const st of fuelStations) {
    const d = pos.distanceTo(st.position);
    if (d < st.radius && d < minSt) { minSt = d; nearStation = st; }
  }

  for (const st of fuelStations) {
    if (st.type === 'methane') st.open = winter ? (gameTemp > -10) : true;
    else st.open = true;
  }

  const promptEl = document.getElementById('prompt');
  let html = '';
  if (nearSalon) {
    html = `<span class="key">F</span>${nearSalon.name}`;
  } else if (nearStation) {
    html = nearStation.open
      ? `<span class="key">F</span>${nearStation.label} — YOQILG‘I`
      : `❌ ${nearStation.label} YOPIQ (sovuq < −10°C)`;
  } else if (!inCar) {
    const d = playerAvatar.position.distanceTo(carGroup.position);
    if (d < 7) html = `<span class="key">E</span>MASHINAGA O‘TIRISH`;
  } else {
    html = `<span class="key">E</span>mashinadan tushish`;
  }

  if (html) {
    if (promptEl.dataset.html !== html) {
      promptEl.innerHTML = html;
      promptEl.dataset.html = html;
    }
    promptEl.classList.add('show');
  } else {
    promptEl.classList.remove('show');
    promptEl.dataset.html = '';
  }
}

// =========================================================
// KAMERA
// =========================================================
let camTarget = new THREE.Vector3();
function updateCamera(dt) {
  const target = inCar ? carGroup.position : playerAvatar.position;
  const offset = inCar
    ? new THREE.Vector3(0, 7, 14).applyQuaternion(carGroup.quaternion)
    : new THREE.Vector3(0, 5, 10);

  const desired = _v1.copy(target).add(offset);
  camera.position.lerp(desired, Math.min(1, dt * 4));
  camTarget.lerp(target, Math.min(1, dt * 6));
  camera.lookAt(camTarget.x, camTarget.y + 1.8, camTarget.z);

  sun.position.copy(target).add(_v2.set(55, 85, 35));
  sun.target.position.copy(target);
  sun.target.updateMatrixWorld();

  playerLight.position.copy(target).add(_v2.set(0, 6, 0));
}

// =========================================================
// YORUG‘LIK / KUN-TUN
// =========================================================
function updateLighting() {
  const h = gameDate.getHours() + gameDate.getMinutes() / 60;
  let daylight = 1;
  if (h < 5 || h > 20) daylight = 0.05;
  else if (h < 7) daylight = (h - 5) / 2;
  else if (h > 18) daylight = (20 - h) / 2;

  sun.intensity = daylight * 1.4 + 0.05;
  ambient.intensity = 0.25 + daylight * 0.55;
  moon.intensity = (1 - daylight) * 0.35;
  playerLight.intensity = (1 - daylight) * 1.6;

  const dayColor = new THREE.Color(winter ? 0xa9c6de : 0x6fb6d6);
  const nightColor = new THREE.Color(0x07101f);
  scene.background.lerpColors(nightColor, dayColor, daylight);
  scene.fog.color.copy(scene.background);
  if (skyMaterial) {
    skyMaterial.uniforms.topColor.value.set(daylight > 0.08 ? (winter ? 0x7798b4 : 0x2879b7) : 0x07101f);
    skyMaterial.uniforms.horizonColor.value.set(daylight > 0.08 ? (winter ? 0xc7d7e4 : 0xb8dff0) : 0x17263c);
  }
}

// =========================================================
// HUD
// =========================================================
function updateHUD() {
  const hud = document.getElementById('hud');
  const h = String(gameDate.getHours()).padStart(2, '0');
  const m = String(gameDate.getMinutes()).padStart(2, '0');
  const d = gameDate.getDate();
  const mo = gameDate.getMonth() + 1;
  const tempStr = gameTemp >= 0 ? `+${gameTemp.toFixed(1)}°C` : `${gameTemp.toFixed(1)}°C`;
  const fuelColor = vehicle.fuel < 20 ? '#ff5252' : vehicle.fuel < 50 ? '#ffb74d' : '#4caf50';

  hud.innerHTML = `
    <div class="row"><span class="lbl">Hudud</span><b>Hilol · Qarshi</b></div>
    <div class="row"><span class="lbl">Sana</span><b>${d}.${mo} · ${h}:${m}</b></div>
    <div class="row"><span class="lbl">Harorat</span><b>${tempStr}</b></div>
    <div class="row"><span class="lbl">Mavsum</span><b>${winter ? '❄️ Qish' : '☀️ Issiq'}</b></div>
    <div class="row"><span class="lbl">Pul</span><b>$${money.toLocaleString()}</b></div>
    <div class="row"><span class="lbl">Mashina</span><b style="font-size:11px">${vehicle.def?.name || '—'}</b></div>
    <div class="row">
      <span class="lbl">Yoqilg‘i</span>
      <div class="fuel-bar"><div class="fuel-fill" style="width:${vehicle.fuel}%;background:${fuelColor}"></div></div>
      <b style="color:${fuelColor};font-size:11px">${vehicle.fuel.toFixed(0)}%</b>
    </div>
    <div class="row"><span class="lbl">Holat</span><b>${inCar ? '🚗 Mashinada' : '🚶 Piyoda'}</b></div>
  `;
}

// =========================================================
// MINIMAP (rasmdagi xarita shakli)
// =========================================================
function drawMinimap() {
  const canvas = document.getElementById('minimap');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // Dengiz foni
  ctx.fillStyle = '#0e5b8c';
  ctx.fillRect(0, 0, W, H);

  // Orol (qizil chiziq ichi) — quruqlik
  ctx.beginPath();
  ISLAND_UV.forEach(([u, v], i) => {
    const x = u * W, y = v * H;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = '#c9c2a6';
  ctx.fill();
  ctx.strokeStyle = '#e53935';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Yashil dalalar
  ctx.fillStyle = 'rgba(140,195,110,0.75)';
  // G‘arbiy dala
  ctx.fillRect(0.16 * W, 0.19 * H, 0.27 * W, 0.23 * H);
  // Sharqiy dala
  ctx.fillRect(0.58 * W, 0.53 * H, 0.30 * W, 0.20 * H);

  // Mahalla hududlari
  ctx.fillStyle = 'rgba(225,224,218,0.8)';
  ctx.fillRect(0.19 * W, 0.38 * H, 0.27 * W, 0.42 * H);
  ctx.fillRect(0.45 * W, 0.12 * H, 0.22 * W, 0.34 * H);

  // Daryo
  ctx.strokeStyle = '#3ca4d8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0.86 * W, 0.68 * H);
  ctx.quadraticCurveTo(0.68 * W, 0.90 * H, 0.42 * W, 0.90 * H);
  ctx.lineTo(0.30 * W, 0.85 * H);
  ctx.stroke();

  // Asosiy yo‘l
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0.50 * W, 0.10 * H);
  ctx.lineTo(0.47 * W, 0.28 * H);
  ctx.lineTo(0.45 * W, 0.56 * H);
  ctx.lineTo(0.44 * W, 0.86 * H);
  ctx.stroke();

  // Shoxobcha yo‘l
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0.475 * W, 0.25 * H);
  ctx.lineTo(0.67 * W, 0.36 * H);
  ctx.stroke();

  // Landmarklar
  LANDMARKS.forEach(lm => {
    const x = lm.u * W, y = lm.v * H;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#1e88e5';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Salonlar (ko‘k/yashil)
  salons.forEach(s => {
    const u = s.position.x / WORLD + 0.5;
    const v = s.position.z / WORLD + 0.5;
    ctx.fillStyle = s.type === 'national' ? '#42a5f5' : '#66bb6a';
    ctx.fillRect(u * W - 5, v * H - 5, 10, 10);
  });

  // Zapravkalar
  fuelStations.forEach(st => {
    const u = st.position.x / WORLD + 0.5;
    const v = st.position.z / WORLD + 0.5;
    ctx.fillStyle = st.type === 'petrol' ? '#e53935'
                  : st.type === 'methane' ? '#43a047' : '#1e88e5';
    ctx.beginPath();
    ctx.arc(u * W, v * H, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // O‘yinchi / mashina pozitsiyasi
  const p = inCar ? carGroup.position : playerAvatar.position;
  const pu = p.x / WORLD + 0.5;
  const pv = p.z / WORLD + 0.5;
  const px = pu * W, py = pv * H;

  // Yo‘nalish ko‘rsatkichi
  const rot = inCar ? carGroup.rotation.y : playerAvatar.rotation.y;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-rot);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-6, 7);
  ctx.lineTo(6, 7);
  ctx.closePath();
  ctx.fillStyle = '#ffd54f';
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// =========================================================
// PERF / TOAST / SALON / REFUEL
// =========================================================
function updatePerf(dt) {
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.5) {
    fpsValue = Math.round(fpsFrames / fpsAccum);
    fpsAccum = 0; fpsFrames = 0;
    const el = document.getElementById('fpsVal');
    el.textContent = fpsValue;
    el.className = fpsValue < 30 ? 'low' : fpsValue < 50 ? 'mid' : '';
    document.getElementById('drawVal').textContent = drawCalls;
  }
}

function toast(msg, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'show' + (isError ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 2400);
}

function openSalonUI(salon) {
  const ui = document.getElementById('salonUI');
  const list = VEHICLES.filter(v => v.salon === salon.type);
  const fuelLabels = { petrol:'⛽ Benzin', methane:'💚 Metan', electric:'⚡ Elektr', hybrid:'🔋 Gibrid' };

  let html = `<h2>${salon.name}</h2>`;
  html += `<div class="subtitle">Avtomobil tanlang</div>`;
  html += `<div class="money"><span>💵 Hisobingiz</span><span>$${money.toLocaleString()}</span></div>`;

  for (const v of list) {
    const priceHtml = v.price === 0
      ? '<span class="price free">BEPUL</span>'
      : `<span class="price ${v.fuel === 'petrol' ? 'expensive' : ''}">$${v.price.toLocaleString()}</span>`;
    html += `
      <div class="car-item" data-id="${v.id}">
        <div>
          <div class="name">${v.name}</div>
          <div class="tag">
            <span>${fuelLabels[v.fuel] || v.fuel}</span>
            <span>🏁 ${v.max} km/h</span>
            <span>⚡ ${v.acc}</span>
          </div>
        </div>
        ${priceHtml}
      </div>`;
  }
  html += `<button class="close" id="closeSalon">Yopish (Esc)</button>`;

  ui.innerHTML = html;
  ui.classList.add('show');

  ui.querySelectorAll('.car-item').forEach(el => {
    el.addEventListener('click', () => {
      const v = VEHICLES.find(x => x.id === el.dataset.id);
      if (!v) return;
      buyVehicle(v);
      closeSalonUI();
    });
  });
  document.getElementById('closeSalon').onclick = closeSalonUI;
}

function closeSalonUI() {
  document.getElementById('salonUI').classList.remove('show');
}

function buyVehicle(v) {
  if (money < v.price) { toast('💸 Pul yetarli emas!', true); return; }
  money -= v.price;
  // Eski mashina joyida saqlab, yangisini o‘sha joyga qo‘yish
  const oldPos = carGroup.position.clone();
  const oldRot = carGroup.rotation.y;
  buildCar(v);
  carGroup.position.copy(oldPos);
  carGroup.rotation.y = oldRot;
  toast(`✅ ${v.name} sotib olindi!`);
}

function tryRefuel(station) {
  if (!station.open) {
    toast(`❌ ${station.label} yopiq (sovuq < −10°C)`, true);
    return;
  }
  const ft = vehicle.fuelType;
  let ok = false;
  if (station.type === 'petrol' && ft === 'petrol') ok = true;
  if (station.type === 'methane' && ft === 'methane') ok = true;
  if (station.type === 'electric' && (ft === 'electric' || ft === 'hybrid')) ok = true;
  if (!ok) { toast(`❌ Bu mashina ${station.label} qabul qilmaydi`, true); return; }
  if (vehicle.fuel >= 100) { toast('⛽ Bak to‘la'); return; }

  const pricePerUnit = station.type === 'petrol' ? 1.2
                     : station.type === 'methane' ? 0.5 : 0.8;
  const cost = Math.ceil((100 - vehicle.fuel) * pricePerUnit);
  if (money < cost) { toast(`💸 Pul yetarli emas ($${cost})`, true); return; }
  money -= cost;
  vehicle.fuel = 100;
  toast(`✅ To‘ldirildi! −$${cost}`);
}

// ---------- START ----------
init();
