// 정글 섬 렌더링 — 지형(타입별 색, 로우폴리)·바다·연못·하늘·안개·조명/그림자·나무/바위 인스턴싱.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, WORLD_SIZE, GRID, heightAt, typeAt, caveFactor, mulberry32 } from './island.js';

const FOG_OPEN = { near: 160, far: 700, color: '#d8f0ff' };
const FOG_VALLEY = { near: 18, far: 150, color: '#a9c7a0' };
const FOG_CAVE = { near: 4, far: 55, color: '#191712' };

const SKY_TOP = '#6ec3f5';
const HORIZON = '#d8f0ff';
const SHADOW_HALF = 40;

const TYPE_COLOR = {
  [T.DEEP]: '#1f78b0',
  [T.SHALLOW]: '#e2cf92',
  [T.BEACH]: '#ecdba0',
  [T.FIELD]: '#8cc152',
  [T.FOREST]: '#4f8a3a',
  [T.POND]: '#6d8a55',
};

export function buildWorld(island, renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.Fog(HORIZON, 160, 700);
  const rng = mulberry32((island.seed * 31 + 7) >>> 0);

  scene.add(buildTerrain(island, rng));
  scene.add(buildSea());
  for (const p of [...island.ponds, ...island.pools]) scene.add(buildPond(p));
  const river = buildRiver(island);
  scene.add(river.mesh);
  const falls = island.waterfalls.map((w) => buildWaterfall(island, w));
  for (const fl of falls) scene.add(...fl.meshes);
  for (const m of buildCave(island)) scene.add(m);
  scene.add(buildSky());

  const hemi = new THREE.HemisphereLight('#dff3ff', '#6a8f4a', 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4dd', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -SHADOW_HALF; sc.right = SHADOW_HALF; sc.top = SHADOW_HALF; sc.bottom = -SHADOW_HALF;
  sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  for (const m of buildTrees(island, rng)) scene.add(m);
  const tiles = buildUndergrowth(island, rng);
  for (const t of tiles) scene.add(t.group);
  for (const m of buildRocks(island, rng)) scene.add(m);
  for (const m of buildLogs(island, rng)) scene.add(m);
  for (const m of buildArches(island, rng)) scene.add(m);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const SUN_OFFSET = new THREE.Vector3(60, 100, 40);
  const fogCol = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color();
  let time = 0;
  // focus: 차 위치, cam: 카메라 위치, mood: { valley 0..1, cave 0..1 }
  function update(focus, cam, dt = 0, mood = { valley: 0, cave: 0 }) {
    time += dt;
    sun.target.position.set(focus.x, 0, focus.z);
    sun.position.set(focus.x + SUN_OFFSET.x, SUN_OFFSET.y, focus.z + SUN_OFFSET.z);
    // 분위기: 골짜기는 어둑하고 안개, 동굴은 깜깜
    const v = mood.valley * (1 - mood.cave), c = mood.cave;
    const near = FOG_OPEN.near + (FOG_VALLEY.near - FOG_OPEN.near) * v;
    const far = FOG_OPEN.far + (FOG_VALLEY.far - FOG_OPEN.far) * v;
    scene.fog.near = near + (FOG_CAVE.near - near) * c;
    scene.fog.far = far + (FOG_CAVE.far - far) * c;
    fogCol.copy(cA.set(FOG_OPEN.color)).lerp(cB.set(FOG_VALLEY.color), v).lerp(cB.set(FOG_CAVE.color), c);
    scene.fog.color.copy(fogCol);
    scene.background.copy(fogCol.lerp(cA.set(HORIZON), 1 - Math.max(v, c)));
    hemi.intensity = 1.5 - 0.45 * v - 1.25 * c;
    sun.intensity = 2.4 - 0.9 * v - 2.0 * c;
    // 흐르는 물
    river.map.offset.y -= dt * 0.25;
    for (const fl of falls) { fl.map.offset.y += dt * 1.6; fl.tick(time); }
    // 먼 풀숲 타일은 그리지 않음
    if (cam) for (const t of tiles) t.group.visible = Math.hypot(t.cx - cam.x, t.cz - cam.z) < UNDERGROWTH_DIST;
  }
  update(island.spawn);

  function dispose() {
    scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => m.dispose());
    });
  }
  return { scene, sun, update, dispose, falls };
}

function buildTerrain(island, rng) {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID - 1, GRID - 1);
  geo.rotateX(-Math.PI / 2); // 정점 j*GRID+i → x=-200+2i, z=-200+2j (island 격자와 동일)
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const dirt = new THREE.Color('#9b8a5a');
  const hillGreen = new THREE.Color('#7aa457');
  const rock = new THREE.Color('#857a6a'), gravel = new THREE.Color('#a99a6e'), bed = new THREE.Color('#4f6b5a'), deepJungle = new THREE.Color('#3b6e2e');
  const H = island.heights, vl = island.valley;
  for (let k = 0; k < pos.count; k++) {
    const h = H[k];
    pos.setY(k, h);
    const t = island.types[k];
    const i = k % GRID, j = (k - i) / GRID;
    if (t === T.HILL) c.copy(hillGreen).lerp(dirt, Math.min(1, Math.max(0, (h - 12) / 16)));
    else if (t === T.SHALLOW && h > 0) c.copy(gravel); // 강 여울·가장자리
    else if (t === T.DEEP && h > -1.3) c.copy(bed); // 강바닥
    else if (t === T.FOREST && Math.hypot(pos.getX(k) - vl.x, pos.getZ(k) - vl.z) < vl.r) c.copy(deepJungle);
    else c.set(TYPE_COLOR[t]);
    if (i > 0 && j > 0 && i < GRID - 1 && j < GRID - 1) {
      const g = Math.hypot(H[k + 1] - H[k - 1], H[k + GRID] - H[k - GRID]) / 4;
      if (g > 0.9) c.lerp(rock, Math.min(1, (g - 0.9) / 0.6));
    }
    const v = 0.94 + rng() * 0.1; // 살짝 얼룩덜룩
    colors[k * 3] = c.r * v;
    colors[k * 3 + 1] = c.g * v;
    colors[k * 3 + 2] = c.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  mesh.receiveShadow = true;
  return mesh;
}

function buildSea() {
  const geo = new THREE.PlaneGeometry(2400, 2400);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: '#2a9fd8', transparent: true, opacity: 0.8, roughness: 0.4, metalness: 0.05 });
  const sea = new THREE.Mesh(geo, mat);
  sea.position.y = -0.02;
  sea.receiveShadow = true;
  // 섬 격자 밖 바다 밑바닥(깊은 바다 색 통일)
  const floorGeo = new THREE.PlaneGeometry(2400, 2400);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshBasicMaterial({ color: '#1f78b0' }));
  floor.position.y = -6.5;
  const g = new THREE.Group();
  g.add(sea, floor);
  return g;
}

function buildPond(p) {
  const geo = new THREE.CircleGeometry(p.r * 1.25, 40);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#3fa7c9', transparent: true, opacity: 0.8, roughness: 0.2 }));
  mesh.position.set(p.x, (p.level || 0) + 0.05, p.z);
  mesh.receiveShadow = true;
  return mesh;
}

function buildSky() {
  const geo = new THREE.SphereGeometry(1500, 32, 16);
  const top = new THREE.Color(SKY_TOP), hor = new THREE.Color(HORIZON);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, pos.getY(i) / 1500);
    c.copy(hor).lerp(top, Math.pow(t, 0.6));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

// ---------- 나무 ----------
function palmParts() {
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 6, 7);
  trunk.translate(0, 3, 0);
  const leaves = [];
  for (let i = 0; i < 9; i++) {
    const leaf = leafGeo(3.6, 1.0);
    leaf.rotateX(-0.25 + (i % 2) * 0.2);
    leaf.rotateY((i / 9) * Math.PI * 2 + (i % 3) * 0.2);
    leaf.translate(0, 6, 0);
    leaves.push(leaf);
  }
  const crown = mergeGeometries(leaves);
  leaves.forEach((g) => g.dispose());
  const nut = new THREE.IcosahedronGeometry(0.35, 0);
  nut.translate(0, 5.8, 0);
  return [
    [trunk, '#8a6238'],
    [crown, '#3e9a3a', { leafy: true, double: true }],
    [nut, '#6b4a22'],
  ];
}
function broadParts() {
  const trunk = new THREE.CylinderGeometry(0.28, 0.4, 3.6, 7);
  trunk.translate(0, 1.8, 0);
  const a = new THREE.IcosahedronGeometry(2.4, 0);
  a.translate(0, 4.6, 0);
  const b = new THREE.IcosahedronGeometry(1.7, 0);
  b.translate(1.1, 5.6, 0.4);
  const canopy = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  // 수관에서 늘어진 덩굴
  const vs = [];
  for (const [x, z, len] of [[1.6, 0.6, 3.2], [-1.4, 1.0, 2.4], [0.3, -1.8, 3.6], [-0.8, -1.2, 2.0]]) {
    const v = new THREE.CylinderGeometry(0.04, 0.04, len, 4);
    v.translate(x, 4.2 - len / 2, z);
    vs.push(v);
  }
  const vines = mergeGeometries(vs);
  vs.forEach((g) => g.dispose());
  return [
    [trunk, '#7a5530'],
    [canopy, '#2f7a32', { leafy: true }],
    [vines, '#34501b'],
  ];
}
function bushParts() {
  const g = new THREE.IcosahedronGeometry(1.1, 0);
  g.scale(1, 0.75, 1);
  g.translate(0, 0.7, 0);
  return [[g, '#4d9a3c', { leafy: true }]];
}

function buildTrees(island, rng) {
  const kinds = { palm: palmParts(), broad: broadParts(), bush: bushParts(), giant: giantParts(), banana: bananaParts(), bamboo: bambooParts(), flower: flowerParts() };
  const SCALE = { giant: [0.9, 0.2], bamboo: [0.9, 0.3] };
  const tint = new THREE.Color();
  const out = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [kind, parts] of Object.entries(kinds)) {
    const list = island.trees.filter((t) => t.kind === kind);
    const mats = list.map((t) => {
      const [k0, kr] = SCALE[kind] || [0.85, 0.4];
      const k = k0 + rng() * kr;
      q.setFromAxisAngle(up, rng() * Math.PI * 2);
      p.set(t.x, heightAt(island, t.x, t.z) - 0.1, t.z);
      s.set(k, k * (0.9 + rng() * 0.25), k);
      return m4.compose(p, q, s).clone();
    });
    for (const [geo, color, opts] of parts) {
      const leafy = opts?.leafy;
      const mat = new THREE.MeshStandardMaterial({ color: leafy || opts?.palette ? '#ffffff' : color, flatShading: true, roughness: 0.85, side: opts?.double ? THREE.DoubleSide : THREE.FrontSide });
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      mesh.count = list.length;
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      if (leafy) list.forEach((_, i) => mesh.setColorAt(i, tint.set(color).offsetHSL((rng() - 0.5) * 0.06, (rng() - 0.5) * 0.15, (rng() - 0.5) * 0.12)));
      if (opts?.palette) list.forEach((_, i) => mesh.setColorAt(i, tint.set(opts.palette[Math.floor(rng() * opts.palette.length)]).offsetHSL(0, 0, (rng() - 0.5) * 0.08)));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
  }
  return out;
}


// 휘어 늘어지는 잎(폭 w, 길이 len): 끝으로 갈수록 좁아지고 아래로 처짐. 원점=잎자루, +z 방향으로 뻗음.
function leafGeo(len, w, ws = 2, ls = 7) {
  const g = new THREE.PlaneGeometry(w, len, ws, ls);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + len / 2, t = y / len;
    const wf = Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95));
    p.setXYZ(i, p.getX(i) * wf, len * (0.28 * t - 0.5 * t * t), y);
  }
  g.computeVertexNormals();
  return g;
}

// 숲 바닥 고사리·큰 잎·꽃, 들판 풀포기·꽃, 물가 갈대. 모두 통과 가능(충돌 없음), 그림자 안 드리움.
// 60m 타일로 나눠 멀리 있는 타일은 그리지 않음(update). 숨은 골짜기는 훨씬 빽빽.
const TILE = 60;
const UNDERGROWTH_DIST = 170;
function buildUndergrowth(island, rng) {
  const CELL = WORLD_SIZE / (GRID - 1), HALF = WORLD_SIZE / 2;
  const FLOWERS = ['#e8323c', '#ff8a1f', '#f06bb0', '#ffd23a', '#b04ad8'].map((c) => new THREE.Color(c));
  const tiles = new Map();
  const tileOf = (x, z) => {
    const ti = Math.floor((x + HALF) / TILE), tj = Math.floor((z + HALF) / TILE), key = ti * 100 + tj;
    if (!tiles.has(key)) tiles.set(key, { cx: -HALF + (ti + 0.5) * TILE, cz: -HALF + (tj + 0.5) * TILE, fern: [], big: [], grass: [], reed: [], flower: [], flowerC: [] });
    return tiles.get(key);
  };
  const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const mtx = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz));
  const sp = island.spawn, vl = island.valley;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = i * CELL - HALF + (rng() - 0.5) * CELL, z = j * CELL - HALF + (rng() - 0.5) * CELL;
      if (Math.hypot(x - sp.x, z - sp.z) < 9 || caveFactor(island, x, z) > 0) continue;
      const t = typeAt(island, x, z);
      if (t === T.DEEP) continue;
      const h = heightAt(island, x, z);
      const T0 = tileOf(x, z);
      const deep = Math.hypot(x - vl.x, z - vl.z) < vl.r; // 숨은 골짜기
      if (t === T.FOREST) {
        if (rng() < (deep ? 0.95 : 0.55)) {
          const k = (deep ? 0.45 : 0.35) + rng() * 0.35, r0 = rng() * 6.28;
          for (let n = 0; n < 6; n++) T0.fern.push(mtx(x, h, z, -0.35 + rng() * 0.3, r0 + n * 1.05, 0, k, k, k));
        }
        if (rng() < (deep ? 0.4 : 0.18)) {
          const r0 = rng() * 6.28, bx = x + (rng() - 0.5), bz = z + (rng() - 0.5), kk = deep ? 1.4 : 1;
          for (let n = 0; n < 5; n++) T0.big.push(mtx(bx, h + 0.25 + rng() * 0.5, bz, -1.0 - rng() * 0.5, r0 + n * 1.25, 0, (0.9 + rng() * 0.6) * kk, (0.9 + rng() * 0.6) * kk, kk));
        }
        if (rng() < (deep ? 0.14 : 0.08)) { T0.flower.push(mtx(x + 0.4, h + 0.35, z, 0, 0, 0, 1, 1, 1)); T0.flowerC.push(FLOWERS[(rng() * 5) | 0]); }
      } else if (t === T.FIELD || t === T.HILL) {
        if (rng() < (t === T.FIELD ? 0.35 : 0.2)) {
          const r0 = rng() * 6.28, k = 0.5 + rng() * 0.5;
          for (let n = 0; n < 5; n++) T0.grass.push(mtx(x, h, z, (rng() - 0.5) * 0.5, r0 + n * 1.25, (rng() - 0.5) * 0.5, k, k * (0.8 + rng() * 0.6), k));
        }
        if (rng() < 0.05) { T0.flower.push(mtx(x, h + 0.25, z, 0, 0, 0, 0.8, 0.8, 0.8)); T0.flowerC.push(FLOWERS[(rng() * 5) | 0]); }
      }
      // 물가(바다·강·연못 가장자리 육지) 갈대
      if ((t === T.BEACH || t === T.FIELD || t === T.FOREST) && nearWater(island, x, z) && rng() < 0.6) {
        for (let n = 0; n < 4; n++) T0.reed.push(mtx(x + (rng() - 0.5) * 1.5, h, z + (rng() - 0.5) * 1.5, (rng() - 0.5) * 0.3, rng() * 6.28, (rng() - 0.5) * 0.3, 1, 0.7 + rng() * 0.9, 1));
      }
    }
  }
  const kinds = {
    fern: [leafGeo(2.6, 0.8, 2, 4), new THREE.MeshStandardMaterial({ color: '#5d9c2f', roughness: 0.75, side: THREE.DoubleSide })],
    big: [new THREE.CircleGeometry(0.7, 9, 0.3, 5.7), new THREE.MeshStandardMaterial({ color: '#24601c', roughness: 0.45, side: THREE.DoubleSide })],
    grass: [leafGeo(0.9, 0.16, 1, 2), new THREE.MeshStandardMaterial({ color: '#7fb33a', roughness: 0.8, side: THREE.DoubleSide })],
    reed: [new THREE.CylinderGeometry(0.022, 0.045, 1.6, 4).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: '#7f8c3a', roughness: 0.8 })],
    flower: [new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })],
  };
  const out = [];
  for (const tile of tiles.values()) {
    const group = new THREE.Group();
    for (const [k, [geo, mat]] of Object.entries(kinds)) {
      const list = tile[k];
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => im.setMatrixAt(i, mm));
      if (k === 'flower') tile.flowerC.forEach((c, i) => im.setColorAt(i, c));
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }
    if (group.children.length) out.push({ group, cx: tile.cx, cz: tile.cz });
  }
  return out;
}

function nearWater(island, x, z) {
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
    const t = typeAt(island, x + dx, z + dz);
    if (t === T.SHALLOW || t === T.POND || t === T.DEEP) return true;
  }
  return false;
}

// ---------- 개정 2: 새 나무·바위·통나무·아치 ----------
function giantParts() {
  const trunk = new THREE.CylinderGeometry(0.8, 1.05, 10, 8);
  trunk.translate(0, 5, 0);
  // 판뿌리(얇은 날개 4장)
  const fins = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.BoxGeometry(0.22, 2.4, 1.3);
    f.translate(0, 1.2, 1.3);
    f.rotateY((i / 4) * Math.PI * 2 + 0.4);
    fins.push(f);
  }
  const base = mergeGeometries([trunk, ...fins]);
  trunk.dispose(); fins.forEach((g) => g.dispose());
  const blobs = [[0, 11.5, 0, 4.6], [3, 12.5, 1, 3.4], [-2.6, 12.2, -1.6, 3.6], [0.6, 14, -0.8, 3]].map(([x, y, z, r]) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1, 0.7, 1);
    g.translate(x, y, z);
    return g;
  });
  const canopy = mergeGeometries(blobs);
  blobs.forEach((g) => g.dispose());
  const vs = [];
  for (const [x, z, len] of [[3.4, 1, 6], [-3, 1.6, 5], [0.6, -3.4, 7], [-1.6, -2.4, 4], [2.2, -2, 5.5]]) {
    const v = new THREE.CylinderGeometry(0.05, 0.05, len, 4);
    v.translate(x, 9.5 - len / 2, z);
    vs.push(v);
  }
  const vines = mergeGeometries(vs);
  vs.forEach((g) => g.dispose());
  return [
    [base, '#6e5a40'],
    [canopy, '#2a6b2c', { leafy: true }],
    [vines, '#34501b'],
  ];
}
function bananaParts() {
  const trunk = new THREE.CylinderGeometry(0.17, 0.24, 2.6, 6);
  trunk.translate(0, 1.3, 0);
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const leaf = leafGeo(2.6, 0.95, 2, 5);
    leaf.rotateX(-0.5 + (i % 2) * 0.25);
    leaf.rotateY((i / 7) * Math.PI * 2);
    leaf.translate(0, 2.6, 0);
    leaves.push(leaf);
  }
  const crown = mergeGeometries(leaves);
  leaves.forEach((g) => g.dispose());
  const bunch = new THREE.DodecahedronGeometry(0.28, 0);
  bunch.scale(0.8, 1.3, 0.8);
  bunch.translate(0.25, 2.1, 0.1);
  return [
    [trunk, '#7d8a3c'],
    [crown, '#7cc242', { leafy: true, double: true }],
    [bunch, '#d8c43a'],
  ];
}
function bambooParts() {
  const stalks = [], tufts = [];
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4, r = 0.2 + (i % 3) * 0.22, h = 6 + (i % 4) * 0.9;
    const s = new THREE.CylinderGeometry(0.08, 0.11, h, 5);
    s.translate(0, h / 2, 0);
    s.rotateZ(0.06 * Math.cos(a));
    s.rotateX(0.06 * Math.sin(a));
    s.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    stalks.push(s);
    for (let k = 0; k < 3; k++) {
      const t = leafGeo(1.3, 0.22, 1, 2);
      t.rotateX(-0.2);
      t.rotateY(a + k * 2.1);
      t.translate(Math.cos(a) * r, h - 0.4 - k * 1.1, Math.sin(a) * r);
      tufts.push(t);
    }
  }
  const S = mergeGeometries(stalks), L = mergeGeometries(tufts);
  stalks.forEach((g) => g.dispose()); tufts.forEach((g) => g.dispose());
  return [
    [S, '#9bbb4a'],
    [L, '#6aa83a', { leafy: true, double: true }],
  ];
}
function flowerParts() {
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2.8, 6);
  trunk.translate(0, 1.4, 0);
  const a = new THREE.IcosahedronGeometry(1.9, 0);
  a.scale(1, 0.75, 1);
  a.translate(0, 3.7, 0);
  const b = new THREE.IcosahedronGeometry(1.2, 0);
  b.translate(0.9, 4.3, -0.5);
  const canopy = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return [
    [trunk, '#7a5530'],
    [canopy, '#e06aa0', { palette: ['#e06aa0', '#ef5a3a', '#a36fd8', '#f2a23a'] }],
  ];
}

function buildLogs(island, rng) {
  if (!island.logs.length) return [];
  const geo = new THREE.CylinderGeometry(0.48, 0.52, 1, 8);
  geo.rotateX(Math.PI / 2); // 길이 방향 = 로컬 z
  const cap = new THREE.CylinderGeometry(0.42, 0.42, 1.02, 8);
  cap.rotateX(Math.PI / 2);
  const bark = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#6e4f33', flatShading: true, roughness: 1 }), island.logs.length);
  const moss = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.18, 1), new THREE.MeshStandardMaterial({ color: '#5f8f3a', flatShading: true, roughness: 1 }), island.logs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  island.logs.forEach((l, i) => {
    const h = heightAt(island, l.x, l.z);
    q.setFromEuler(e.set(0, l.yaw, (rng() - 0.5) * 0.3, 'YXZ'));
    bark.setMatrixAt(i, m4.compose(p.set(l.x, h + 0.38, l.z), q, s.set(1, 1, l.len)));
    moss.setMatrixAt(i, m4.compose(p.set(l.x, h + 0.86, l.z), q, s.set(1, 1, l.len * 0.6)));
  });
  cap.dispose();
  for (const m of [bark, moss]) { m.castShadow = true; m.receiveShadow = true; }
  return [bark, moss];
}

function buildRocks(island, rng) {
  const out = [];
  const rockMat = () => new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const tint = new THREE.Color();
  const grey = (c) => tint.set(c).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
  // 한 덩어리 바위(일반·이끼)
  const single = island.rocks.filter((r) => r.kind !== 'pile');
  const body = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat(), Math.max(1, single.length));
  body.count = single.length;
  const mossy = single.filter((r) => r.kind === 'mossy');
  const moss = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0).scale(1.04, 0.4, 1.04).translate(0, 0.42, 0), new THREE.MeshStandardMaterial({ color: '#5d8f36', flatShading: true, roughness: 1 }), Math.max(1, mossy.length));
  moss.count = mossy.length;
  let mi = 0;
  single.forEach((r, i) => {
    q.setFromEuler(e.set((rng() - 0.5) * 0.4, rng() * 6, (rng() - 0.5) * 0.4));
    const mtx = m4.compose(p.set(r.x, heightAt(island, r.x, r.z) + r.r * 0.2, r.z), q, s.set(r.r, r.r * 0.7, r.r));
    body.setMatrixAt(i, mtx);
    body.setColorAt(i, grey(r.kind === 'mossy' ? '#7f8a78' : '#9a9690'));
    if (r.kind === 'mossy') moss.setMatrixAt(mi++, mtx);
  });
  out.push(body, moss);
  // 돌무더기: 크고 작은 돌 3~4개
  const piles = island.rocks.filter((r) => r.kind === 'pile');
  if (piles.length) {
    const pile = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat(), piles.length * 4);
    let k = 0;
    for (const r of piles) {
      const h = heightAt(island, r.x, r.z);
      const parts = [[0, 0, 0.75, 0.3], [0.7, 0.3, 0.5, 0.2], [-0.5, 0.6, 0.45, 0.15], [0.1, -0.6, 0.4, 0.75]];
      for (const [dx, dz, sc, y] of parts) {
        q.setFromEuler(e.set(rng(), rng() * 6, rng()));
        pile.setMatrixAt(k, m4.compose(p.set(r.x + dx * r.r, h + y * r.r, r.z + dz * r.r), q, s.setScalar(sc * r.r)));
        pile.setColorAt(k++, grey('#a09a8e'));
      }
    }
    out.push(pile);
  }
  for (const m of out) { m.castShadow = true; m.receiveShadow = true; }
  return out;
}

// 바위 아치: 기둥 2개 + 위를 잇는 바위 덩이들(로컬 x = 기둥 축)
function buildArches(island, rng) {
  if (!island.arches.length) return [];
  const parts = [];
  const half = 4.5;
  for (const sx of [-1, 1]) {
    const pillar = new THREE.CylinderGeometry(1.0, 1.3, 6.5, 6);
    pillar.translate(sx * half, 3.25, 0);
    parts.push(pillar);
  }
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const g = new THREE.DodecahedronGeometry(1.45 - Math.sin(Math.PI * t) * 0.3, 0);
    g.scale(1.1, 0.85, 1);
    g.translate(-half + t * 2 * half, 6.4 + Math.sin(Math.PI * t) * 1.4, 0);
    parts.push(g);
  }
  const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  parts.forEach((g) => g.dispose());
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#a8977c', flatShading: true, roughness: 1 }), island.arches.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  island.arches.forEach((a, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.yaw);
    mesh.setMatrixAt(i, m4.compose(p.set(a.x, heightAt(island, a.x, a.z) - 0.3, a.z), q, one));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return [mesh];
}

// ---------- 개정 2: 강·폭포·동굴 ----------
// 흐르는 물 줄무늬 텍스처(세로로 흐름)
function flowTexture(base, streak, alpha) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 256);
  const rnd = mulberry32(99);
  g.strokeStyle = streak;
  for (let i = 0; i < 46; i++) {
    g.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    g.lineWidth = 1 + rnd() * 2.5;
    const x = rnd() * 64, y = rnd() * 256, len = 20 + rnd() * 60;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y + len); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildRiver(island) {
  const { pts } = island.river;
  const pos = [], uv = [], index = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], w = p.w + 1.2;
    pos.push(p.x + p.nx * w, p.s + 0.04, p.z + p.nz * w, p.x - p.nx * w, p.s + 0.04, p.z - p.nz * w);
    uv.push(0, p.L / 10, 1, p.L / 10);
    if (i > 0) { const a = (i - 1) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const map = flowTexture('#3a93c4', '#d9f2ff', 0.35);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.85, roughness: 0.25, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return { mesh, map };
}

function buildWaterfall(island, w) {
  const N = 26, dx = w.x1 - w.x0, dz = w.z1 - w.z0, len = Math.hypot(dx, dz);
  const fx = dx / len, fz = dz / len, rx = -fz, rz = fx;
  const pos = [], uv = [], index = [];
  let acc = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = w.x0 + dx * t + fx * 0.9, z = w.z0 + dz * t + fz * 0.9;
    const y = i === 0 ? w.top + 0.3 : Math.max(heightAt(island, x - fx * 0.9, z - fz * 0.9) + 0.35, w.bottom);
    if (prev) acc += Math.hypot(x - prev[0], y - prev[1], z - prev[2]);
    prev = [x, y, z];
    const hw = w.w / 2 * (1 + t * 0.35);
    pos.push(x + rx * hw, y, z + rz * hw, x - rx * hw, y, z - rz * hw);
    uv.push(0, acc / 6, 1, acc / 6);
    if (i > 0) { const a = (i - 1) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const map = flowTexture('#cfeeff', '#ffffff', 0.9);
  map.repeat.set(1, -1);
  const sheet = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
  // 떨어지는 곳 거품
  const foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, transparent: true, opacity: 0.85 }), 9);
  const seeds = Array.from({ length: 9 }, (_, i) => ({ a: i * 0.7, r: 0.5 + (i % 3) * 0.9, ph: i * 1.3 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const tick = (time) => {
    seeds.forEach((f, i) => {
      const k = 0.6 + 0.4 * Math.sin(time * 5 + f.ph);
      const off = Math.sin(f.a) * f.r * w.w * 0.3;
      p.set(w.x1 + rx * off + fx * (Math.cos(f.a) * 1.2 + 1), w.bottom + 0.1, w.z1 + rz * off + fz * (Math.cos(f.a) * 1.2 + 1));
      foam.setMatrixAt(i, m4.compose(p, q, s.set(k * 1.3, k * 0.6, k * 1.3)));
    });
    foam.instanceMatrix.needsUpdate = true;
  };
  tick(0);
  return { meshes: [sheet, foam], map, tick, x: w.x1, z: w.z1 };
}

// 동굴: 능선을 뚫은 통로 위를 덮는 바위 덩어리(안은 아치형 굴)
function buildCave(island) {
  const { slices, ux, uz } = island.cave;
  const rx = uz, rz = -ux; // 통로 오른쪽
  const OUT = 8.5, IN = 4.0, WALL = 2.3, ARC = 9;
  // 단면 프로필(e, y상대): 안쪽 굴 + 바깥 덩어리
  const inner = [[IN, -0.4], [IN, WALL]];
  for (let k = 1; k < ARC; k++) { const a = (k / ARC) * Math.PI; inner.push([Math.cos(a) * IN, WALL + Math.sin(a) * IN * 0.9]); }
  inner.push([-IN, WALL], [-IN, -0.4]);
  const jit = mulberry32(island.seed + 5);
  const innerPos = [], outerPos = [], idxIn = [], idxOut = [];
  slices.forEach((sl, si) => {
    for (const [e, y] of inner) innerPos.push(sl.x + rx * e, sl.floor + y, sl.z + rz * e);
    const j = () => (jit() - 0.5) * 0.8;
    const outer = [[-OUT, sl.floor - 1.5], [-OUT + j(), sl.top - 1.5 + j()], [-OUT * 0.45, sl.top + j()], [OUT * 0.45, sl.top + j()], [OUT + j(), sl.top - 1.5 + j()], [OUT, sl.floor - 1.5]];
    for (const [e, y] of outer) outerPos.push(sl.x + rx * e, y, sl.z + rz * e);
    if (si > 0) {
      const ni = inner.length, no = outer.length;
      for (let k = 0; k < ni - 1; k++) { const a = (si - 1) * ni + k, b = si * ni + k; idxIn.push(a, b, a + 1, a + 1, b, b + 1); }
      for (let k = 0; k < no - 1; k++) { const a = (si - 1) * no + k, b = si * no + k; idxOut.push(a, a + 1, b, a + 1, b + 1, b); }
    }
  });
  const mk = (pos, idx, color) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const ng = g.toNonIndexed();
    g.dispose();
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, side: THREE.DoubleSide }));
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const meshes = [mk(innerPos, idxIn, '#5a5148'), mk(outerPos, idxOut, '#7b7062')];
  // 입구 두 곳: 바위 면(굴 모양 구멍)
  for (const sl of [slices[0], slices[slices.length - 1]]) {
    const shape = new THREE.Shape();
    shape.moveTo(-OUT, -1.5 + (sl.floor - sl.floor));
    shape.lineTo(-OUT, sl.top - sl.floor - 1.5);
    shape.lineTo(-OUT * 0.45, sl.top - sl.floor);
    shape.lineTo(OUT * 0.45, sl.top - sl.floor);
    shape.lineTo(OUT, sl.top - sl.floor - 1.5);
    shape.lineTo(OUT, -1.5);
    shape.lineTo(-OUT, -1.5);
    const hole = new THREE.Path();
    hole.moveTo(inner[0][0], 0);
    for (const [e, y] of inner) hole.lineTo(e, Math.max(0, y));
    shape.holes.push(hole);
    const g = new THREE.ShapeGeometry(shape);
    // 로컬 x = 오른쪽(e), y = 위 → 월드
    const m4 = new THREE.Matrix4().set(rx, 0, ux, sl.x, 0, 1, 0, sl.floor, rz, 0, uz, sl.z, 0, 0, 0, 1);
    g.applyMatrix4(m4);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#6f655a', flatShading: true, roughness: 1, side: THREE.DoubleSide }));
    m.castShadow = true;
    m.receiveShadow = true;
    meshes.push(m);
  }
  return meshes;
}
