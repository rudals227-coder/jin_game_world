// 수중생물 11종 3D 모델 — 블록 느낌(각진 박스·평면 셰이딩)으로 만든 바다 친구들과 헤엄·톡 행동 애니메이션.
// 구조: group(위치·yaw, index가 설정) → inner(행동용 오프셋·회전) → 부위(parts). 앞 = +z.
import * as THREE from 'three';
import { ACT_TIME } from '../creatures.js';

// 같은 색 재질·같은 크기 상자는 모듈 전체에서 공유(생물 수백 개라 GPU 상태 전환·메모리 절약).
// 정리는 unmount의 disposeScene이 맡고, 다음 mount를 위해 disposeCreatureCache로 캐시를 비운다.
const matCache = new Map(), geoCache = new Map();
const mat = (color) => {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true }));
  return matCache.get(color);
};
const boxGeo = (w, h, d) => {
  const k = w + ',' + h + ',' + d;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
};
export function disposeCreatureCache() {
  for (const m of matCache.values()) m.dispose();
  for (const g of geoCache.values()) g.dispose();
  matCache.clear();
  geoCache.clear();
}
const box = (w, h, d, m, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(boxGeo(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
};
// 부위 피벗: 그룹을 만들어 위치시키고 안에 메시를 넣음
const pivot = (parent, x, y, z, ...children) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(...children);
  parent.add(g);
  return g;
};

const BUILD = {
  fish() {
    const inner = new THREE.Group();
    const colors = ['#ff8a1c', '#ffd23f', '#3fa7ff', '#ff5d8f'];
    const fishes = [];
    for (let i = 0; i < 12; i++) {
      const f = new THREE.Group();
      const c = colors[i % colors.length];
      f.add(box(0.12, 0.22, 0.34, mat(c)), box(0.13, 0.23, 0.05, mat('#ffffff'), 0, 0, 0.04));
      const tail = pivot(f, 0, 0, -0.17, box(0.04, 0.18, 0.14, mat(c), 0, 0, -0.07));
      const a = i * 2.4, r = 0.6 + (i % 4) * 0.45;
      f.userData = { ox: Math.sin(a) * r, oy: ((i * 0.37) % 1 - 0.5) * 1.6, oz: Math.cos(a) * r, ph: i * 0.9, tail };
      f.position.set(f.userData.ox, f.userData.oy, f.userData.oz);
      inner.add(f);
      fishes.push(f);
    }
    return { inner, parts: { fishes }, hit: 2.2 };
  },
  turtle() {
    const inner = new THREE.Group();
    const shell = box(1.0, 0.35, 1.2, mat('#5b8a3c'), 0, 0.1, 0);
    shell.add(box(0.8, 0.15, 1.0, mat('#7aa64f'), 0, 0.22, 0));
    const skin = mat('#9bc47a');
    inner.add(shell, box(0.9, 0.12, 1.1, mat('#e2d39a'), 0, -0.12, 0));
    const head = pivot(inner, 0, 0.05, 0.6, box(0.3, 0.26, 0.35, skin, 0, 0, 0.15));
    const fl = [[-0.5, 0.35], [0.5, 0.35], [-0.45, -0.4], [0.45, -0.4]].map(([x, z]) => pivot(inner, x, 0, z, box(0.5, 0.06, 0.25, skin, x > 0 ? 0.25 : -0.25, 0, 0)));
    return { inner, parts: { head, fl }, hit: 1.2 };
  },
  dolphin() {
    const inner = new THREE.Group();
    const m = mat('#7f9db8'), belly = mat('#dfe8ee');
    inner.add(box(0.6, 0.6, 1.8, m), box(0.5, 0.25, 1.5, belly, 0, -0.22, 0.05), box(0.25, 0.2, 0.45, m, 0, -0.1, 1.1), box(0.08, 0.45, 0.4, m, 0, 0.45, -0.1));
    const tail = pivot(inner, 0, 0, -0.9, box(0.35, 0.35, 0.7, m, 0, 0, -0.3), box(0.9, 0.06, 0.3, m, 0, 0, -0.7));
    const fins = [-1, 1].map((s) => pivot(inner, s * 0.3, -0.15, 0.3, box(0.45, 0.05, 0.25, m, s * 0.22, 0, 0)));
    return { inner, parts: { tail, fins }, hit: 1.6 };
  },
  crab() {
    const inner = new THREE.Group();
    const red = mat('#e4472f');
    inner.add(box(0.5, 0.18, 0.35, red, 0, 0.14, 0), box(0.06, 0.12, 0.06, mat('#111111'), -0.1, 0.28, 0.15), box(0.06, 0.12, 0.06, mat('#111111'), 0.1, 0.28, 0.15));
    const arms = [-1, 1].map((s) => pivot(inner, s * 0.22, 0.15, 0.15, box(0.06, 0.06, 0.2, red, 0, 0, 0.1), box(0.14, 0.12, 0.14, red, 0, 0.02, 0.24)));
    const legs = [];
    for (const s of [-1, 1]) for (const z of [-0.1, 0, 0.1]) legs.push(pivot(inner, s * 0.25, 0.12, z, box(0.22, 0.04, 0.04, red, s * 0.1, -0.06, 0)));
    return { inner, parts: { arms, legs }, hit: 0.9 };
  },
  seahorse() {
    const inner = new THREE.Group();
    const m = mat('#ffb63c');
    inner.add(box(0.16, 0.3, 0.18, m, 0, 0.1, 0), box(0.14, 0.14, 0.16, m, 0, 0.32, 0.04), box(0.06, 0.05, 0.16, m, 0, 0.32, 0.17), box(0.03, 0.12, 0.1, mat('#ff7b3a'), 0, 0.12, -0.12));
    const tail = pivot(inner, 0, -0.05, -0.02, box(0.1, 0.16, 0.1, m, 0, -0.08, 0));
    const tail2 = pivot(tail, 0, -0.16, 0, box(0.07, 0.12, 0.07, m, 0, -0.06, 0));
    inner.scale.setScalar(1.6);
    return { inner, parts: { tail, tail2 }, hit: 0.9 };
  },
  octopus() {
    const inner = new THREE.Group();
    const m = mat('#b05cd6');
    const head = box(0.7, 0.7, 0.7, m, 0, 0.6, 0);
    head.add(box(0.12, 0.12, 0.05, mat('#ffffff'), -0.17, 0.05, 0.36), box(0.12, 0.12, 0.05, mat('#ffffff'), 0.17, 0.05, 0.36));
    inner.add(head);
    const legs = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const leg = pivot(inner, Math.sin(a) * 0.25, 0.25, Math.cos(a) * 0.25, box(0.1, 0.08, 0.6, m, 0, 0, 0.3));
      leg.rotation.y = a;
      legs.push(leg);
    }
    const ink = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#111522', transparent: true, opacity: 0, depthWrite: false }));
    ink.position.set(0, 0.5, -0.5);
    inner.add(ink);
    return { inner, parts: { head, legs, ink }, hit: 1.2 };
  },
  ray() {
    const inner = new THREE.Group();
    const m = mat('#5d7b9a'), belly = mat('#e8eef2');
    inner.add(box(0.7, 0.14, 1.3, m), box(0.6, 0.05, 1.1, belly, 0, -0.08, 0));
    const wings = [-1, 1].map((s) => pivot(inner, s * 0.35, 0, 0, box(1.0, 0.08, 0.9, m, s * 0.5, 0, -0.05)));
    inner.add(box(0.06, 0.06, 1.4, m, 0, 0, -1.3));
    return { inner, parts: { wings }, hit: 1.6 };
  },
  shark() {
    const inner = new THREE.Group();
    const m = mat('#8a99a6'), belly = mat('#f2f4f5');
    inner.add(box(0.7, 0.7, 2.4, m), box(0.6, 0.25, 2.0, belly, 0, -0.27, 0.1), box(0.55, 0.45, 0.5, m, 0, -0.05, 1.4), box(0.08, 0.7, 0.6, m, 0, 0.6, 0.1));
    inner.add(box(0.07, 0.07, 0.04, mat('#111111'), -0.25, 0.05, 1.55), box(0.07, 0.07, 0.04, mat('#111111'), 0.25, 0.05, 1.55));
    const tail = pivot(inner, 0, 0, -1.2, box(0.4, 0.4, 0.8, m, 0, 0, -0.4), box(0.08, 1.0, 0.35, m, 0, 0.15, -0.9));
    const fins = [-1, 1].map((s) => pivot(inner, s * 0.35, -0.25, 0.5, box(0.6, 0.06, 0.35, m, s * 0.3, 0, 0)));
    return { inner, parts: { tail, fins }, hit: 2 };
  },
  jelly() {
    const inner = new THREE.Group();
    const bellMat = new THREE.MeshStandardMaterial({ color: '#ff9ad5', emissive: '#ff6fc2', emissiveIntensity: 0.9, transparent: true, opacity: 0.75, roughness: 0.2 });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), bellMat);
    inner.add(bell);
    const tm = new THREE.MeshStandardMaterial({ color: '#ffc4e8', emissive: '#ff8fd0', emissiveIntensity: 0.6, transparent: true, opacity: 0.7 });
    const tentacles = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      tentacles.push(pivot(inner, Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25, box(0.04, 0.9, 0.04, tm, 0, -0.45, 0)));
    }
    return { inner, parts: { bell, tentacles, bellMat }, hit: 1 };
  },
  angler() {
    const inner = new THREE.Group();
    const m = mat('#3b3550');
    inner.add(box(0.8, 0.7, 0.9, m), box(0.1, 0.4, 0.3, m, 0, 0, -0.6));
    const jaw = pivot(inner, 0, -0.2, 0.35, box(0.75, 0.2, 0.5, m, 0, -0.05, 0.2));
    for (let i = -2; i <= 2; i++) jaw.add(box(0.05, 0.12, 0.05, mat('#f4f4f4'), i * 0.14, 0.1, 0.42));
    const lureMat = new THREE.MeshStandardMaterial({ color: '#fff7a8', emissive: '#ffe95c', emissiveIntensity: 2 });
    const stalk = pivot(inner, 0, 0.35, 0.3, box(0.04, 0.5, 0.04, m, 0, 0.25, 0.1));
    const lure = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lureMat);
    lure.position.set(0, 0.5, 0.35);
    stalk.add(lure);
    // 등불 둘레 빛무리(가산 혼합). PointLight는 개체가 보였다 숨었다 할 때 셰이더를 다시 컴파일시켜 쓰지 않음
    const haloMat = new THREE.MeshBasicMaterial({ color: '#ffe95c', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), haloMat);
    halo.position.copy(lure.position);
    stalk.add(halo);
    return { inner, parts: { jaw, lureMat, haloMat }, hit: 1.2 };
  },
  whale() {
    const inner = new THREE.Group();
    const m = mat('#3e5a78'), belly = mat('#c9d3dc');
    inner.add(box(3, 3, 9, m), box(2.6, 1.0, 8, belly, 0, -1.3, 0.5), box(2.6, 2.4, 2.5, m, 0, -0.2, 5.4));
    inner.add(box(0.2, 0.2, 0.1, mat('#111111'), -1.3, 0, 5.5), box(0.2, 0.2, 0.1, mat('#111111'), 1.3, 0, 5.5));
    const tail = pivot(inner, 0, 0.2, -4.5, box(1.6, 1.6, 3.2, m, 0, 0, -1.6), box(5, 0.3, 1.4, m, 0, 0, -3.4));
    const fins = [-1, 1].map((s) => pivot(inner, s * 1.5, -0.8, 2, box(2.6, 0.2, 1, m, s * 1.3, 0, 0)));
    return { inner, parts: { tail, fins }, hit: 6 };
  },
};

export function buildCreature(speciesId) {
  const { inner, parts, hit } = BUILD[speciesId]();
  const group = new THREE.Group();
  group.add(inner);
  return { group, inner, parts, hitRadius: hit, species: speciesId };
}

const env = (p) => Math.sin(Math.PI * Math.min(1, Math.max(0, p)));

// c: 순수 모델 생물(위치·상태). group 위치/yaw는 index가 설정.
export function animateCreature(model, c, time) {
  const { inner, parts } = model;
  const act = c.state === 'act' ? c.action : null;
  const p = act ? c.t / ACT_TIME : 0;
  const e = env(p);
  const ph = c.uid * 1.7;
  inner.position.set(0, 0, 0);
  inner.rotation.set(0, 0, 0);

  switch (c.species) {
    case 'fish':
      for (const f of parts.fishes) {
        const u = f.userData, k = 1 + (act === 'scatter' ? 2.5 * e : 0);
        f.position.set(u.ox * k + Math.sin(time * 1.3 + u.ph) * 0.15, u.oy * k + Math.sin(time * 2 + u.ph) * 0.1, u.oz * k);
        u.tail.rotation.y = Math.sin(time * 14 + u.ph) * 0.5;
      }
      break;
    case 'turtle': {
      const hide = act === 'hide' ? e : 0;
      parts.head.scale.setScalar(1 - 0.8 * hide);
      parts.fl.forEach((f, i) => { f.rotation.z = Math.sin(time * 2 + i) * 0.35 * (1 - hide); f.scale.setScalar(1 - 0.7 * hide); });
      inner.position.y = Math.sin(time * 0.8 + ph) * 0.05;
      break;
    }
    case 'dolphin':
      parts.tail.rotation.x = Math.sin(time * 6 + ph) * 0.35;
      if (act === 'flip') { inner.rotation.x = -p * Math.PI * 2; inner.position.y = e * 1.5; }
      break;
    case 'crab': {
      const up = act === 'claws' ? e : 0;
      parts.arms.forEach((a, i) => { a.rotation.x = -1.3 * up; a.rotation.z = (i ? -1 : 1) * Math.sin(time * 20) * 0.3 * up; });
      parts.legs.forEach((l, i) => { l.rotation.x = Math.sin(time * 10 + i) * 0.35; });
      inner.rotation.y = Math.PI / 2; // 옆으로 걷기
      break;
    }
    case 'seahorse': {
      const curl = act === 'curl' ? e : 0;
      parts.tail.rotation.x = 0.3 + 0.9 * curl;
      parts.tail2.rotation.x = 0.4 + 1.4 * curl;
      inner.position.y = Math.sin(time * 1.5 + ph) * 0.08;
      break;
    }
    case 'octopus':
      parts.legs.forEach((l, i) => { l.rotation.x = Math.sin(time * 2 + i) * 0.2 + (act === 'ink' ? -0.5 * e : 0); });
      parts.ink.material.opacity = act === 'ink' ? 0.75 * (1 - p) : 0;
      parts.ink.scale.setScalar(act === 'ink' ? 0.5 + p * 3 : 0.01);
      break;
    case 'ray': {
      const flap = Math.sin(time * (act === 'soar' ? 8 : 2.5) + ph) * (act === 'soar' ? 0.7 : 0.3);
      parts.wings[0].rotation.z = -flap;
      parts.wings[1].rotation.z = flap;
      break;
    }
    case 'shark':
      parts.tail.rotation.y = Math.sin(time * 4 + ph) * 0.3;
      if (act === 'swerve') inner.rotation.y = Math.sin(p * Math.PI * 2) * 0.8;
      break;
    case 'jelly': {
      const pulse = Math.sin(time * 2 + ph);
      parts.bell.scale.set(1 + pulse * 0.08, 1 - pulse * 0.12, 1 + pulse * 0.08);
      parts.tentacles.forEach((t, i) => { t.rotation.x = Math.sin(time * 1.5 + i) * 0.25; });
      parts.bellMat.emissiveIntensity = 0.9 + (act === 'glow' ? 2.5 * e : 0);
      inner.position.y = pulse * 0.15;
      break;
    }
    case 'angler':
      parts.jaw.rotation.x = act === 'chomp' ? 0.9 * e : 0.1;
      parts.lureMat.emissiveIntensity = 1.2 + Math.max(0, Math.sin(time * 3 + ph)) * 1.5;
      parts.haloMat.opacity = 0.15 + (parts.lureMat.emissiveIntensity - 1.2) * 0.2;
      break;
    case 'whale':
      parts.tail.rotation.x = Math.sin(time * 1.2 + ph) * 0.18 + (act === 'sing' ? Math.sin(p * Math.PI * 2) * 0.35 : 0);
      if (act === 'sing') inner.rotation.x = -0.12 * e;
      parts.fins.forEach((f, i) => { f.rotation.z = (i ? -1 : 1) * Math.sin(time * 0.8) * 0.2; });
      break;
  }
}
