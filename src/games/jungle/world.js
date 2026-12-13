// 정글 섬 렌더링 — 지형(타입별 색, 로우폴리)·바다·연못·하늘·안개·조명/그림자·나무/바위 인스턴싱.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T, WORLD_SIZE, GRID, heightAt, typeAt, mulberry32 } from './island.js';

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
  for (const p of island.ponds) scene.add(buildPond(p));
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
  for (const m of buildUndergrowth(island, rng)) scene.add(m);
  scene.add(buildRocks(island, rng));

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const SUN_OFFSET = new THREE.Vector3(60, 100, 40);
  function update(focus) {
    sun.target.position.set(focus.x, 0, focus.z);
    sun.position.set(focus.x + SUN_OFFSET.x, SUN_OFFSET.y, focus.z + SUN_OFFSET.z);
  }
  update(island.spawn);

  function dispose() {
    scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => m.dispose());
    });
  }
  return { scene, sun, update, dispose };
}

function buildTerrain(island, rng) {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID - 1, GRID - 1);
  geo.rotateX(-Math.PI / 2); // 정점 j*GRID+i → x=-200+2i, z=-200+2j (island 격자와 동일)
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const dirt = new THREE.Color('#9b8a5a');
  const hillGreen = new THREE.Color('#7aa457');
  for (let k = 0; k < pos.count; k++) {
    const h = island.heights[k];
    pos.setY(k, h);
    const t = island.types[k];
    if (t === T.HILL) c.copy(hillGreen).lerp(dirt, Math.min(1, Math.max(0, (h - 12) / 16)));
    else c.set(TYPE_COLOR[t]);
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
  mesh.position.set(p.x, 0.05, p.z);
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
  const kinds = { palm: palmParts(), broad: broadParts(), bush: bushParts() };
  const tint = new THREE.Color();
  const out = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [kind, parts] of Object.entries(kinds)) {
    const list = island.trees.filter((t) => t.kind === kind);
    const mats = list.map((t) => {
      const k = 0.85 + rng() * 0.4;
      q.setFromAxisAngle(up, rng() * Math.PI * 2);
      p.set(t.x, heightAt(island, t.x, t.z) - 0.1, t.z);
      s.set(k, k * (0.9 + rng() * 0.25), k);
      return m4.compose(p, q, s).clone();
    });
    for (const [geo, color, opts] of parts) {
      const leafy = opts?.leafy;
      const mat = new THREE.MeshStandardMaterial({ color: leafy ? '#ffffff' : color, flatShading: true, roughness: 0.85, side: opts?.double ? THREE.DoubleSide : THREE.FrontSide });
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      mesh.count = list.length;
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      if (leafy) list.forEach((_, i) => mesh.setColorAt(i, tint.set(color).offsetHSL((rng() - 0.5) * 0.06, (rng() - 0.5) * 0.15, (rng() - 0.5) * 0.12)));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
  }
  return out;
}

function buildRocks(island, rng) {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#9a9690', flatShading: true, roughness: 1 }), Math.max(1, island.rocks.length));
  mesh.count = island.rocks.length;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  island.rocks.forEach((r, i) => {
    q.setFromEuler(new THREE.Euler(rng(), rng() * 6, rng()));
    p.set(r.x, heightAt(island, r.x, r.z) + r.r * 0.2, r.z);
    s.set(r.r, r.r * 0.7, r.r);
    mesh.setMatrixAt(i, m4.compose(p, q, s));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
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
function buildUndergrowth(island, rng) {
  const CELL = WORLD_SIZE / (GRID - 1), HALF = WORLD_SIZE / 2;
  const fern = [], big = [], grass = [], reed = [], flower = [], flowerC = [];
  const FLOWERS = ['#e8323c', '#ff8a1f', '#f06bb0', '#ffd23a', '#b04ad8'].map((c) => new THREE.Color(c));
  const m = () => new THREE.Matrix4();
  const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const mtx = (x, y, z, rx, ry, rz, sx, sy, sz) => m().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz));
  const sp = island.spawn;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = i * CELL - HALF + (rng() - 0.5) * CELL, z = j * CELL - HALF + (rng() - 0.5) * CELL;
      if (Math.hypot(x - sp.x, z - sp.z) < 9) continue;
      const t = typeAt(island, x, z), h = heightAt(island, x, z);
      if (t === T.FOREST) {
        if (rng() < 0.55) {
          const k = 0.35 + rng() * 0.3, r0 = rng() * 6.28;
          for (let n = 0; n < 6; n++) fern.push(mtx(x, h, z, -0.35 + rng() * 0.3, r0 + n * 1.05, 0, k, k, k));
        }
        if (rng() < 0.18) {
          const r0 = rng() * 6.28, bx = x + (rng() - 0.5), bz = z + (rng() - 0.5);
          for (let n = 0; n < 5; n++) big.push(mtx(bx, h + 0.25 + rng() * 0.5, bz, -1.0 - rng() * 0.5, r0 + n * 1.25, 0, 0.9 + rng() * 0.6, 0.9 + rng() * 0.6, 1));
        }
        if (rng() < 0.08) { flower.push(mtx(x + 0.4, h + 0.35, z, 0, 0, 0, 1, 1, 1)); flowerC.push(FLOWERS[(rng() * 5) | 0]); }
      } else if (t === T.FIELD || t === T.HILL) {
        if (rng() < (t === T.FIELD ? 0.35 : 0.2)) {
          const r0 = rng() * 6.28, k = 0.5 + rng() * 0.5;
          for (let n = 0; n < 5; n++) grass.push(mtx(x, h, z, (rng() - 0.5) * 0.5, r0 + n * 1.25, (rng() - 0.5) * 0.5, k, k * (0.8 + rng() * 0.6), k));
        }
        if (rng() < 0.05) { flower.push(mtx(x, h + 0.25, z, 0, 0, 0, 0.8, 0.8, 0.8)); flowerC.push(FLOWERS[(rng() * 5) | 0]); }
      }
      // 물가(수면 근처 육지) 갈대
      if ((t === T.BEACH || t === T.FIELD || t === T.FOREST) && h < 0.8 && nearWater(island, x, z) && rng() < 0.6) {
        for (let n = 0; n < 4; n++) reed.push(mtx(x + (rng() - 0.5) * 1.5, h, z + (rng() - 0.5) * 1.5, (rng() - 0.5) * 0.3, rng() * 6.28, (rng() - 0.5) * 0.3, 1, 0.7 + rng() * 0.9, 1));
      }
    }
  }
  const out = [];
  const IM = (geo, mat, list, colors) => {
    if (!list.length) { geo.dispose(); mat.dispose(); return; }
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((mm, i) => im.setMatrixAt(i, mm));
    if (colors) colors.forEach((c, i) => im.setColorAt(i, c));
    im.receiveShadow = true;
    out.push(im);
  };
  IM(leafGeo(2.6, 0.8, 2, 4), new THREE.MeshStandardMaterial({ color: '#5d9c2f', roughness: 0.75, side: THREE.DoubleSide }), fern);
  IM(new THREE.CircleGeometry(0.7, 9, 0.3, 5.7), new THREE.MeshStandardMaterial({ color: '#24601c', roughness: 0.45, side: THREE.DoubleSide }), big);
  IM(leafGeo(0.9, 0.16, 1, 2), new THREE.MeshStandardMaterial({ color: '#7fb33a', roughness: 0.8, side: THREE.DoubleSide }), grass);
  IM(new THREE.CylinderGeometry(0.022, 0.045, 1.6, 4).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: '#7f8c3a', roughness: 0.8 }), reed);
  IM(new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), flower, flowerC);
  return out;
}

function nearWater(island, x, z) {
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
    const t = typeAt(island, x + dx, z + dz);
    if (t === T.SHALLOW || t === T.POND || t === T.DEEP) return true;
  }
  return false;
}
