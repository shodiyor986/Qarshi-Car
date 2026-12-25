// ============================================================
// Qarshi shahri 3D quruvchisi (Three.js)
// 1 birlik = 1 metr, rasmga mos 2600 x 3400 m
// Mavjud modellar (GLB) shu faylga berilishi mumkin:
//   opts.houseGLB  — uy modeli (ixtiyoriy)
//   opts.treeGLB   — daraxt modeli (ixtiyoriy)
// ============================================================

import * as THREE from 'three';
import {
  MAP, CITY_POLYGON, GREEN_ZONES, STREETS, POIS, SPAWN, VIEW
} from './qarshi_map_config.js';

// ------------------------------------------------------------
// Geometriya yordamchilari
// ------------------------------------------------------------
export function pointInPolygon(x, z, poly = CITY_POLYGON) {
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

export function distToPolygonEdge(x, z, poly = CITY_POLYGON) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    const r = distToSegment(x, z, ax, az, bx, bz);
    if (r.d < best) best = r.d;
  }
  return best;
}

export function insideWithMargin(x, z, margin = 0) {
  return pointInPolygon(x, z) && distToPolygonEdge(x, z) >= margin;
}

function inGreen(x, z) {
  for (const g of GREEN_ZONES) if (pointInPolygon(x, z, g)) return true;
  return false;
}

// Chiziqni poligon ichida qoladigan qismlarga kesish
function clipPolyline(points, margin = 0, step = 8) {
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

// Deterministik tasodifiy son (bir xil ko'rinish har safar)
function rand01(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ------------------------------------------------------------
// Lenta (yo'l) quruvchi
// ------------------------------------------------------------
class RibbonAccumulator {
  constructor() {
    this.positions = [];
    this.uvs = [];
    this.indices = [];
    this.count = 0;
  }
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
    return mesh;
  }
}

// Buzuq (dashed) chiziqlar
function addDashes(acc, points, width, dash, gap, y) {
  let dist = 0, active = false, cur = [];
  for (let i = 0; i < points.length; i++) {
    if (i > 0) dist += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    const want = (dist % (dash + gap)) < dash;
    if (want) {
      if (!active) { active = true; cur = [points[Math.max(0, i - 1)], points[i]]; }
      else cur.push(points[i]);
    } else if (active) {
      active = false;
      if (cur.length >= 2) acc.add(cur, width, y);
      cur = [];
    }
  }
  if (active && cur.length >= 2) acc.add(cur, width, y);
}

// ------------------------------------------------------------
// Fazoviy xesh (uy va yo'l nuqtalarini tez tekshirish)
// ------------------------------------------------------------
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

// ------------------------------------------------------------
// Tom geometriyasi (ikki qiyalikli)
// ------------------------------------------------------------
function makeGableRoofGeometry(w, d, h) {
  const hw = w / 2, hd = d / 2;
  const v = [
    -hw, 0, -hd,  hw, 0, -hd,  hw, 0, hd,  -hw, 0, hd,
    -hw, h, 0,    hw, h, 0
  ];
  const idx = [
    3, 2, 5, 3, 5, 4,  // janubiy qiyalik
    1, 0, 4, 1, 4, 5,  // shimoliy qiyalik
    0, 3, 4,           // g'arbiy uchburchak
    2, 1, 5            // sharqiy uchburchak
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ------------------------------------------------------------
// GLB shablonini InstancedMesh ga aylantirish (model o'zgarmaydi)
// ------------------------------------------------------------
function buildInstancesFromTemplate(template, matrices, parent, opts = {}) {
  const root = template.clone(true);
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  let box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const footprint = Math.max(size.x, size.z) || 1;
  let s = (opts.footprint || 12) / footprint;
  if (opts.maxHeight && size.y * s > opts.maxHeight) s = opts.maxHeight / size.y;
  root.scale.setScalar(s);
  root.updateMatrixWorld(true);

  box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const offset = new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z);

  const entries = [];
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      const m = new THREE.Matrix4().multiplyMatrices(offset, obj.matrixWorld);
      const geo = obj.geometry.clone();
      geo.applyMatrix4(m);
      entries.push({ geo, mat: obj.material });
    }
  });

  for (const e of entries) {
    const inst = new THREE.InstancedMesh(e.geo, e.mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) inst.setMatrixAt(i, matrices[i]);
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    inst.castShadow = opts.castShadow !== false;
    inst.receiveShadow = true;
    parent.add(inst);
  }
}

// ------------------------------------------------------------
// Uylarni joylashtirish
// ------------------------------------------------------------
function generateHouses(roadRuns, roadIndex) {
  const placed = new SpatialHash(20);
  const houses = [];

  const tryPlace = (x, z, rot) => {
    if (!insideWithMargin(x, z, 10)) return;
    if (inGreen(x, z)) return;

    for (const poi of POIS) {
      if (Math.hypot(x - poi.x, z - poi.z) < poi.radius + 8) return;
    }

    const nearRoad = roadIndex.query(x, z, 22);
    for (const p of nearRoad) {
      if (Math.hypot(x - p.x, z - p.z) < p.w / 2 + 7) return;
    }

    const nearHouses = placed.query(x, z, 16);
    for (const h of nearHouses) {
      if (Math.hypot(x - h.x, z - h.z) < 13.5) return;
    }

    const h = { x, z, rot, w: 12, d: 10 };
    houses.push(h);
    placed.add(x, z, h);
  };

  // 1) Ko'chalar bo'ylab (ikki tomonda), har 20 m
  for (const run of roadRuns) {
    const off = run.width / 2 + 10; // yo'l yarmi + 3 piyoda + 2 bo'sh + 5 uy yarmi
    let acc = 0;
    for (let i = 0; i < run.points.length - 1; i++) {
      const [ax, az] = run.points[i], [bx, bz] = run.points[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 1e-3) continue;
      const tx = (bx - ax) / segLen, tz = (bz - az) / segLen;
      const nx = -tz, nz = tx;
      let d = (20 - (acc % 20)) % 20;
      while (d < segLen) {
        const t = d / segLen;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        for (const side of [1, -1]) {
          const hx = x + nx * side * off;
          const hz = z + nz * side * off;
          const rot = Math.atan2(-nx * side, -nz * side);
          tryPlace(hx, hz, rot);
        }
        d += 20 + rand01(acc + d) * 3;
      }
      acc += segLen;
    }
  }

  // 2) Kvartal ichlari (to'rtburchak to'r)
  const vxs = STREETS.vertical.map(s => s.x).sort((a, b) => a - b);
  const hzs = STREETS.horizontal.map(s => s.z).sort((a, b) => a - b);
  const inset = 34, step = 30;
  for (let i = 0; i < vxs.length - 1; i++) {
    for (let j = 0; j < hzs.length - 1; j++) {
      const x0 = vxs[i], x1 = vxs[i + 1];
      const z0 = hzs[j], z1 = hzs[j + 1];
      if (x1 - x0 < 100 || z1 - z0 < 100) continue;
      if (!insideWithMargin((x0 + x1) / 2, (z0 + z1) / 2, 25)) continue;
      for (let x = x0 + inset; x <= x1 - inset; x += step) {
        for (let z = z0 + inset; z <= z1 - inset; z += step) {
          const r = rand01(x * 0.13 + z * 0.07);
          const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2][Math.floor(r * 4) % 4];
          tryPlace(x, z, rot);
        }
      }
    }
  }

  return houses;
}

// ------------------------------------------------------------
// Uy mesh'lari (GLB yoki oddiy geometriya)
// ------------------------------------------------------------
function addHouseMeshes(parent, houses, opts) {
  const matrices = [];
  const dummy = new THREE.Object3D();
  const wallColors = [], roofColors = [];
  const wallPal = MAP.houseWallColors || [0xf2e8d5, 0xe9dcc6, 0xdccdb4, 0xf7f2e8, 0xe4d6bf, 0xefe2cc];
  const roofPal = MAP.houseRoofColors || [0x8c3b2e, 0x9e4b3a, 0x6f4a2c, 0x5b5b5b, 0x3f6f8f, 0x7c3f33];

  for (let i = 0; i < houses.length; i++) {
    const h = houses[i];
    const r1 = rand01(i * 3.1 + 1.7);
    const r2 = rand01(i * 5.3 + 2.9);
    const r3 = rand01(i * 7.7 + 4.1);
    const r4 = rand01(i * 11.3 + 6.3);
    const r5 = rand01(i * 13.7 + 8.9);

    const sx = 0.88 + r1 * 0.24;
    const sy = r2 < 0.18 ? 1.75 : 1.0;
    dummy.position.set(h.x, 0, h.z);
    dummy.rotation.set(0, h.rot + (r3 - 0.5) * 0.08, 0);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());

    h.w = 12 * sx;
    h.d = 10 * sx;
    h.height = 3.4 * sy + 2.4 * sy;

    wallColors.push(new THREE.Color(wallPal[Math.floor(r4 * wallPal.length) % wallPal.length]));
    roofColors.push(new THREE.Color(roofPal[Math.floor(r5 * roofPal.length) % roofPal.length]));
  }

  if (opts.houseGLB) {
    buildInstancesFromTemplate(opts.houseGLB, matrices, parent, {
      footprint: 12,
      maxHeight: 12,
      castShadow: true
    });
    return;
  }

  const wallGeo = new THREE.BoxGeometry(12, 3.4, 10);
  wallGeo.translate(0, 1.7, 0);
  const roofGeo = makeGableRoofGeometry(12.8, 10.8, 2.4);
  roofGeo.translate(0, 3.4, 0);

  const wallMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });

  const wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, matrices.length);
  const roofMesh = new THREE.InstancedMesh(roofGeo, roofMat, matrices.length);

  for (let i = 0; i < matrices.length; i++) {
    wallMesh.setMatrixAt(i, matrices[i]);
    roofMesh.setMatrixAt(i, matrices[i]);
    wallMesh.setColorAt(i, wallColors[i]);
    roofMesh.setColorAt(i, roofColors[i]);
  }
  wallMesh.instanceMatrix.needsUpdate = true;
  roofMesh.instanceMatrix.needsUpdate = true;
  if (wallMesh.instanceColor) wallMesh.instanceColor.needsUpdate = true;
  if (roofMesh.instanceColor) roofMesh.instanceColor.needsUpdate = true;

  wallMesh.frustumCulled = false;
  roofMesh.frustumCulled = false;
  wallMesh.castShadow = roofMesh.castShadow = true;
  wallMesh.receiveShadow = roofMesh.receiveShadow = true;

  parent.add(wallMesh, roofMesh);
}

// ------------------------------------------------------------
// Daraxtlar
// ------------------------------------------------------------
function addTrees(parent, opts) {
  const list = [];
  const step = 18;
  for (let zi = 0; zi < GREEN_ZONES.length; zi++) {
    const zone = GREEN_ZONES[zi];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of zone) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    for (let x = minX; x <= maxX; x += step) {
      for (let z = minZ; z <= maxZ; z += step) {
        const r = rand01(x * 0.31 + z * 0.17 + zi * 5.3);
        const r2 = rand01(x * 0.73 + z * 0.29 + zi * 9.1);
        const px = x + (r - 0.5) * 10;
        const pz = z + (r2 - 0.5) * 10;
        if (!pointInPolygon(px, pz, zone)) continue;
        if (!insideWithMargin(px, pz, 6)) continue;
        list.push({ x: px, z: pz, s: 0.75 + rand01(px + pz) * 0.5 });
      }
    }
  }

  const matrices = [];
  const colors = [];
  const dummy = new THREE.Object3D();
  const pal = MAP.treeColors || [0x4c8a3f, 0x5d9a4a, 0x3f7a37, 0x6aa655];

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const r = rand01(i * 17.3 + 3.1);
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, r * Math.PI * 2, 0);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    colors.push(new THREE.Color(pal[Math.floor(r * pal.length) % pal.length]));
  }

  if (opts.treeGLB) {
    buildInstancesFromTemplate(opts.treeGLB, matrices, parent, {
      footprint: 5,
      maxHeight: 9,
      castShadow: true
    });
    return;
  }

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 3.2, 6);
  trunkGeo.translate(0, 1.6, 0);
  const leafGeo = new THREE.SphereGeometry(2.3, 8, 6);
  leafGeo.translate(0, 4.6, 0);

  const trunkMesh = new THREE.InstancedMesh(
    trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2f }), matrices.length
  );
  const leafMesh = new THREE.InstancedMesh(
    leafGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), matrices.length
  );

  for (let i = 0; i < matrices.length; i++) {
    trunkMesh.setMatrixAt(i, matrices[i]);
    leafMesh.setMatrixAt(i, matrices[i]);
    leafMesh.setColorAt(i, colors[i]);
  }
  trunkMesh.instanceMatrix.needsUpdate = true;
  leafMesh.instanceMatrix.needsUpdate = true;
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  trunkMesh.frustumCulled = leafMesh.frustumCulled = false;
  trunkMesh.castShadow = leafMesh.castShadow = true;
  parent.add(trunkMesh, leafMesh);
}

// ------------------------------------------------------------
// Ko'cha chiroqlari
// ------------------------------------------------------------
function addStreetLights(parent, roadRuns) {
  const matrices = [];
  const dummy = new THREE.Object3D();

  for (const run of roadRuns) {
    if (!run.main) continue;
    const off = run.width / 2 + 1.6;
    let acc = 0;
    for (let i = 0; i < run.points.length - 1; i++) {
      const [ax, az] = run.points[i], [bx, bz] = run.points[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 1e-3) continue;
      const tx = (bx - ax) / segLen, tz = (bz - az) / segLen;
      const nx = -tz, nz = tx;
      let d = (45 - (acc % 45)) % 45;
      while (d < segLen) {
        const t = d / segLen;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        for (const side of [1, -1]) {
          const lx = x + nx * side * off;
          const lz = z + nz * side * off;
          if (!insideWithMargin(lx, lz, 2)) continue;
          const rot = Math.atan2(-nx * side, -nz * side);
          dummy.position.set(lx, 0, lz);
          dummy.rotation.set(0, rot, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          matrices.push(dummy.matrix.clone());
        }
        d += 45;
      }
      acc += segLen;
    }
  }

  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6);
  poleGeo.translate(0, 3.75, 0);
  const armGeo = new THREE.BoxGeometry(0.16, 0.16, 2.4);
  armGeo.translate(0, 7.35, 1.2);
  const lampGeo = new THREE.BoxGeometry(0.5, 0.18, 0.7);
  lampGeo.translate(0, 7.2, 2.4);

  const poleMesh = new THREE.InstancedMesh(
    poleGeo, new THREE.MeshLambertMaterial({ color: 0x555a60 }), matrices.length
  );
  const armMesh = new THREE.InstancedMesh(
    armGeo, new THREE.MeshLambertMaterial({ color: 0x555a60 }), matrices.length
  );
  const lampMesh = new THREE.InstancedMesh(
    lampGeo,
    new THREE.MeshLambertMaterial({ color: 0xfff2b0, emissive: 0xffe08a, emissiveIntensity: 0.8 }),
    matrices.length
  );

  for (let i = 0; i < matrices.length; i++) {
    poleMesh.setMatrixAt(i, matrices[i]);
    armMesh.setMatrixAt(i, matrices[i]);
    lampMesh.setMatrixAt(i, matrices[i]);
  }
  poleMesh.instanceMatrix.needsUpdate = true;
  armMesh.instanceMatrix.needsUpdate = true;
  lampMesh.instanceMatrix.needsUpdate = true;
  poleMesh.frustumCulled = armMesh.frustumCulled = lampMesh.frustumCulled = false;
  poleMesh.castShadow = true;
  parent.add(poleMesh, armMesh, lampMesh);
  return matrices.length;
}

// ------------------------------------------------------------
// Svetoforlar
// ------------------------------------------------------------
function addTrafficLights(parent) {
  const positions = [];
  const vMain = -80, hMain = 60;

  for (const s of STREETS.horizontal) {
    const x = vMain, z = s.z;
    if (!insideWithMargin(x, z, 15)) continue;
    const dx = 10 + 2, dz = s.width / 2 + 2;
    for (const [sx, sz] of [[1, 1], [-1, -1]]) {
      const px = x + sx * dx, pz = z + sz * dz;
      if (insideWithMargin(px, pz, 5)) {
        positions.push({ x: px, z: pz, rot: Math.atan2(-sx, -sz) });
      }
    }
  }
  for (const s of STREETS.vertical) {
    if (s.x === vMain) continue;
    const x = s.x, z = hMain;
    if (!insideWithMargin(x, z, 15)) continue;
    const dx = s.width / 2 + 2, dz = 10 + 2;
    for (const [sx, sz] of [[1, 1], [-1, -1]]) {
      const px = x + sx * dx, pz = z + sz * dz;
      if (insideWithMargin(px, pz, 5)) {
        positions.push({ x: px, z: pz, rot: Math.atan2(-sx, -sz) });
      }
    }
  }

  const dummy = new THREE.Object3D();
  const matrices = [];
  for (const p of positions) {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
  }
  if (!matrices.length) return positions;

  const poleGeo = new THREE.CylinderGeometry(0.1, 0.12, 5.5, 6);
  poleGeo.translate(0, 2.75, 0);
  const headGeo = new THREE.BoxGeometry(0.5, 1.3, 0.45);
  headGeo.translate(0, 5.8, 0);

  const poleMesh = new THREE.InstancedMesh(
    poleGeo, new THREE.MeshLambertMaterial({ color: 0x30343a }), matrices.length
  );
  const headMesh = new THREE.InstancedMesh(
    headGeo, new THREE.MeshLambertMaterial({ color: 0x1c1f23 }), matrices.length
  );

  const lightGeos = [
    { geo: new THREE.SphereGeometry(0.15, 8, 6).translate(0, 6.25, 0.24), color: 0xff3b30 },
    { geo: new THREE.SphereGeometry(0.15, 8, 6).translate(0, 5.8, 0.24),  color: 0xffcc00 },
    { geo: new THREE.SphereGeometry(0.15, 8, 6).translate(0, 5.35, 0.24), color: 0x35d94a }
  ];

  for (let i = 0; i < matrices.length; i++) {
    poleMesh.setMatrixAt(i, matrices[i]);
    headMesh.setMatrixAt(i, matrices[i]);
  }
  poleMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  poleMesh.frustumCulled = headMesh.frustumCulled = false;
  parent.add(poleMesh, headMesh);

  for (const lg of lightGeos) {
    const m = new THREE.InstancedMesh(
      lg.geo,
      new THREE.MeshLambertMaterial({ color: lg.color, emissive: lg.color, emissiveIntensity: 0.9 }),
      matrices.length
    );
    for (let i = 0; i < matrices.length; i++) m.setMatrixAt(i, matrices[i]);
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    parent.add(m);
  }

  return positions;
}

// ------------------------------------------------------------
// POI (avtosalon, zapravka va h.k.) maydonlari
// ------------------------------------------------------------
function addPOIs(parent, opts) {
  for (const poi of POIS) {
    // Asfalt maydoncha
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(poi.radius, 32),
      new THREE.MeshLambertMaterial({ color: MAP.padColor })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(poi.x, 0.06, poi.z);
    pad.receiveShadow = true;
    parent.add(pad);

    if (opts.poiBuildings === false) continue;

    if (poi.type === 'showroom') {
      const main = new THREE.Mesh(
        new THREE.BoxGeometry(36, 8, 22),
        new THREE.MeshLambertMaterial({ color: 0xf4f4f4 })
      );
      main.position.set(poi.x, 4, poi.z);
      main.castShadow = true;
      parent.add(main);

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(30, 5.5, 0.8),
        new THREE.MeshLambertMaterial({ color: 0x2b6ea8, emissive: 0x0a1a2a })
      );
      glass.position.set(poi.x, 4.2, poi.z + 11.4);
      parent.add(glass);

      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(38, 0.7, 24),
        new THREE.MeshLambertMaterial({ color: 0x2b6ea8 })
      );
      roof.position.set(poi.x, 8.4, poi.z);
      parent.add(roof);
    }

    if (poi.type === 'gas') {
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(16, 0.6, 10),
        new THREE.MeshLambertMaterial({ color: 0xf0f0f0 })
      );
      canopy.position.set(poi.x, 5.2, poi.z);
      canopy.castShadow = true;
      parent.add(canopy);

      for (const [ox, oz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 5, 0.35),
          new THREE.MeshLambertMaterial({ color: 0xd8d8d8 })
        );
        pillar.position.set(poi.x + ox, 2.5, poi.z + oz);
        parent.add(pillar);
      }

      const kiosk = new THREE.Mesh(
        new THREE.BoxGeometry(5, 3, 4),
        new THREE.MeshLambertMaterial({ color: 0xe8e2d0 })
      );
      kiosk.position.set(poi.x - 9, 1.5, poi.z - 6);
      kiosk.castShadow = true;
      parent.add(kiosk);

      for (const [ox, oz] of [[-3, 1], [3, 1]]) {
        const pump = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 1.7, 0.7),
          new THREE.MeshLambertMaterial({ color: 0xcf3f2e })
        );
        pump.position.set(poi.x + ox, 0.85, poi.z + oz);
        parent.add(pump);
      }
    }

    if (poi.type === 'taxi' || poi.type === 'delivery') {
      const booth = new THREE.Mesh(
        new THREE.BoxGeometry(4, 2.6, 3),
        new THREE.MeshLambertMaterial({ color: 0xe6dfc9 })
      );
      booth.position.set(poi.x, 1.3, poi.z);
      booth.castShadow = true;
      parent.add(booth);
    }
  }
}

// ============================================================
// ASOSIY FUNKSIYA
// ============================================================
export function buildQarshiCity(scene, opts = {}) {
  const group = new THREE.Group();
  group.name = 'QarshiCity';
  scene.add(group);

  // ---------- 1. Tashqi ko'k fon ----------
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(20000, 20000),
    new THREE.MeshLambertMaterial({ color: MAP.outerColor })
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.25;
  group.add(outer);

  // ---------- 2. Shahar yuzasi ----------
  const shape = new THREE.Shape();
  CITY_POLYGON.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z);
  });
  shape.closePath();

  const cityGeo = new THREE.ShapeGeometry(shape);
  cityGeo.rotateX(-Math.PI / 2);
  const cityMesh = new THREE.Mesh(
    cityGeo,
    new THREE.MeshLambertMaterial({ color: MAP.cityColor })
  );
  cityMesh.receiveShadow = true;
  group.add(cityMesh);

  // ---------- 3. Yashil zonalar ----------
  for (const zone of GREEN_ZONES) {
    const gs = new THREE.Shape();
    zone.forEach(([x, z], i) => {
      if (i === 0) gs.moveTo(x, -z); else gs.lineTo(x, -z);
    });
    gs.closePath();
    const gGeo = new THREE.ShapeGeometry(gs);
    gGeo.rotateX(-Math.PI / 2);
    const gMesh = new THREE.Mesh(
      gGeo,
      new THREE.MeshLambertMaterial({ color: MAP.greenColor })
    );
    gMesh.position.y = 0.03;
    gMesh.receiveShadow = true;
    group.add(gMesh);
  }

  // ---------- 4. Yo'llar ----------
  const roadRuns = [];
  for (const s of STREETS.vertical) {
    const poly = [[s.x, -MAP.halfD - 100], [s.x, MAP.halfD + 100]];
    const runs = clipPolyline(poly, 0, s.main ? 5 : 10);
    for (const r of runs) roadRuns.push({ points: r, width: s.width, main: !!s.main, axis: 'v' });
  }
  for (const s of STREETS.horizontal) {
    const poly = [[-MAP.halfW - 100, s.z], [MAP.halfW + 100, s.z]];
    const runs = clipPolyline(poly, 0, s.main ? 5 : 10);
    for (const r of runs) roadRuns.push({ points: r, width: s.width, main: !!s.main, axis: 'h' });
  }

  const sidewalkAcc = new RibbonAccumulator();
  const roadAcc = new RibbonAccumulator();
  const mainRoadAcc = new RibbonAccumulator();
  const markAcc = new RibbonAccumulator();

  for (const run of roadRuns) {
    sidewalkAcc.add(run.points, run.width + 6, 0.02);
    (run.main ? mainRoadAcc : roadAcc).add(run.points, run.width, 0.05);
    if (run.main) addDashes(markAcc, run.points, 0.35, 4, 6, 0.08);
  }

  group.add(sidewalkAcc.toMesh(new THREE.MeshLambertMaterial({ color: MAP.sidewalkColor })));
  group.add(roadAcc.toMesh(new THREE.MeshLambertMaterial({ color: MAP.roadColor })));
  group.add(mainRoadAcc.toMesh(new THREE.MeshLambertMaterial({ color: MAP.mainRoadColor })));
  group.add(markAcc.toMesh(new THREE.MeshBasicMaterial({ color: MAP.markingColor })));

  // ---------- 5. Shahar chegarasi chizig'i ----------
  const linePts = CITY_POLYGON.map(([x, z]) => new THREE.Vector3(x, 0.15, z));
  const outline = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({ color: 0xffffff })
  );
  group.add(outline);

  // ---------- 6. Uylar ----------
  const roadIndex = new SpatialHash(20);
  for (const run of roadRuns) {
    for (const [x, z] of run.points) roadIndex.add(x, z, { x, z, w: run.width });
  }
  const houses = generateHouses(roadRuns, roadIndex);
  addHouseMeshes(group, houses, opts);

  // ---------- 7. Daraxtlar ----------
  addTrees(group, opts);

  // ---------- 8. Chiroqlar va svetoforlar ----------
  const lightCount = addStreetLights(group, roadRuns);
  const trafficLights = addTrafficLights(group);

  // ---------- 9. POI maydonlari ----------
  addPOIs(group, opts);

  console.log(
    `[Qarshi] Shahar qurildi: ${houses.length} uy, ${roadRuns.length} yo'l bo'lagi, ` +
    `${lightCount} chiroq, ${trafficLights.length} svetofor. O'lcham: ${MAP.width} x ${MAP.depth} m`
  );

  // ---------- API ----------
  const houseHash = new SpatialHash(20);
  for (const h of houses) houseHash.add(h.x, h.z, h);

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

  const api = {
    group,
    houses,
    roadRuns,
    trafficLights,
    pois: POIS,
    spawn: SPAWN,
    view: VIEW,

    isInsideCity: (x, z) => pointInPolygon(x, z),
    insideWithMargin,

    // O'yinchi/mashinani shahar ichida ushlab turish
    clampToCity(pos, margin = 6) {
      if (insideWithMargin(pos.x, pos.z, margin)) return false;
      const b = closestBoundary(pos.x, pos.z);
      let nx = b.nx, nz = b.nz;
      if (!pointInPolygon(b.x + nx * 2, b.z + nz * 2)) { nx = -nx; nz = -nz; }
      pos.x = b.x + nx * margin;
      pos.z = b.z + nz * margin;
      return true;
    },

    getPOI(id) { return POIS.find(p => p.id === id) || null; },

    // Tasodifiy yo'l nuqtasi (NPC mashinalari uchun)
    getRandomRoadPoint(rng = Math.random) {
      const run = roadRuns[Math.floor(rng() * roadRuns.length)];
      if (!run) return null;
      const i = Math.floor(rng() * (run.points.length - 1));
      const [ax, az] = run.points[i], [bx, bz] = run.points[i + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      return {
        x: ax, z: az,
        dirX: (bx - ax) / len, dirZ: (bz - az) / len,
        width: run.width
      };
    },

    // Yaqin atrofdagi uylar (kolliziya uchun)
    getHousesNear(x, z, r = 60) { return houseHash.query(x, z, r); },

    // ---------- Minimap (rasmdagi kabi o'lcham yozuvlari bilan) ----------
    createMinimap(canvas) {
      const scale = 0.1; // 1 px = 10 m
      const w = Math.round(MAP.width * scale);
      const h = Math.round(MAP.depth * scale);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      const base = document.createElement('canvas');
      base.width = w; base.height = h;
      const b = base.getContext('2d');

      const px = (x) => (x + MAP.halfW) * scale;
      const pz = (z) => (z + MAP.halfD) * scale;

      b.fillStyle = '#0f9fe0';
      b.fillRect(0, 0, w, h);

      // Shahar shakli
      b.beginPath();
      CITY_POLYGON.forEach(([x, z], i) => {
        const X = px(x), Z = pz(z);
        if (i) b.lineTo(X, Z); else b.moveTo(X, Z);
      });
      b.closePath();
      b.fillStyle = '#f2ead8';
      b.fill();
      b.strokeStyle = '#ffffff';
      b.lineWidth = 2;
      b.stroke();

      // Yashil zonalar
      for (const zone of GREEN_ZONES) {
        b.beginPath();
        zone.forEach(([x, z], i) => {
          const X = px(x), Z = pz(z);
          if (i) b.lineTo(X, Z); else b.moveTo(X, Z);
        });
        b.closePath();
        b.fillStyle = '#d7f0cf';
        b.fill();
      }

      // Yo'llar
      b.lineCap = 'round';
      b.strokeStyle = '#9a9a9f';
      b.lineWidth = 1.2;
      for (const run of roadRuns) {
        if (run.main) continue;
        b.beginPath();
        run.points.forEach(([x, z], i) => {
          const X = px(x), Z = pz(z);
          if (i) b.lineTo(X, Z); else b.moveTo(X, Z);
        });
        b.stroke();
      }
      b.strokeStyle = '#6b6b72';
      b.lineWidth = 2.4;
      for (const run of roadRuns) {
        if (!run.main) continue;
        b.beginPath();
        run.points.forEach(([x, z], i) => {
          const X = px(x), Z = pz(z);
          if (i) b.lineTo(X, Z); else b.moveTo(X, Z);
        });
        b.stroke();
      }

      // O'lcham yozuvlari (rasmdagidek)
      b.fillStyle = '#111';
      b.font = 'bold 13px sans-serif';
      b.textAlign = 'center';
      b.fillText('2.60 km', w / 2, h - 6);
      b.save();
      b.translate(14, h / 2);
      b.rotate(-Math.PI / 2);
      b.fillText('3.40 km', 0, 0);
      b.restore();

      return {
        draw(x, z, forwardX, forwardZ) {
          ctx.drawImage(base, 0, 0);
          const X = px(x), Z = pz(z);
          const ang = Math.atan2(forwardX, -forwardZ);
          ctx.save();
          ctx.translate(X, Z);
          ctx.rotate(ang);
          ctx.fillStyle = '#e53935';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(5, 6);
          ctx.lineTo(-5, 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      };
    }
  };

  return api;
}
