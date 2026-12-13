// 블록 공용 빌더 — 블록 목록(스터드/플레이트 단위)을 three 메시로: 색별 병합 메시 + 이음새 선 + 스터드 + 테크닉 구멍.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALETTE, STUD, PLATE } from '../carBricks.js';

const GAP = 0.006; // 블록 사이 이음새(m)
const STUD_R = 0.045;
const STUD_H = 0.03;

const matCache = new Map();
let studGeo = null;
let holeGeo = null;
let edgeMat = null;

export function brickMaterial(key) {
  if (matCache.has(key)) return matCache.get(key);
  const p = PALETTE[key] ?? key;
  const hex = typeof p === 'string' ? p : p.hex;
  const opts = { color: hex, roughness: 0.35, metalness: 0 };
  if (typeof p === 'object') Object.assign(opts, { transparent: true, opacity: p.opacity, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1 });
  const m = new THREE.MeshStandardMaterial(opts);
  matCache.set(key, m);
  return m;
}

function getStudGeo() {
  if (!studGeo) studGeo = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 12);
  return studGeo;
}
function getHoleGeo() {
  if (!holeGeo) holeGeo = new THREE.CircleGeometry(0.3 * STUD, 12);
  return holeGeo;
}

// positions: [{x,y,z,color}] (m) — 색별 InstancedMesh
export function makeStudsMesh(positions) {
  const byColor = new Map();
  for (const p of positions) {
    if (!byColor.has(p.color)) byColor.set(p.color, []);
    byColor.get(p.color).push(p);
  }
  const out = [];
  const m4 = new THREE.Matrix4();
  for (const [color, list] of byColor) {
    const mesh = new THREE.InstancedMesh(getStudGeo(), brickMaterial(color), list.length);
    list.forEach((p, i) => mesh.setMatrixAt(i, m4.makeTranslation(p.x, p.y + STUD_H / 2, p.z)));
    mesh.castShadow = true;
    out.push(mesh);
  }
  return out;
}

export function disposeBrickCache() {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
  studGeo?.dispose();
  holeGeo?.dispose();
  edgeMat?.dispose();
  studGeo = holeGeo = edgeMat = null;
}

function brickGeometry(b) {
  const w = b.w * STUD - GAP, h = b.h * PLATE - GAP, d = b.d * STUD - GAP;
  const g = new THREE.BoxGeometry(w, h, d);
  if (b.shape === 'wedge') {
    // slope 방향 쪽 윗면 꼭짓점을 바닥 근처로 내려 경사 블록으로
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (y <= 0) continue;
      const low =
        (b.slope === '-z' && z < 0) || (b.slope === '+z' && z > 0) ||
        (b.slope === '-x' && x < 0) || (b.slope === '+x' && x > 0);
      if (low) pos.setY(i, -h / 2 + 0.01);
    }
    g.computeVertexNormals();
  }
  return g;
}

function brickMatrix(b, offset) {
  const cx = (b.x + b.w / 2) * STUD + offset.x;
  const cy = (b.y + b.h / 2) * PLATE + offset.y;
  const cz = (b.z + b.d / 2) * STUD + offset.z;
  const e = new THREE.Euler(((b.rotX || 0) * Math.PI) / 180, ((b.rotY || 0) * Math.PI) / 180, 0, 'YXZ');
  return new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1));
}

// bricks → Group. offset(m)는 모든 블록에 더해지는 평행이동.
export function buildBrickGroup(bricks, offset = { x: 0, y: 0, z: 0 }) {
  const group = new THREE.Group();
  const byColor = new Map();
  const edgeGeos = [];
  const studs = [];
  const holes = [];
  for (const b of bricks) {
    const g = brickGeometry(b);
    const m = brickMatrix(b, offset);
    const edges = new THREE.EdgesGeometry(g, 30);
    g.applyMatrix4(m);
    edges.applyMatrix4(m);
    edgeGeos.push(edges);
    if (!byColor.has(b.color)) byColor.set(b.color, []);
    byColor.get(b.color).push(g);
    if (b.studs && !b.rotX && !b.rotY && b.shape !== 'wedge') {
      for (let i = 0; i < Math.floor(b.w + 1e-6); i++) {
        for (let k = 0; k < Math.floor(b.d + 1e-6); k++) {
          studs.push({
            x: (b.x + i + 0.5) * STUD + offset.x,
            y: (b.y + b.h) * PLATE + offset.y,
            z: (b.z + k + 0.5) * STUD + offset.z,
            color: b.color,
          });
        }
      }
    }
    if (b.holes) collectHoles(b, offset, holes);
  }
  for (const [color, geos] of byColor) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, brickMaterial(color));
    const transparent = typeof PALETTE[color] === 'object';
    mesh.castShadow = !transparent;
    mesh.receiveShadow = !transparent;
    if (transparent) mesh.renderOrder = 1;
    group.add(mesh);
  }
  const edgeMerged = mergeGeometries(edgeGeos, false);
  edgeGeos.forEach((g) => g.dispose());
  if (!edgeMat) edgeMat = new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22 });
  group.add(new THREE.LineSegments(edgeMerged, edgeMat));
  for (const s of makeStudsMesh(studs)) group.add(s);
  if (holes.length) {
    const hm = new THREE.InstancedMesh(getHoleGeo(), brickMaterial('black'), holes.length);
    holes.forEach((m, i) => hm.setMatrixAt(i, m));
    group.add(hm);
  }
  return group;
}

// 테크닉 빔 구멍: 바깥쪽 면에 1스터드 간격 어두운 원
function collectHoles(b, offset, out) {
  const cxS = b.x + b.w / 2;
  const yC = (b.y + b.h / 2) * PLATE + offset.y;
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  if (Math.abs(cxS) > 2.5) {
    const side = Math.sign(cxS);
    const x = (side > 0 ? b.x + b.w : b.x) * STUD + offset.x + side * 0.002;
    q.setFromEuler(new THREE.Euler(0, (side * Math.PI) / 2, 0));
    for (let k = 0; k < Math.floor(b.d); k++) {
      out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, yC, (b.z + k + 0.5) * STUD + offset.z), q, s));
    }
  } else {
    const z = b.z * STUD + offset.z - 0.002;
    q.setFromEuler(new THREE.Euler(0, Math.PI, 0));
    for (let i = 0; i < Math.floor(b.w); i++) {
      out.push(new THREE.Matrix4().compose(new THREE.Vector3((b.x + i + 0.5) * STUD + offset.x, yC, z), q, s));
    }
  }
}
