// 블록 동물 10종 — 박스+스터드로 만든 관절 모델(파츠 피벗)과 상태/동작별 절차적 애니메이션.
// 단위 m, 지면 y=0, 앞 = +z. 색별로 박스·스터드를 병합해 파츠당 메시 1~3개.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPECIES } from '../animals.js';
import { brickMaterial } from './brick.js';

const C = {
  elephant: '#8f969c', elephantDark: '#6f767c', tusk: '#f4f1e6',
  giraffe: '#f2c443', spot: '#a0582c',
  zebraW: '#f4f4f4', zebraB: '#1b1b1f',
  lion: '#e0a64a', mane: '#9a5a22',
  tiger: '#f08a24', tigerB: '#1b1b1f', belly: '#f6efe0',
  monkey: '#8a5a32', monkeyFace: '#e8c49a',
  parrotR: '#d8261c', parrotB: '#1f6fd0', parrotY: '#f2cd37',
  croc: '#4f7f3a', crocBelly: '#c9c98a',
  hippo: '#8d7f97', hippoMouth: '#e7a1a8',
  flamingo: '#f59ac0', black: '#1b2a34', white: '#f4f4f4', pinkDark: '#e06a9c',
};

const STUD_R = 0.06, STUD_H = 0.045, STUD_STEP = 0.3;

// boxes: [w,h,d,color, x,y,z, studs?] (피벗 기준 중심 좌표)
function makeMesh(boxes) {
  const byColor = new Map();
  for (const [w, h, d, color, x, y, z, studs] of boxes) {
    if (!byColor.has(color)) byColor.set(color, []);
    const g = new THREE.BoxGeometry(w - 0.008, h - 0.008, d - 0.008);
    g.translate(x, y, z);
    byColor.get(color).push(g);
    if (studs) {
      const nx = Math.max(1, Math.min(4, Math.floor(w / STUD_STEP))), nz = Math.max(1, Math.min(6, Math.floor(d / STUD_STEP)));
      for (let i = 0; i < nx; i++) {
        for (let k = 0; k < nz; k++) {
          const s = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 10);
          s.translate(x - w / 2 + (w / nx) * (i + 0.5), y + h / 2 + STUD_H / 2, z - d / 2 + (d / nz) * (k + 0.5));
          byColor.get(color).push(s);
        }
      }
    }
  }
  const group = new THREE.Group();
  for (const [color, geos] of byColor) {
    geos.forEach((g) => g.hasAttribute('uv') && g.deleteAttribute('uv'));
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, brickMaterial(color));
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

function builder() {
  const root = new THREE.Group(); // 뷰가 위치/방향 설정
  const inner = new THREE.Group(); // 점프·비행 등 오프셋
  root.add(inner);
  const parts = { inner };
  const part = (parent, name, px, py, pz, boxes) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    if (boxes && boxes.length) pivot.add(makeMesh(boxes));
    (parent || inner).add(pivot);
    if (name) parts[name] = pivot;
    return pivot;
  };
  return { root, inner, parts, part };
}

const eyes = (x, y, z, s = 0.1) => [
  [s, s, s * 0.6, C.black, x, y, z],
  [s, s, s * 0.6, C.black, -x, y, z],
];

// 다리 4개(피벗 = 엉덩이), len 아래로
function legs(part, body, color, w, len, xs, zf, zb, y, hoof) {
  for (const [n, x, z] of [['legFL', xs, zf], ['legFR', -xs, zf], ['legBL', xs, zb], ['legBR', -xs, zb]]) {
    const b = [[w, len, w, color, 0, -len / 2, 0]];
    if (hoof) b.push([w * 1.05, len * 0.12, w * 1.05, hoof, 0, -len + len * 0.06, 0]);
    part(body, n, x, y, z, b);
  }
}

const BUILD = {
  elephant() {
    const { root, parts, part } = builder();
    const body = part(null, 'body', 0, 2.0, 0, [[1.8, 1.6, 2.6, C.elephant, 0, 0, 0, true]]);
    legs(part, body, C.elephant, 0.62, 1.25, 0.55, 0.85, -0.85, -0.75, C.elephantDark);
    const head = part(body, 'head', 0, 0.35, 1.25, [[1.4, 1.3, 1.0, C.elephant, 0, 0, 0.5, true], ...eyes(0.45, 0.2, 1.02, 0.12)]);
    part(head, 'earL', 0.72, 0.05, 0.35, [[0.14, 1.15, 0.95, C.elephantDark, 0.07, 0, -0.35]]);
    part(head, 'earR', -0.72, 0.05, 0.35, [[0.14, 1.15, 0.95, C.elephantDark, -0.07, 0, -0.35]]);
    const t1 = part(head, 'trunk', 0, -0.35, 1.0, [[0.42, 0.7, 0.42, C.elephant, 0, -0.35, 0.05]]);
    part(t1, 'trunk2', 0, -0.7, 0.05, [[0.34, 0.65, 0.34, C.elephant, 0, -0.32, 0.02]]);
    part(head, null, 0, 0, 0, [[0.14, 0.14, 0.6, C.tusk, 0.38, -0.5, 1.15], [0.14, 0.14, 0.6, C.tusk, -0.38, -0.5, 1.15]]);
    part(body, 'tail', 0, 0.3, -1.3, [[0.12, 0.8, 0.12, C.elephantDark, 0, -0.4, 0]]);
    return { root, parts, hitY: 2.0 };
  },
  giraffe() {
    const { root, parts, part } = builder();
    const spots = [[0.2, 0.05, 0.3, C.spot, 0.25, 0.5, 0.3], [0.25, 0.05, 0.25, C.spot, -0.2, 0.5, -0.4], [0.05, 0.25, 0.3, C.spot, 0.5, 0.1, -0.1], [0.05, 0.3, 0.25, C.spot, -0.5, 0.05, 0.35]];
    const body = part(null, 'body', 0, 2.2, 0, [[1.0, 1.0, 1.8, C.giraffe, 0, 0, 0, true], ...spots]);
    legs(part, body, C.giraffe, 0.26, 1.75, 0.32, 0.65, -0.65, -0.5, C.spot);
    const neck = part(body, 'neck', 0, 0.4, 0.75, [[0.38, 2.3, 0.38, C.giraffe, 0, 1.1, 0.15], [0.39, 0.3, 0.2, C.spot, 0, 0.8, 0.1], [0.39, 0.25, 0.2, C.spot, 0, 1.6, 0.2], [0.1, 1.8, 0.3, C.spot, 0, 1.1, -0.1]]);
    neck.rotation.x = 0.28;
    const head = part(neck, 'head', 0, 2.25, 0.2, [[0.45, 0.42, 0.85, C.giraffe, 0, 0, 0.25, true], ...eyes(0.2, 0.08, 0.4, 0.08), [0.08, 0.25, 0.08, C.spot, 0.12, 0.32, 0], [0.08, 0.25, 0.08, C.spot, -0.12, 0.32, 0]]);
    head.rotation.x = -0.28;
    part(head, 'jaw', 0, -0.15, 0.3, [[0.35, 0.12, 0.5, C.giraffe, 0, -0.06, 0.2]]);
    part(body, 'tail', 0, 0.3, -0.9, [[0.08, 0.8, 0.08, C.giraffe, 0, -0.4, 0], [0.14, 0.2, 0.14, C.spot, 0, -0.85, 0]]);
    return { root, parts, hitY: 2.8 };
  },
  zebra() {
    const { root, parts, part } = builder();
    const stripes = [];
    for (let i = 0; i < 5; i++) stripes.push([0.94, 0.12, 0.16, C.zebraB, 0, 0.1, -0.6 + i * 0.3]);
    const body = part(null, 'body', 0, 1.3, 0, [[0.9, 0.9, 1.7, C.zebraW, 0, 0, 0, true], ...stripes.map((s) => [s[0], 0.92, s[2], s[3], s[4], 0, s[6]])]);
    legs(part, body, C.zebraW, 0.24, 0.9, 0.3, 0.62, -0.62, -0.4, C.zebraB);
    const neck = part(body, 'neck', 0, 0.3, 0.8, [[0.34, 0.9, 0.4, C.zebraW, 0, 0.35, 0.1], [0.12, 0.9, 0.45, C.zebraB, 0, 0.45, 0.05]]);
    neck.rotation.x = 0.5;
    const head = part(neck, 'head', 0, 0.8, 0.15, [[0.36, 0.38, 0.75, C.zebraW, 0, 0, 0.25], [0.37, 0.39, 0.12, C.zebraB, 0, 0, 0.05], [0.3, 0.3, 0.15, C.zebraB, 0, -0.04, 0.6], ...eyes(0.17, 0.08, 0.2, 0.07), [0.08, 0.2, 0.08, C.zebraW, 0.1, 0.25, -0.05], [0.08, 0.2, 0.08, C.zebraW, -0.1, 0.25, -0.05]]);
    head.rotation.x = -0.5;
    part(body, 'tail', 0, 0.3, -0.85, [[0.07, 0.6, 0.07, C.zebraW, 0, -0.3, 0], [0.12, 0.2, 0.12, C.zebraB, 0, -0.65, 0]]);
    return { root, parts, hitY: 1.4 };
  },
  lion() {
    const { root, parts, part } = builder();
    const body = part(null, 'body', 0, 0.95, 0, [[0.85, 0.75, 1.6, C.lion, 0, 0, 0, true]]);
    legs(part, body, C.lion, 0.26, 0.6, 0.28, 0.6, -0.6, -0.3);
    const head = part(body, 'head', 0, 0.35, 0.85, [[1.05, 1.05, 0.5, C.mane, 0, 0, -0.05, true], [0.65, 0.6, 0.55, C.lion, 0, -0.02, 0.3], [0.35, 0.25, 0.2, C.belly, 0, -0.15, 0.6], [0.14, 0.1, 0.08, C.black, 0, -0.03, 0.62], ...eyes(0.17, 0.12, 0.58, 0.09)]);
    part(head, 'mane', 0, 0, 0, []);
    part(head, 'jaw', 0, -0.3, 0.45, [[0.36, 0.12, 0.3, C.lion, 0, -0.04, 0.1]]);
    part(body, 'tail', 0, 0.25, -0.8, [[0.07, 0.07, 0.8, C.lion, 0, 0, -0.4], [0.15, 0.15, 0.15, C.mane, 0, 0, -0.85]]);
    parts.tail.rotation.x = -0.6;
    return { root, parts, hitY: 1.0 };
  },
  tiger() {
    const { root, parts, part } = builder();
    const stripes = [];
    for (let i = 0; i < 5; i++) stripes.push([0.9, 0.78, 0.1, C.tigerB, 0, 0.01, -0.6 + i * 0.3]);
    const body = part(null, 'body', 0, 0.95, 0, [[0.85, 0.75, 1.75, C.tiger, 0, 0, 0, true], ...stripes, [0.7, 0.1, 1.4, C.belly, 0, -0.37, 0]]);
    legs(part, body, C.tiger, 0.26, 0.6, 0.28, 0.65, -0.65, -0.3, C.belly);
    const head = part(body, 'head', 0, 0.35, 0.95, [[0.7, 0.6, 0.55, C.tiger, 0, 0, 0.2, true], [0.71, 0.1, 0.3, C.tigerB, 0, 0.2, 0.2], [0.4, 0.25, 0.22, C.belly, 0, -0.15, 0.5], [0.14, 0.1, 0.08, C.black, 0, -0.03, 0.52], ...eyes(0.17, 0.12, 0.48, 0.09), [0.16, 0.16, 0.08, C.tiger, 0.25, 0.36, 0.05], [0.16, 0.16, 0.08, C.tiger, -0.25, 0.36, 0.05]]);
    part(head, 'jaw', 0, -0.3, 0.35, [[0.36, 0.12, 0.3, C.belly, 0, -0.04, 0.1]]);
    part(body, 'tail', 0, 0.25, -0.88, [[0.08, 0.08, 1.0, C.tiger, 0, 0, -0.5], [0.09, 0.09, 0.12, C.tigerB, 0, 0, -0.5], [0.09, 0.09, 0.12, C.tigerB, 0, 0, -0.85]]);
    parts.tail.rotation.x = -0.4;
    return { root, parts, hitY: 1.0 };
  },
  monkey() {
    const { root, parts, part } = builder();
    const body = part(null, 'body', 0, 0.55, 0, [[0.4, 0.5, 0.32, C.monkey, 0, 0, 0, true], [0.26, 0.3, 0.05, C.monkeyFace, 0, -0.03, 0.16]]);
    const head = part(body, 'head', 0, 0.42, 0, [[0.42, 0.38, 0.36, C.monkey, 0, 0, 0, true], [0.32, 0.26, 0.06, C.monkeyFace, 0, -0.04, 0.18], ...eyes(0.08, 0.02, 0.22, 0.06), [0.08, 0.14, 0.12, C.monkeyFace, 0.24, 0, 0], [0.08, 0.14, 0.12, C.monkeyFace, -0.24, 0, 0]]);
    part(body, 'armL', 0.25, 0.18, 0, [[0.1, 0.42, 0.1, C.monkey, 0, -0.2, 0]]);
    part(body, 'armR', -0.25, 0.18, 0, [[0.1, 0.42, 0.1, C.monkey, 0, -0.2, 0]]);
    part(body, 'legBL', 0.12, -0.22, 0, [[0.12, 0.33, 0.12, C.monkey, 0, -0.16, 0]]);
    part(body, 'legBR', -0.12, -0.22, 0, [[0.12, 0.33, 0.12, C.monkey, 0, -0.16, 0]]);
    part(body, 'tail', 0, -0.15, -0.16, [[0.06, 0.06, 0.5, C.monkey, 0, 0.1, -0.25], [0.06, 0.25, 0.06, C.monkey, 0, 0.3, -0.5]]);
    return { root, parts, hitY: 0.7 };
  },
  parrot() {
    const { root, parts, part } = builder();
    const body = part(null, 'body', 0, 2.2, 0, [[0.24, 0.32, 0.28, C.parrotR, 0, 0, 0]]);
    const head = part(body, 'head', 0, 0.25, 0.06, [[0.22, 0.2, 0.22, C.parrotR, 0, 0, 0], [0.08, 0.1, 0.12, C.parrotY, 0, -0.03, 0.15], [0.23, 0.05, 0.05, C.white, 0, 0.02, 0.06], ...eyes(0.1, 0.03, 0.06, 0.04)]);
    part(body, 'wingL', 0.13, 0.08, 0, [[0.05, 0.25, 0.3, C.parrotB, 0.02, -0.1, -0.02], [0.05, 0.08, 0.3, C.parrotY, 0.02, 0.04, -0.02]]);
    part(body, 'wingR', -0.13, 0.08, 0, [[0.05, 0.25, 0.3, C.parrotB, -0.02, -0.1, -0.02], [0.05, 0.08, 0.3, C.parrotY, -0.02, 0.04, -0.02]]);
    part(body, 'tail', 0, -0.12, -0.14, [[0.1, 0.04, 0.4, C.parrotB, 0, 0, -0.2], [0.06, 0.04, 0.2, C.parrotR, 0, 0.02, -0.15]]);
    parts.tail.rotation.x = 0.5;
    part(body, 'legBL', 0.05, -0.16, 0, [[0.03, 0.12, 0.03, C.black, 0, -0.06, 0]]);
    part(body, 'legBR', -0.05, -0.16, 0, [[0.03, 0.12, 0.03, C.black, 0, -0.06, 0]]);
    return { root, parts, hitY: 2.2 };
  },
  crocodile() {
    const { root, parts, part } = builder();
    const scutes = [];
    for (let i = 0; i < 5; i++) scutes.push([0.14, 0.08, 0.14, C.croc, 0.15, 0.24, -0.8 + i * 0.4], [0.14, 0.08, 0.14, C.croc, -0.15, 0.24, -0.8 + i * 0.4]);
    const body = part(null, 'body', 0, 0.32, 0, [[0.8, 0.42, 2.0, C.croc, 0, 0, 0, true], [0.7, 0.06, 1.8, C.crocBelly, 0, -0.22, 0], ...scutes]);
    legs(part, body, C.croc, 0.2, 0.22, 0.45, 0.65, -0.65, -0.1);
    const head = part(body, 'head', 0, 0.02, 1.0, [[0.6, 0.22, 0.9, C.croc, 0, 0.04, 0.45], [0.14, 0.14, 0.14, C.croc, 0.17, 0.2, 0.1], [0.14, 0.14, 0.14, C.croc, -0.17, 0.2, 0.1], ...eyes(0.17, 0.25, 0.16, 0.07), [0.05, 0.06, 0.6, C.white, 0.26, -0.06, 0.5], [0.05, 0.06, 0.6, C.white, -0.26, -0.06, 0.5]]);
    part(head, 'jaw', 0, -0.1, 0.0, [[0.55, 0.1, 0.9, C.crocBelly, 0, -0.04, 0.45]]);
    const tail = part(body, 'tail', 0, 0.0, -1.0, [[0.55, 0.3, 0.9, C.croc, 0, 0, -0.45]]);
    part(tail, 'tail2', 0, 0, -0.9, [[0.35, 0.22, 0.8, C.croc, 0, 0, -0.4]]);
    return { root, parts, hitY: 0.4 };
  },
  hippo() {
    const { root, parts, part } = builder();
    const body = part(null, 'body', 0, 0.95, 0, [[1.5, 1.15, 2.3, C.hippo, 0, 0, 0, true]]);
    legs(part, body, C.hippo, 0.42, 0.45, 0.48, 0.75, -0.75, -0.5);
    const head = part(body, 'head', 0, 0.3, 1.1, [[1.1, 0.6, 0.9, C.hippo, 0, 0.05, 0.4, true], ...eyes(0.32, 0.42, 0.2, 0.1), [0.15, 0.15, 0.1, C.hippo, 0.35, 0.45, 0.0], [0.15, 0.15, 0.1, C.hippo, -0.35, 0.45, 0.0], [0.12, 0.06, 0.05, C.black, 0.2, 0.25, 0.86], [0.12, 0.06, 0.05, C.black, -0.2, 0.25, 0.86]]);
    part(head, 'jaw', 0, -0.25, 0.1, [[1.0, 0.25, 0.8, C.hippo, 0, -0.1, 0.35], [0.85, 0.06, 0.7, C.hippoMouth, 0, 0.03, 0.35], [0.1, 0.18, 0.1, C.white, 0.32, 0.12, 0.65], [0.1, 0.18, 0.1, C.white, -0.32, 0.12, 0.65]]);
    part(body, 'tail', 0, 0.2, -1.15, [[0.1, 0.3, 0.1, C.hippo, 0, -0.15, 0]]);
    return { root, parts, hitY: 0.9 };
  },
  flamingo() {
    const { root, parts, part } = builder();
    const body = part(null, 'body', 0, 1.1, 0, [[0.42, 0.38, 0.6, C.flamingo, 0, 0, 0, true], [0.2, 0.1, 0.25, C.pinkDark, 0, 0.05, -0.38]]);
    part(body, 'legBL', 0.08, -0.18, 0, [[0.05, 0.92, 0.05, C.pinkDark, 0, -0.46, 0]]);
    part(body, 'legBR', -0.08, -0.18, 0, [[0.05, 0.92, 0.05, C.pinkDark, 0, -0.46, 0]]);
    const neck = part(body, 'neck', 0, 0.15, 0.25, [[0.09, 0.45, 0.09, C.flamingo, 0, 0.22, 0.05], [0.09, 0.4, 0.09, C.flamingo, 0, 0.55, -0.05]]);
    const head = part(neck, 'head', 0, 0.8, 0, [[0.16, 0.15, 0.18, C.flamingo, 0, 0, 0.02], [0.07, 0.07, 0.18, C.white, 0, -0.03, 0.17], [0.06, 0.06, 0.07, C.black, 0, -0.06, 0.27], ...eyes(0.08, 0.03, 0.04, 0.035)]);
    part(body, 'wingL', 0.22, 0.05, 0, [[0.04, 0.26, 0.48, C.pinkDark, 0.02, -0.06, -0.05]]);
    part(body, 'wingR', -0.22, 0.05, 0, [[0.04, 0.26, 0.48, C.pinkDark, -0.02, -0.06, -0.05]]);
    void head;
    return { root, parts, hitY: 1.2 };
  },
};

export function buildAnimal(speciesId) {
  const { root, parts, hitY } = BUILD[speciesId]();
  const rest = {};
  for (const [k, p] of Object.entries(parts)) rest[k] = { rot: p.rotation.clone(), pos: p.position.clone() };
  const size = SPECIES[speciesId].size;
  return { group: root, parts, rest, hitRadius: Math.max(size * 0.6, 1.2), hitY, species: speciesId, _act: null, _t: 0, _px: null, _pz: null, _walk: 0 };
}

// ---------- 애니메이션 ----------
const warned = new Set();
const env = (p) => Math.sin(Math.PI * Math.min(1, Math.max(0, p)));

function resetPose(model) {
  for (const [k, r] of Object.entries(model.rest)) {
    model.parts[k].rotation.copy(r.rot);
    model.parts[k].position.copy(r.pos);
  }
}

// 각 동작: (model, t초, p진행0..1, fx) — parts 기준 회전/오프셋. p는 dur 기준.
const P = (m, n) => m.parts[n];
const rx = (m, n, v) => { const o = P(m, n); if (o) o.rotation.x += v; };
const ry = (m, n, v) => { const o = P(m, n); if (o) o.rotation.y += v; };
const rz = (m, n, v) => { const o = P(m, n); if (o) o.rotation.z += v; };
const lift = (m, v) => { m.parts.inner.position.y += v; };

const ACTIONS = {
  // 접근 반응
  earFlap: (m, t, p) => { rz(m, 'earL', -Math.abs(Math.sin(t * 14)) * 0.9 * env(p)); rz(m, 'earR', Math.abs(Math.sin(t * 14)) * 0.9 * env(p)); rx(m, 'trunk', -0.3 * env(p)); },
  lookAt: (m, t, p) => { ry(m, 'head', Math.sin(t * 2) * 0.4 * env(p)); rx(m, 'neck', -0.15 * env(p)); rx(m, 'head', -0.15 * env(p)); },
  alert: (m, t, p) => { rx(m, 'neck', -0.4 * env(p)); rx(m, 'tail', -0.6 * env(p)); },
  crouchLook: (m, t, p) => { lift(m, -0.15 * env(p)); rx(m, 'head', 0.2 * env(p)); rx(m, 'tail', Math.sin(t * 6) * 0.3); },
  hop: (m, t, p) => { lift(m, Math.abs(Math.sin(t * 9)) * 0.35 * env(p)); rz(m, 'armL', -1.2 * env(p)); rz(m, 'armR', 1.2 * env(p)); },
  flyUp: (m, t, p) => { lift(m, 2.2 * env(p)); flap(m, t, 18); },
  slideIn: (m, t, p) => { lift(m, -0.25 * env(p)); ry(m, 'tail', Math.sin(t * 8) * 0.4); },
  peekUp: (m, t, p) => { lift(m, 0.25 * env(p)); rx(m, 'head', -0.3 * env(p)); },
  flutter: (m, t, p) => { flap(m, t, 16, env(p)); lift(m, 0.1 * env(p)); },
  // 터치 행동
  spray: (m, t, p, fx, start) => {
    const raise = env(Math.min(1, p * 1.6));
    rx(m, 'trunk', -1.9 * raise); rx(m, 'trunk2', -0.9 * raise); rx(m, 'head', -0.25 * raise);
    if (P(m, 'trunk2') && p > 0.35 && p < 0.8 && fx && Math.floor(t * 30) !== Math.floor((t - 1 / 60) * 30)) {
      const tip = new THREE.Vector3(0, -0.6, 0);
      P(m, 'trunk2').localToWorld(tip);
      const dir = new THREE.Vector3(0, 0.55, 1).applyQuaternion(m.group.quaternion).normalize();
      fx.spawnWater(tip, dir);
    }
    void start;
  },
  trumpet: (m, t, p) => { rx(m, 'trunk', -2.2 * env(p)); rx(m, 'trunk2', -0.6 * env(p)); rx(m, 'body', -0.15 * env(p)); rx(m, 'legFL', -0.6 * env(p)); rx(m, 'legFR', -0.6 * env(p)); lift(m, 0.2 * env(p)); },
  eatLeaves: (m, t, p) => { rx(m, 'neck', -0.25 * env(p)); rx(m, 'head', -0.5 * env(p)); rx(m, 'jaw', Math.abs(Math.sin(t * 10)) * 0.3 * env(p)); },
  neckSwing: (m, t, p) => { rz(m, 'neck', Math.sin(t * 4) * 0.45 * env(p)); },
  buck: (m, t, p) => { const k = Math.abs(Math.sin(t * 7)) * env(p); rx(m, 'body', 0.35 * k); rx(m, 'legBL', -1.0 * k); rx(m, 'legBR', -1.0 * k); lift(m, 0.25 * k); },
  gallopCircle: (m, t, p) => { const a = p * Math.PI * 2; m.parts.inner.position.x += Math.sin(a) * 3; m.parts.inner.position.z += (1 - Math.cos(a)) * 3 * 0.5; m.parts.inner.rotation.y = a; walk(m, t * 2.5, 1); },
  yawnRoar: (m, t, p) => { rx(m, 'jaw', 0.9 * env(p)); rx(m, 'head', -0.35 * env(p)); rx(m, 'body', -0.05 * env(p)); },
  maneShake: (m, t, p) => { rz(m, 'head', Math.sin(t * 22) * 0.35 * env(p)); },
  stretch: (m, t, p) => { const k = env(p); rx(m, 'legFL', -1.0 * k); rx(m, 'legFR', -1.0 * k); rx(m, 'body', 0.25 * k); lift(m, -0.15 * k); rx(m, 'jaw', 0.6 * k); },
  roar: (m, t, p) => { rx(m, 'jaw', 0.8 * env(p)); rx(m, 'head', -0.3 * env(p)); rx(m, 'body', -0.1 * env(p)); },
  backflip: (m, t, p) => { m.parts.inner.rotation.x = -p * Math.PI * 2; lift(m, env(p) * 1.0); },
  clapJump: (m, t, p) => { const k = Math.abs(Math.sin(t * 8)); lift(m, k * 0.5 * env(p)); rz(m, 'armL', -2.6 * env(p) + Math.sin(t * 16) * 0.3); rz(m, 'armR', 2.6 * env(p) - Math.sin(t * 16) * 0.3); },
  flyCircle: (m, t, p) => { const a = p * Math.PI * 2; m.parts.inner.position.x += Math.sin(a) * 3; m.parts.inner.position.z += (1 - Math.cos(a)) * 1.5; lift(m, 1.5 * env(p)); m.parts.inner.rotation.y = a; flap(m, t, 18); },
  bobDance: (m, t, p) => { rx(m, 'head', Math.sin(t * 12) * 0.4 * env(p)); lift(m, Math.abs(Math.sin(t * 6)) * 0.12); ry(m, 'body', Math.sin(t * 6) * 0.4 * env(p)); },
  snap: (m, t, p) => { const k = Math.max(0, Math.sin(p * Math.PI * 3)); rx(m, 'head', -0.7 * k); },
  tailSwish: (m, t, p) => { ry(m, 'tail', Math.sin(t * 9) * 0.6 * env(p)); ry(m, 'tail2', Math.sin(t * 9 - 0.8) * 0.6 * env(p)); },
  submergeBubbles: (m, t, p, fx) => {
    lift(m, -1.2 * env(p));
    if (fx && p > 0.3 && p < 0.7 && Math.floor(t * 8) !== Math.floor((t - 1 / 60) * 8)) {
      const pos = new THREE.Vector3();
      m.group.getWorldPosition(pos);
      fx.spawnBubbles(pos);
    }
  },
  yawn: (m, t, p) => { rx(m, 'head', -0.45 * env(p)); rx(m, 'jaw', 0.5 * env(p)); },
  flockFly: (m, t, p) => { lift(m, 3 * env(p)); m.parts.inner.position.z += Math.sin(p * Math.PI * 2) * 2; flap(m, t, 14); rx(m, 'legBL', 1.2 * env(p)); rx(m, 'legBR', 1.2 * env(p)); },
  oneLeg: (m, t, p) => { rx(m, 'legBL', -1.6 * env(p)); rz(m, 'neck', Math.sin(t * 2) * 0.2 * env(p)); },
  // 경적: 얼룩말 나란히 달리기(위치는 모델 로직이 이동)
  runAlongside: (m, t) => { walk(m, t * 3, 1); },
};

function flap(m, t, speed, k = 1) {
  rz(m, 'wingL', -Math.abs(Math.sin(t * speed)) * 1.2 * k);
  rz(m, 'wingR', Math.abs(Math.sin(t * speed)) * 1.2 * k);
}

function walk(m, phase, k) {
  const s = Math.sin(phase * 6) * 0.5 * k;
  rx(m, 'legFL', s); rx(m, 'legBR', s); rx(m, 'legFR', -s); rx(m, 'legBL', -s);
  rz(m, 'armL', s * 0.6); rz(m, 'armR', s * 0.6);
  ry(m, 'tail', Math.sin(phase * 3) * 0.2 * k);
}

// animal: 모델 상태(state/action/actionT). time: 경과 시간(s). fx: {spawnWater(pos,dir), spawnBubbles(pos)}
export function animateAnimal(model, animal, time, dt, fx) {
  resetPose(model);
  const inner = model.parts.inner;
  inner.position.set(0, 0, 0);
  inner.rotation.set(0, 0, 0);
  const sp = SPECIES[animal.species];

  // 이동 감지 → 걷기
  let moving = 0;
  if (model._px != null && dt > 0) moving = Math.hypot(animal.x - model._px, animal.z - model._pz) / dt;
  model._px = animal.x;
  model._pz = animal.z;
  model._walk += dt * Math.min(4, moving) * 1.2;

  // 기본 숨쉬기/새 날갯짓
  lift(model, Math.sin(time * 2 + animal.uid) * 0.02);
  if (sp.flies && animal.state !== 'riding') flap(model, time + animal.uid, 3, 0.3);

  if (animal.state === 'riding') {
    if (animal.species === 'monkey') { rx(model, 'legBL', -1.4); rx(model, 'legBR', -1.4); lift(model, -0.2); rz(model, 'armL', -2.4 + Math.sin(time * 5) * 0.4); }
    else if (animal.species === 'parrot') { lift(model, -2.15); rx(model, 'head', Math.sin(time * 3) * 0.2); }
    else if (animal.species === 'flamingo') { lift(model, -0.25); rz(model, 'neck', Math.sin(time * 1.5) * 0.15); }
    return;
  }

  if (moving > 0.2) walk(model, model._walk, 1);

  const act = (animal.state === 'react' || animal.state === 'action') ? animal.action : null;
  if (act !== model._act) { model._act = act; model._t = 0; }
  if (!act) return;
  model._t += dt;
  const fn = ACTIONS[act];
  if (!fn) {
    if (!warned.has(act)) { console.warn('[jungle] 애니메이션 없음:', act); warned.add(act); }
    return;
  }
  const dur = sp.actions.find((a) => a.name === act)?.dur ?? (act === 'runAlongside' ? 4 : act === 'flyUp' ? 2.5 : 1.6);
  fn(model, model._t, model._t / dur, fx);
}

export const ANIMATED_ACTIONS = Object.keys(ACTIONS);
