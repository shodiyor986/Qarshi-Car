import * as THREE from 'three';

/* =========================================================
   QARSHI CAR — to‘liq qayta yozilgan versiya
   ========================================================= */

// ---------- GLOBAL STATE ----------
let renderer, scene, camera, clock;
let sun, moon, ambient;
let carGroup, playerAvatar;
let carVisible = true;
let inCar = true;
let keys = {};

let snowSystem = null;
let snowKids = [];
let fireworks = [];        // active firework particles
let rockets = [];          // rising rockets
let fuelStations = [];
let salons = [];
let nearSalon = null;
let nearStation = null;

let money = 25000;
let gameDate = new Date();
let gameTemp = 15;
let winter = false;

let vehicle = {
  speed: 0,
  maxSpeed: 105,
  accel: 18,
  fuel: 100,
  fuelType: 'petrol',   // petrol | methane | electric | hybrid
  def: null,
  purchased: {}
};

let newYearDone = null;
let promptTimer = 0;
let toastTimer = 0;

const VEHICLES = [
  // Milliy — BENZIN (qimmatroq)
  { id:'damas_petrol',   name:'Damas (Benzin)',    price:0,      max:105, acc:18, color:0xe8e8e8, fuel:'petrol',  salon:'national', type:'hatch' },
  { id:'matiz_petrol',   name:'Matiz (Benzin)',    price:18000,  max:125, acc:22, color:0x40a4db, fuel:'petrol',  salon:'national', type:'hatch' },
  { id:'nexia_petrol',   name:'Nexia 3 (Benzin)',  price:42000,  max:155, acc:26, color:0x263f70, fuel:'petrol',  salon:'national', type:'sedan' },
  { id:'lacetti_petrol', name:'Lacetti (Benzin)',  price:65000,  max:165, acc:28, color:0x25282d, fuel:'petrol',  salon:'national', type:'sedan' },

  // Milliy — METAN (arzonroq)
  { id:'damas_methane',   name:'Damas (Metan)',    price:0,     max:95,  acc:16, color:0xc0c0c0, fuel:'methane', salon:'national', type:'hatch' },
  { id:'matiz_methane',   name:'Matiz (Metan)',    price:13000, max:115, acc:20, color:0x40a4db, fuel:'methane', salon:'national', type:'hatch' },
  { id:'nexia_methane',   name:'Nexia 3 (Metan)',  price:37000, max:145, acc:24, color:0x263f70, fuel:'methane', salon:'national', type:'sedan' },

  // Elektr / gibrid
  { id:'leaf',           name:'Nissan Leaf (Elektr)', price:120000, max:150, acc:28, color:0x2e8b57, fuel:'electric', salon:'electric', type:'hatch' },
  { id:'prius',          name:'Toyota Prius (Gibrid)',price:95000,  max:160, acc:26, color:0xb0b0b0, fuel:'hybrid',   salon:'electric', type:'sedan' },
  { id:'byd_seal',       name:'BYD Seal (Elektr)',   price:220000, max:180, acc:35, color:0x1a1a2e, fuel:'electric', salon:'electric', type:'sedan' },
  { id:'tesla_model3',   name:'Tesla Model 3 (Elektr)',price:250000,max:200, acc:40, color:0xffffff, fuel:'electric', salon:'electric', type:'sedan' }
];

// default start vehicle
const START_VEHICLE = VEHICLES[0];

// ---------- MATERIAL HELPERS ----------
function mat(color, roughness = 0.6, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function carPaint(color) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.85,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2
  });
}

function glassMat() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x8fc7db,
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 1.3,
    side: THREE.DoubleSide
  });
}

function emissiveMat(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.3
  });
}

// ---------- INIT ----------
function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ecae6);
  scene.fog = new THREE.Fog(0x8ecae6, 100, 500);

  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 8, 12);

  clock = new THREE.Clock();

  // LIGHTS
  ambient = new THREE.AmbientLight(0xffffff, 0.55);
  scene.add(ambient);

  sun = new THREE.DirectionalLight(0xfff2d0, 1.3);
  sun.position.set(60, 90, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -120;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  moon = new THREE.DirectionalLight(0x9bb8e0, 0.25);
  moon.position.set(-60, 80, -40);
  scene.add(moon);

  // WORLD
  buildGround();
  buildRoads();
  buildBuildings();
  buildTrees();
  buildStreetLights();
  buildSalons();
  buildFuelStations();
  buildSnowKids();

  // CAR + PLAYER
  buildCar(START_VEHICLE);
  buildAvatar();

  // WEATHER
  buildSnowSystem();

  // EVENTS + UI
  addEvents();
  updateDate();
  updateHUD();

  animate();
}

// ---------- WORLD ----------
function buildGround() {
  const geo = new THREE.PlaneGeometry(1200, 1200, 40, 40);
  const m = new THREE.MeshStandardMaterial({ color: 0x4a7c3f, roughness: 0.95 });
  const ground = new THREE.Mesh(geo, m);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'ground';
  scene.add(ground);
}

function buildRoads() {
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.85 });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, emissive: 0x222222 });

  // Main road (N-S) along x=0
  const road1 = new THREE.Mesh(new THREE.PlaneGeometry(14, 400), roadMat);
  road1.rotation.x = -Math.PI / 2;
  road1.position.y = 0.02;
  road1.receiveShadow = true;
  scene.add(road1);

  // Cross road (E-W) along z=0
  const road2 = new THREE.Mesh(new THREE.PlaneGeometry(400, 14), roadMat);
  road2.rotation.x = -Math.PI / 2;
  road2.position.y = 0.02;
  road2.receiveShadow = true;
  scene.add(road2);

  // Center dashes on road1
  for (let z = -180; z < 180; z += 14) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 5), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.03, z);
    scene.add(dash);
  }
  // Side lines road1
  for (const x of [-6.5, 6.5]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 400), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.03, 0);
    scene.add(line);
  }

  // Cross road dashes
  for (let x = -180; x < 180; x += 14) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.4), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.03, 0);
    scene.add(dash);
  }
}

function buildBuildings() {
  const positions = [
    [-35, 0, 55, 18, 22, 18],
    [-35, 0, -55, 16, 18, 16],
    [35, 0, 55, 16, 20, 16],
    [60, 0, 30, 14, 16, 14],
    [-60, 0, -30, 14, 16, 14],
    [80, 0, -50, 20, 24, 18],
    [-80, 0, 60, 18, 20, 16],
    [40, 0, -140, 22, 26, 20],
    [-50, 0, 130, 20, 22, 18],
    [120, 0, 80, 16, 18, 16],
    [-120, 0, -80, 16, 18, 16]
  ];

  positions.forEach(([x, y, z, w, h, d]) => {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      mat(0xb8b4a8, 0.85, 0.05)
    );
    b.position.set(x, h / 2, z);
    b.castShadow = true;
    b.receiveShadow = true;
    scene.add(b);

    // Windows (grid of emissive rectangles)
    const winCols = Math.floor(w / 3);
    const winRows = Math.floor(h / 3.5);
    for (let i = 0; i < winCols; i++) {
      for (let j = 0; j < winRows; j++) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(1.2, 1.5),
          emissiveMat(0xffd88a, 0.35)
        );
        win.position.set(
          x - w / 2 + 1.8 + i * 3,
          2 + j * 3.5,
          z + d / 2 + 0.05
        );
        scene.add(win);
        // Back windows
        const winB = win.clone();
        winB.position.z = z - d / 2 - 0.05;
        winB.rotation.y = Math.PI;
        scene.add(winB);
      }
    }
  });
}

function buildTrees() {
  const treePos = [
    [-18, 18], [18, 18], [-18, -18], [18, -18],
    [-70, 70], [70, -70], [-70, -70], [70, 70],
    [-100, 0], [100, 0], [0, 100], [0, -100],
    [-40, 90], [40, -90], [90, 50], [-90, -50]
  ];
  treePos.forEach(([x, z]) => {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.35, 2.5, 8),
      mat(0x6b4423, 0.95, 0)
    );
    trunk.position.set(x, 1.25, z);
    trunk.castShadow = true;
    scene.add(trunk);

    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(2, 5, 10),
      mat(0x2d5a2d, 0.9, 0.05)
    );
    leaves.position.set(x, 4.5, z);
    leaves.castShadow = true;
    scene.add(leaves);
  });
}

function buildStreetLights() {
  for (let z = -150; z <= 150; z += 30) {
    for (const x of [-7.5, 7.5]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.15, 6, 6),
        mat(0x333333, 0.6, 0.6)
      );
      pole.position.set(x, 3, z);
      pole.castShadow = true;
      scene.add(pole);

      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 10, 10),
        emissiveMat(0xffe28a, 0.9)
      );
      lamp.position.set(x, 6.2, z);
      scene.add(lamp);

      const light = new THREE.PointLight(0xffdd88, 0.7, 22);
      light.position.set(x, 6, z);
      scene.add(light);
    }
  }
}

// ---------- SALONS ----------
function createSalon(position, type, name) {
  const g = new THREE.Group();

  const bodyColor = type === 'national' ? 0x1e5aa8 : 0x2e8b57;
  const accentColor = type === 'national' ? 0x4a90e2 : 0x4caf50;

  // Building base
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(22, 6, 16),
    mat(0x2a2a2e, 0.8, 0.15)
  );
  base.position.y = 3;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(23.5, 0.6, 17.5),
    mat(bodyColor, 0.5, 0.3)
  );
  roof.position.y = 6.3;
  g.add(roof);

  // Sign board
  const signMat = emissiveMat(accentColor, 1.1);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(18, 1.4, 0.3), signMat);
  sign.position.set(0, 7.5, 8.5);
  g.add(sign);

  const signText = makeTextSprite(name, { fontSize: 64, color: '#ffffff', bgColor: 'rgba(0,0,0,0)' });
  signText.position.set(0, 7.5, 8.7);
  signText.scale.set(16, 1.4, 1);
  g.add(signText);

  // GLASS FRONT — big transparent facade
  const glassMatFront = new THREE.MeshPhysicalMaterial({
    color: 0x8fc7db,
    metalness: 0.15,
    roughness: 0.05,
    transmission: 0.92,
    thickness: 0.08,
    transparent: true,
    opacity: 0.75,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide
  });
  const frontGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 5.2),
    glassMatFront
  );
  frontGlass.position.set(0, 3, 8.05);
  g.add(frontGlass);

  // Side glass (left/right)
  for (const sx of [-1, 1]) {
    const sg = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 5.2),
      glassMatFront
    );
    sg.position.set(sx * 11.05, 3, 0);
    sg.rotation.y = sx * -Math.PI / 2;
    g.add(sg);
  }

  // Glass frame bars
  const frameMat = mat(0x1a1a1e, 0.6, 0.5);
  for (const x of [-10, -5, 0, 5, 10]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.4, 0.25), frameMat);
    bar.position.set(x, 3, 8.15);
    g.add(bar);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.3, 0.3), frameMat);
  topBar.position.set(0, 5.6, 8.15);
  g.add(topBar);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.3, 0.3), frameMat);
  botBar.position.set(0, 0.5, 8.15);
  g.add(botBar);

  // Interior lights
  const interiorLight1 = new THREE.PointLight(
    type === 'national' ? 0x66aaff : 0x66ff99, 1.8, 28
  );
  interiorLight1.position.set(0, 5, 0);
  g.add(interiorLight1);

  // Sample vehicles inside (display cars)
  const displayCar1 = buildSmallCar(type === 'national' ? 0xe8e8e8 : 0x2e8b57);
  displayCar1.position.set(-5, 0.2, 2);
  displayCar1.rotation.y = 0.3;
  g.add(displayCar1);

  const displayCar2 = buildSmallCar(type === 'national' ? 0x263f70 : 0xffffff);
  displayCar2.position.set(5, 0.2, 2);
  displayCar2.rotation.y = -0.3;
  g.add(displayCar2);

  // Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 14),
    mat(0xcfd3d6, 0.4, 0.3)
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.1;
  g.add(floor);

  g.position.copy(position);
  scene.add(g);

  salons.push({
    group: g,
    position: position.clone(),
    type,
    name,
    radius: 26
  });

  return g;
}

// Small simplified car for dealership display
function buildSmallCar(color) {
  const g = new THREE.Group();
  const paint = carPaint(color);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.6, 3.8),
    paint
  );
  body.position.y = 0.6;
  body.castShadow = true;
  g.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.5, 1.8),
    paint
  );
  cabin.position.set(0, 1.1, -0.2);
  cabin.castShadow = true;
  g.add(cabin);

  const win = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.4, 1.6),
    glassMat()
  );
  win.position.set(0, 1.15, -0.2);
  g.add(win);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16),
        mat(0x0a0a0a, 0.9, 0.05)
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(sx * 0.85, 0.3, sz * 1.3);
      g.add(w);
    }
  }
  return g;
}

function buildSalons() {
  // National salon — right side of road
  createSalon(new THREE.Vector3(38, 0, 32), 'national', 'MILLIY AVTOSALON');
  // Electric salon — left side
  createSalon(new THREE.Vector3(-38, 0, 32), 'electric', 'ELEKTR / GIBRID');
  // Another national salon deeper
  createSalon(new THREE.Vector3(38, 0, -110), 'national', 'MILLIY AVTOSALON 2');
}

// ---------- FUEL STATIONS ----------
function buildFuelStations() {
  const stations = [
    { x: 38, z: -60, type: 'petrol', label: 'BENZIN' },
    { x: -38, z: -60, type: 'methane', label: 'METAN' },
    { x: 0, z: -140, type: 'electric', label: 'ELEKTR' },
    { x: 80, z: -20, type: 'methane', label: 'METAN' },
    { x: -80, z: -20, type: 'petrol', label: 'BENZIN' }
  ];
  stations.forEach(s => createFuelStation(s.x, s.z, s.type, s.label));
}

function createFuelStation(x, z, type, label) {
  const g = new THREE.Group();
  const colors = {
    petrol: 0xd32f2f,
    methane: 0x2e7d32,
    electric: 0x1565c0
  };
  const c = colors[type] || 0x888888;

  // Canopy
  const canopyTop = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.4, 10),
    mat(0x222226, 0.6, 0.4)
  );
  canopyTop.position.y = 5;
  canopyTop.castShadow = true;
  g.add(canopyTop);

  const canopyStripe = new THREE.Mesh(
    new THREE.BoxGeometry(14.2, 0.25, 10.2),
    emissiveMat(c, 1.0)
  );
  canopyStripe.position.y = 4.8;
  g.add(canopyStripe);

  // Pillars
  for (const sx of [-6, 6]) {
    for (const sz of [-4, 4]) {
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 5, 8),
        mat(0x333338, 0.5, 0.5)
      );
      p.position.set(sx, 2.5, sz);
      p.castShadow = true;
      g.add(p);
    }
  }

  // Pumps
  for (const px of [-4, 4]) {
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 2.4, 0.8),
      mat(0xeeeeee, 0.5, 0.2)
    );
    pump.position.set(px, 1.2, 0);
    pump.castShadow = true;
    g.add(pump);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.6),
      emissiveMat(c, 1.2)
    );
    screen.position.set(px, 1.8, 0.41);
    g.add(screen);

    const screen2 = screen.clone();
    screen2.position.z = -0.41;
    screen2.rotation.y = Math.PI;
    g.add(screen2);
  }

  // Light
  const light = new THREE.PointLight(c, 2.2, 24);
  light.position.set(0, 5, 0);
  g.add(light);
  g.userData.light = light;

  // Sign
  const sign = makeTextSprite(label, { fontSize: 64, color: '#ffffff' });
  sign.position.set(0, 6.5, 0);
  sign.scale.set(9, 1.5, 1);
  g.add(sign);

  // Ground concrete pad
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12),
    mat(0x56565a, 0.85, 0.05)
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.04;
  g.add(pad);

  g.position.set(x, 0, z);
  scene.add(g);

  fuelStations.push({
    group: g,
    position: new THREE.Vector3(x, 0, z),
    type,
    label,
    radius: 14,
    open: true,
    light
  });
}

// ---------- SNOW KIDS ----------
function buildSnowKids() {
  const positions = [
    [16, 0, 22],
    [-22, 0, 28],
    [38, 0, -12],
    [-38, 0, -25],
    [8, 0, -40],
    [-8, 0, 40]
  ];
  positions.forEach(([x, y, z], i) => {
    const kid = createKid(i);
    kid.position.set(x, y, z);
    kid.userData = {
      basePos: new THREE.Vector3(x, y, z),
      phase: i * 1.7,
      snowball: kid.getObjectByName('snowball')
    };
    scene.add(kid);
    snowKids.push(kid);
  });
}

function createKid(index) {
  const g = new THREE.Group();
  const jacketColors = [0xd94f4f, 0x4f7fd9, 0xd9a84f, 0x4fd97f, 0xb04fd9, 0xd94f9b];
  const jacketColor = jacketColors[index % jacketColors.length];

  // Legs
  for (const sx of [-0.12, 0.12]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.6, 8),
      mat(0x333333, 0.85, 0.05)
    );
    leg.position.set(sx, 0.3, 0);
    leg.castShadow = true;
    g.add(leg);
  }

  // Body
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.28, 0.75, 10),
    mat(jacketColor, 0.85, 0.05)
  );
  body.position.y = 0.95;
  body.castShadow = true;
  g.add(body);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 14),
    mat(0xf2c9a0, 0.85, 0.05)
  );
  head.position.y = 1.55;
  head.castShadow = true;
  g.add(head);

  // Hat
  const hat = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.35, 12),
    mat(jacketColor, 0.8, 0.05)
  );
  hat.position.y = 1.85;
  g.add(hat);

  // Arms
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8),
      mat(jacketColor, 0.85, 0.05)
    );
    arm.position.set(sx * 0.3, 1.0, 0);
    arm.rotation.z = sx * 0.5;
    arm.castShadow = true;
    g.add(arm);
  }

  // Snowball (held)
  const snowball = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 12),
    mat(0xf0f8ff, 0.9, 0.0)
  );
  snowball.name = 'snowball';
  snowball.position.set(0.25, 1.15, 0.3);
  g.add(snowball);

  return g;
}

// ---------- MAIN CAR ----------
function buildCar(def) {
  if (carGroup) {
    scene.remove(carGroup);
    carGroup.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }

  carGroup = createDetailedVehicle(def);
  carGroup.position.set(0, 0, 0);
  scene.add(carGroup);

  vehicle.def = def;
  vehicle.maxSpeed = def.max;
  vehicle.accel = def.acc;
  vehicle.fuelType = def.fuel;
  vehicle.fuel = 100;
  vehicle.speed = 0;
}

function createDetailedVehicle(def) {
  const g = new THREE.Group();
  const paint = carPaint(def.color);
  const glass = glassMat();
  const trim = mat(0x101012, 0.9, 0.3);
  const chrome = mat(0xdadada, 0.15, 1.0);
  const tireMat = mat(0x0a0a0a, 0.95, 0.05);
  const headLight = emissiveMat(0xfff6d6, 0.9);
  const tailLight = emissiveMat(0xff2a2a, 0.7);

  const isHatch = def.type === 'hatch';
  const L = isHatch ? 3.7 : 4.4;
  const W = 1.78;
  const H = isHatch ? 1.5 : 1.38;

  // Lower body
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.55, L),
    paint
  );
  lower.position.y = 0.55;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  // Hood (front) — lower + slightly forward
  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.96, 0.15, L * 0.32),
    paint
  );
  hood.position.set(0, 0.88, L * 0.31);
  hood.castShadow = true;
  g.add(hood);

  // Trunk (rear) — for sedans
  if (!isHatch) {
    const trunk = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.96, 0.15, L * 0.22),
      paint
    );
    trunk.position.set(0, 0.88, -L * 0.36);
    trunk.castShadow = true;
    g.add(trunk);
  }

  // Cabin
  const cabinL = L * 0.48;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.88, 0.48, cabinL),
    paint
  );
  cabin.position.set(0, 1.05, -0.05);
  cabin.castShadow = true;
  g.add(cabin);

  // Roof trim
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.86, 0.06, cabinL * 0.95),
    paint
  );
  roof.position.set(0, 1.31, -0.05);
  g.add(roof);

  // Windshield — slanted plane in front of cabin
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.82, 0.55, 0.06),
    glass
  );
  windshield.position.set(0, 1.15, cabinL * 0.5 + 0.4);
  windshield.rotation.x = -0.55;
  g.add(windshield);

  // Rear window
  const rearWin = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.82, 0.5, 0.06),
    glass
  );
  rearWin.position.set(0, 1.15, -cabinL * 0.5 - 0.05);
  rearWin.rotation.x = isHatch ? 0.3 : 0.55;
  g.add(rearWin);

  // Side windows
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.38, cabinL * 0.82),
      glass
    );
    sw.position.set(sx * W * 0.44, 1.15, -0.05);
    g.add(sw);
  }

  // Wheels with multi-part (tire + rim + hub)
  const wheelR = 0.35;
  const wheelW = 0.24;
  const wheelBaseF = L * 0.32;
  const wheelBaseR = -L * 0.32;

  for (const sz of [wheelBaseF, wheelBaseR]) {
    for (const sx of [-1, 1]) {
      const wg = new THREE.Group();

      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 24),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wg.add(tire);

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, wheelW * 1.05, 16),
        chrome
      );
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR * 0.2, wheelR * 0.2, wheelW * 1.1, 12),
        trim
      );
      hub.rotation.z = Math.PI / 2;
      wg.add(hub);

      wg.position.set(sx * (W / 2 - 0.12), wheelR, sz);
      g.add(wg);
    }
  }

  // Headlights
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.16, 0.05),
      headLight
    );
    hl.position.set(sx * 0.55, 0.72, L / 2 + 0.01);
    g.add(hl);
  }

  // Taillights
  for (const sx of [-1, 1]) {
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.16, 0.05),
      tailLight
    );
    tl.position.set(sx * 0.55, 0.72, -L / 2 - 0.01);
    g.add(tl);
  }

  // Bumpers
  const bF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 0.18, 0.12), trim);
  bF.position.set(0, 0.35, L / 2 + 0.02);
  g.add(bF);
  const bR = new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 0.18, 0.12), trim);
  bR.position.set(0, 0.35, -L / 2 - 0.02);
  g.add(bR);

  // Grille (front)
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.22, 0.05),
    trim
  );
  grille.position.set(0, 0.55, L / 2 + 0.02);
  g.add(grille);

  // License plates
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.02),
    mat(0xffffff, 0.4, 0.2)
  );
  plate.position.set(0, 0.42, L / 2 + 0.08);
  g.add(plate);
  const plateR = plate.clone();
  plateR.position.z = -L / 2 - 0.08;
  g.add(plateR);

  // Mirrors
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.1, 0.22),
      paint
    );
    mirror.position.set(sx * (W / 2 + 0.05), 1.05, 0.6);
    g.add(mirror);
  }

  return g;
}

// ---------- AVATAR (on-foot player) ----------
function buildAvatar() {
  playerAvatar = new THREE.Group();

  const skin = mat(0xf2c9a0, 0.8, 0.05);
  const shirt = mat(0x2e6ba8, 0.85, 0.05);
  const pants = mat(0x222a3a, 0.85, 0.05);
  const shoe = mat(0x111111, 0.8, 0.05);

  // Legs
  for (const sx of [-0.12, 0.12]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.1, 0.85, 10),
      pants
    );
    leg.position.set(sx, 0.42, 0);
    leg.castShadow = true;
    playerAvatar.add(leg);

    const s = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), shoe);
    s.position.set(sx, 0.04, 0.05);
    s.castShadow = true;
    playerAvatar.add(s);
  }

  // Torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.26, 0.7, 12),
    shirt
  );
  torso.position.y = 1.2;
  torso.castShadow = true;
  playerAvatar.add(torso);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 14),
    skin
  );
  head.position.y = 1.78;
  head.castShadow = true;
  playerAvatar.add(head);

  // Hair
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 14, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    mat(0x2a1a0a, 0.9, 0.05)
  );
  hair.position.y = 1.79;
  playerAvatar.add(hair);

  // Arms
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.08, 0.6, 8),
      shirt
    );
    arm.position.set(sx * 0.32, 1.25, 0);
    arm.rotation.z = sx * 0.15;
    arm.castShadow = true;
    playerAvatar.add(arm);
  }

  playerAvatar.position.set(2, 0, 2);
  playerAvatar.visible = false;
  scene.add(playerAvatar);
}

// ---------- SNOW SYSTEM ----------
function buildSnowSystem() {
  const count = 5000;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const drift = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 300;
    positions[i * 3 + 1] = Math.random() * 60;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 300;
    speeds[i] = 2 + Math.random() * 4;
    drift[i * 2] = (Math.random() - 0.5) * 0.4;
    drift[i * 2 + 1] = (Math.random() - 0.5) * 0.4;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.3,
    transparent: true,
    opacity: 0.9,
    sizeAttenuation: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  snowSystem = new THREE.Points(geo, mat);
  snowSystem.userData = { speeds, drift };
  scene.add(snowSystem);
}

// ---------- TEXT SPRITE ----------
function makeTextSprite(text, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = opts.bgColor || 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `bold ${opts.fontSize || 64}px Arial`;
  ctx.fillStyle = opts.color || '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(8, 2, 1);
  return sprite;
}

// ---------- EVENTS ----------
function addEvents() {
  window.addEventListener('keydown', e => {
    keys[e.code] = true;

    if (e.code === 'KeyE') {
      toggleCarMode();
    }
    if (e.code === 'KeyF') {
      if (nearSalon) openSalonUI(nearSalon);
      else if (nearStation) tryRefuel(nearStation);
    }
    if (e.code === 'Escape') {
      closeSalonUI();
    }
  });
  window.addEventListener('keyup', e => {
    keys[e.code] = false;
  });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function toggleCarMode() {
  if (inCar) {
    // exit car
    inCar = false;
    carVisible = false;
    vehicle.speed = 0;
    playerAvatar.visible = true;
    // place avatar to the side of the car
    const side = new THREE.Vector3(2, 0, 0).applyQuaternion(carGroup.quaternion);
    playerAvatar.position.copy(carGroup.position).add(side);
    playerAvatar.position.y = 0;
    toast('Mashinadan tushdingiz');
  } else {
    // check distance to car
    const d = playerAvatar.position.distanceTo(carGroup.position);
    if (d < 6) {
      inCar = true;
      carVisible = true;
      playerAvatar.visible = false;
      toast('Mashinaga o‘tirdingiz');
    } else {
      toast('Mashina yaqinida emas');
    }
  }
}

// ---------- DATE / WINTER / TEMP ----------
function updateDate() {
  gameDate = new Date();
  const m = gameDate.getMonth();
  const d = gameDate.getDate();
  const h = gameDate.getHours();

  // Winter: Dec 10 - Jan 10
  winter = (m === 11 && d >= 10) || (m === 0 && d <= 10);

  if (winter) {
    // Qish: -15..+5 °C
    const base = -3;
    const variation = Math.sin((h / 24) * Math.PI * 2) * 6;
    gameTemp = base + variation + (Math.random() - 0.5) * 3;
  } else {
    // Issiq mavsum: +12..+30 °C
    const base = 20;
    const variation = Math.sin((h / 24) * Math.PI * 2) * 8;
    gameTemp = base + variation;
  }
}

// ---------- MAIN LOOP ----------
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  updateDate();
  updateWeather(dt, time);
  updateCarMovement(dt);
  updatePlayerMovement(dt, time);
  updateSnowKids(dt, time);
  updateFireworks(dt, time);
  updateNearest();
  updateCamera(dt);
  updateHUD();
  updateLighting();

  renderer.render(scene, camera);
}

// ---------- MOVEMENT ----------
function updateCarMovement(dt) {
  if (!inCar) return;

  if (vehicle.fuel <= 0) {
    vehicle.speed = Math.max(0, vehicle.speed - 10 * dt);
  } else {
    if (keys['KeyW'] || keys['ArrowUp']) {
      vehicle.speed = Math.min(vehicle.maxSpeed, vehicle.speed + vehicle.accel * dt);
    } else if (keys['KeyS'] || keys['ArrowDown']) {
      vehicle.speed = Math.max(0, vehicle.speed - vehicle.accel * 1.6 * dt);
    } else {
      vehicle.speed = Math.max(0, vehicle.speed - 6 * dt);
    }
  }

  let steer = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) steer = 1;
  if (keys['KeyD'] || keys['ArrowRight']) steer = -1;

  if (Math.abs(vehicle.speed) > 1) {
    const turnRate = 1.6 * Math.min(1, vehicle.speed / 40);
    carGroup.rotation.y += steer * turnRate * dt;
  }

  if (vehicle.speed > 0) {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(carGroup.quaternion);
    carGroup.position.addScaledVector(forward, vehicle.speed * dt);
    // fuel consumption
    if (vehicle.fuel > 0) {
      const rate = vehicle.fuelType === 'electric' ? 0.25 : 0.45;
      vehicle.fuel = Math.max(0, vehicle.fuel - rate * dt);
    }
  }

  // world bounds
  carGroup.position.x = THREE.MathUtils.clamp(carGroup.position.x, -250, 250);
  carGroup.position.z = THREE.MathUtils.clamp(carGroup.position.z, -250, 250);
  carGroup.position.y = 0;

  // Tilt slightly when steering
  const targetTilt = steer * 0.03 * Math.min(1, vehicle.speed / 60);
  carGroup.rotation.z = THREE.MathUtils.lerp(carGroup.rotation.z, targetTilt, dt * 5);
}

function updatePlayerMovement(dt, time) {
  if (inCar || !playerAvatar.visible) return;

  const speed = keys['ShiftLeft'] ? 9 : 4.5;
  const move = new THREE.Vector3();

  if (keys['KeyW'] || keys['ArrowUp']) move.z -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) move.z += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) move.x -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) move.x += 1;

  if (move.length() > 0) {
    move.normalize();
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    camDir.y = 0;
    camDir.normalize();
    const right = new THREE.Vector3().crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();

    const worldMove = new THREE.Vector3();
    worldMove.addScaledVector(camDir, -move.z);
    worldMove.addScaledVector(right, move.x);

    playerAvatar.position.addScaledVector(worldMove, speed * dt);
    playerAvatar.position.x = THREE.MathUtils.clamp(playerAvatar.position.x, -250, 250);
    playerAvatar.position.z = THREE.MathUtils.clamp(playerAvatar.position.z, -250, 250);

    // face movement direction
    const targetY = Math.atan2(worldMove.x, worldMove.z);
    let delta = targetY - playerAvatar.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    playerAvatar.rotation.y += delta * Math.min(1, dt * 10);

    // walking bob
    playerAvatar.position.y = Math.abs(Math.sin(time * 10)) * 0.05;
  } else {
    playerAvatar.position.y = 0;
  }
}

// ---------- WEATHER ----------
function updateWeather(dt, time) {
  if (!snowSystem) return;

  snowSystem.visible = winter;
  if (!winter) return;

  const pos = snowSystem.geometry.attributes.position.array;
  const speeds = snowSystem.userData.speeds;
  const drift = snowSystem.userData.drift;

  // Keep snow around camera
  const cx = camera.position.x;
  const cz = camera.position.z;

  for (let i = 0; i < speeds.length; i++) {
    pos[i * 3 + 1] -= speeds[i] * dt;
    pos[i * 3] += drift[i * 2] * dt + Math.sin(time + i) * 0.02;
    pos[i * 3 + 2] += drift[i * 2 + 1] * dt;

    if (pos[i * 3 + 1] < 0) {
      pos[i * 3 + 1] = 40 + Math.random() * 20;
      pos[i * 3] = cx + (Math.random() - 0.5) * 100;
      pos[i * 3 + 2] = cz + (Math.random() - 0.5) * 100;
    }
    // recenter if too far
    if (Math.abs(pos[i * 3] - cx) > 80) pos[i * 3] = cx + (Math.random() - 0.5) * 100;
    if (Math.abs(pos[i * 3 + 2] - cz) > 80) pos[i * 3 + 2] = cz + (Math.random() - 0.5) * 100;
  }
  snowSystem.geometry.attributes.position.needsUpdate = true;

  // Make ground white-ish in winter
  const ground = scene.getObjectByName('ground');
  if (ground) {
    const targetColor = winter ? 0xdde8f0 : 0x4a7c3f;
    ground.material.color.lerp(new THREE.Color(targetColor), dt * 2);
  }
}

// ---------- SNOW KIDS ANIMATION ----------
function updateSnowKids(dt, time) {
  if (!snowKids.length) return;
  snowKids.forEach((kid, i) => {
    if (!winter) {
      kid.visible = false;
      return;
    }
    kid.visible = true;

    // Kids bend forward and roll snowball
    const t = time * 1.5 + kid.userData.phase;
    const bend = Math.abs(Math.sin(t)) * 0.35;
    kid.rotation.x = bend;

    // Snowball grows and rolls
    const sb = kid.userData.snowball;
    if (sb) {
      sb.scale.setScalar(0.7 + Math.sin(t * 0.5) * 0.4);
      sb.position.y = 0.3 + Math.sin(t) * 0.05;
      sb.position.z = 0.3 + Math.cos(t * 0.7) * 0.1;
    }

    // Kids move around slightly
    kid.position.x = kid.userData.basePos.x + Math.sin(t * 0.3) * 0.5;
    kid.position.z = kid.userData.basePos.z + Math.cos(t * 0.25) * 0.5;
  });
}

// ---------- FIREWORKS ----------
function spawnFirework() {
  const startX = (Math.random() - 0.5) * 120 + camera.position.x;
  const startZ = (Math.random() - 0.5) * 120 + camera.position.z;

  // Rocket
  const rocketMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
  const rocket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6),
    rocketMat
  );
  rocket.position.set(startX, 0, startZ);
  scene.add(rocket);

  rockets.push({
    mesh: rocket,
    vy: 35 + Math.random() * 15,
    targetY: 40 + Math.random() * 25,
    age: 0
  });
}

function explodeFirework(x, y, z) {
  const colors = [0xff2a2a, 0xffaa00, 0xffee00, 0x2aff5a, 0x2a99ff, 0xaa2aff, 0xff2aff, 0xffffff];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const color2 = colors[Math.floor(Math.random() * colors.length)];

  const count = 120;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = 6 + Math.random() * 6;

    velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
    velocities[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
    velocities[i * 3 + 2] = Math.cos(phi) * speed;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: Math.random() > 0.5 ? color : color2,
    size: 0.6,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);

  // flash light
  const flash = new THREE.PointLight(color, 3, 60);
  flash.position.set(x, y, z);
  scene.add(flash);

  fireworks.push({
    points,
    velocities,
    age: 0,
    life: 2.5,
    flash,
    flashLife: 0.35
  });
}

function updateFireworks(dt, time) {
  // Night check
  const h = gameDate.getHours();
  const isNight = h >= 19 || h <= 5;

  // New year celebration
  const isNewYear =
    gameDate.getMonth() === 11 &&
    gameDate.getDate() === 31 &&
    gameDate.getHours() === 23 &&
    gameDate.getMinutes() >= 55;

  if (isNewYear && newYearDone !== gameDate.toDateString()) {
    newYearDone = gameDate.toDateString();
    for (let i = 0; i < 15; i++) {
      setTimeout(() => spawnFirework(), i * 350);
    }
    toast('🎆 YANGI YIL BILAN! 🎆');
  }

  // Winter nights: occasional fireworks
  if (winter && isNight && Math.random() < 0.008) {
    spawnFirework();
  }

  // Update rockets
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.age += dt;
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

  // Update firework particle clouds
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i];
    f.age += dt;

    const pos = f.points.geometry.attributes.position.array;
    for (let j = 0; j < f.velocities.length / 3; j++) {
      pos[j * 3] += f.velocities[j * 3] * dt;
      pos[j * 3 + 1] += f.velocities[j * 3 + 1] * dt;
      pos[j * 3 + 2] += f.velocities[j * 3 + 2] * dt;
      // gravity + drag
      f.velocities[j * 3] *= 0.985;
      f.velocities[j * 3 + 1] = f.velocities[j * 3 + 1] * 0.985 - 6 * dt;
      f.velocities[j * 3 + 2] *= 0.985;
    }
    f.points.geometry.attributes.position.needsUpdate = true;

    const t = f.age / f.life;
    f.points.material.opacity = Math.max(0, 1 - t);

    if (f.flash) {
      f.flashLife -= dt;
      f.flash.intensity = Math.max(0, 3 * (f.flashLife / 0.35));
      if (f.flashLife <= 0) {
        scene.remove(f.flash);
        f.flash = null;
      }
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

// ---------- NEAREST ----------
function updateNearest() {
  const pos = inCar ? carGroup.position : playerAvatar.position;

  nearSalon = null;
  let minSalonDist = 999;
  for (const s of salons) {
    const d = pos.distanceTo(s.position);
    if (d < s.radius && d < minSalonDist) {
      minSalonDist = d;
      nearSalon = s;
    }
  }

  nearStation = null;
  let minStationDist = 999;
  for (const st of fuelStations) {
    const d = pos.distanceTo(st.position);
    if (d < st.radius && d < minStationDist) {
      minStationDist = d;
      nearStation = st;
    }
  }

  // Methane stations open based on temperature
  for (const st of fuelStations) {
    if (st.type === 'methane') {
      st.open = winter ? (gameTemp > -10) : true;
      // color the light
      if (st.light) {
        st.light.color.setHex(st.open ? 0x66bb6a : 0xff2222);
      }
    } else {
      st.open = true;
    }
  }

  // Update prompt
  let promptText = '';
  if (nearSalon) {
    promptText = `F — ${nearSalon.name}`;
  } else if (nearStation) {
    promptText = nearStation.open
      ? `F — ${nearStation.label} YOQILG‘I QUYISH`
      : `❌ ${nearStation.label} YOPIQ (sovuq < −10°C)`;
  } else if (!inCar) {
    const d = playerAvatar.position.distanceTo(carGroup.position);
    if (d < 6) promptText = 'E — MASHINAGA O‘TIRISH';
  } else {
    promptText = 'E — mashinadan tushish';
  }

  const promptEl = document.getElementById('prompt');
  promptEl.textContent = promptText;
  promptEl.classList.toggle('show', !!promptText);
}

// ---------- CAMERA ----------
let camTarget = new THREE.Vector3();
function updateCamera(dt) {
  const target = inCar ? carGroup.position : playerAvatar.position;
  const offsetBase = inCar ? new THREE.Vector3(0, 6, 12) : new THREE.Vector3(0, 4, 8);

  // Rotate offset with car direction when in car
  let offset = offsetBase.clone();
  if (inCar) {
    offset.applyQuaternion(carGroup.quaternion);
    offset.x *= 0.85;
  }

  const desired = target.clone().add(offset);

  // smooth follow
  camera.position.lerp(desired, Math.min(1, dt * 4));
  camTarget.lerp(target, Math.min(1, dt * 6));
  camera.lookAt(camTarget.x, camTarget.y + 1.5, camTarget.z);
}

// ---------- LIGHTING / DAY-NIGHT ----------
function updateLighting() {
  const h = gameDate.getHours() + gameDate.getMinutes() / 60;

  // Day intensity 6..18
  let daylight = 1;
  if (h < 5 || h > 20) daylight = 0.05;
  else if (h < 7) daylight = (h - 5) / 2;
  else if (h > 18) daylight = (20 - h) / 2;

  sun.intensity = daylight * 1.4 + 0.05;
  ambient.intensity = 0.25 + daylight * 0.5;
  moon.intensity = (1 - daylight) * 0.35;

  // Sky color
  const dayColor = new THREE.Color(0x8ecae6);
  const nightColor = new THREE.Color(0x0a0e1a);
  const winterDay = new THREE.Color(0xbcd4e6);

  const baseDay = winter ? winterDay : dayColor;
  scene.background.lerpColors(nightColor, baseDay, daylight);
  scene.fog.color.copy(scene.background);

  // street lamp glow at night
  // (PointLights stay on)
}

// ---------- HUD ----------
function updateHUD() {
  const hud = document.getElementById('hud');
  const h = gameDate.getHours().toString().padStart(2, '0');
  const m = gameDate.getMinutes().toString().padStart(2, '0');
  const d = gameDate.getDate();
  const mo = gameDate.getMonth() + 1;

  const tempStr = gameTemp >= 0 ? `+${gameTemp.toFixed(1)}°C` : `${gameTemp.toFixed(1)}°C`;
  const fuelColor = vehicle.fuel < 20 ? '#ff5252' : vehicle.fuel < 50 ? '#ffb74d' : '#4caf50';

  hud.innerHTML = `
    <div class="row"><span>Sana:</span><b>${d}.${mo} ${h}:${m}</b></div>
    <div class="row"><span>Harorat:</span><b>${tempStr}</b></div>
    <div class="row"><span>Mavsum:</span><b>${winter ? '❄️ Qish' : '☀️ Issiq'}</b></div>
    <div class="row"><span>Pul:</span><b>$${money.toLocaleString()}</b></div>
    <div class="row"><span>Mashina:</span><b style="font-size:11px">${vehicle.def?.name || '—'}</b></div>
    <div class="row"><span>Yoqilg‘i:</span><b style="color:${fuelColor}">${vehicle.fuel.toFixed(0)}%</b></div>
    <div class="row"><span>Tezlik:</span><b>${Math.round(vehicle.speed)} km/h</b></div>
    <div class="row"><span>Holat:</span><b>${inCar ? '🚗 Mashinada' : '🚶 Piyoda'}</b></div>
  `;
}

// ---------- TOAST ----------
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- SALON UI ----------
function openSalonUI(salon) {
  const ui = document.getElementById('salonUI');
  const list = VEHICLES.filter(v => v.salon === salon.type);

  let html = `<h2>${salon.name}</h2>`;
  html += `<div class="money">💵 Hisobingiz: $${money.toLocaleString()}</div>`;

  for (const v of list) {
    const priceTag = v.price === 0
      ? '<span class="price">BEPUL</span>'
      : v.price > 0
        ? `<span class="price ${v.fuel === 'petrol' ? 'expensive' : ''}">$${v.price.toLocaleString()}</span>`
        : `<span class="price">${v.price.toLocaleString()}</span>`;
    const fuelIcon = v.fuel === 'petrol' ? '⛽ Benzin'
                   : v.fuel === 'methane' ? '💚 Metan'
                   : v.fuel === 'electric' ? '⚡ Elektr'
                   : '🔋 Gibrid';
    html += `
      <div class="car-item" data-id="${v.id}">
        <div>
          <div class="name">${v.name}</div>
          <span class="tag">${fuelIcon} · ${v.max} km/h · acc ${v.acc}</span>
        </div>
        ${priceTag}
      </div>
    `;
  }
  html += `<button class="close" id="closeSalon">Yopish (Esc)</button>`;

  ui.innerHTML = html;
  ui.classList.add('show');

  ui.querySelectorAll('.car-item').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.id;
      const v = VEHICLES.find(x => x.id === id);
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
  if (money < v.price) {
    toast('💸 Pul yetarli emas!');
    return;
  }
  money -= v.price;
  buildCar(v);
  toast(`✅ ${v.name} sotib olindi!`);
}

// ---------- REFUEL ----------
function tryRefuel(station) {
  if (!station.open) {
    toast(`❌ ${station.label} yopiq (sovuq < −10°C)`);
    return;
  }

  // Check compatibility
  const ft = vehicle.fuelType;
  let ok = false;
  if (station.type === 'petrol' && (ft === 'petrol')) ok = true;
  if (station.type === 'methane' && (ft === 'methane')) ok = true;
  if (station.type === 'electric' && (ft === 'electric' || ft === 'hybrid')) ok = true;

  if (!ok) {
    toast(`❌ Bu mashina ${station.label} qabul qilmaydi`);
    return;
  }

  if (vehicle.fuel >= 100) {
    toast('⛽ Bak allaqachon to‘la');
    return;
  }

  // Cost
  const pricePerUnit = station.type === 'petrol' ? 1.2
                     : station.type === 'methane' ? 0.5
                     : 0.8;
  const needed = 100 - vehicle.fuel;
  const cost = Math.ceil(needed * pricePerUnit);

  if (money < cost) {
    toast(`💸 Pul yetarli emas (kerak $${cost})`);
    return;
  }

  money -= cost;
  vehicle.fuel = 100;
  toast(`✅ To‘ldirildi! −$${cost}`);
}

// ---------- START ----------
init();
