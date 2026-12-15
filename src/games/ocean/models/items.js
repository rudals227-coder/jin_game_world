// 수집품 3D 모델 — 바닥에 놓인 조개·불가사리·보물상자 등. 기본 도형 조합(공유 geometry/material).
// 집게 대상은 노란 빛 구슬로 강조(대상=밝게 깜빡, 힌트=희미하게). 스스로 빛나는 것(glow)은 emissive.
import * as THREE from 'three';
import { PICKUPS } from '../collection.js';

const VIEW_DIST = 90;

function makeKit() {
  const geos = [], mats = [];
  const G = (g) => (geos.push(g), g);
  const M = (opts) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, ...opts }); mats.push(m); return m; };
  const mat = {
    shell: M({ color: '#ffd6c9' }), clamShell: M({ color: '#5d6d8a' }), pearl: M({ color: '#fbf7ee', roughness: 0.15, emissive: '#ffffff', emissiveIntensity: 0.15 }),
    starfish: M({ color: '#ff7b3a' }), conch: M({ color: '#e9c48f' }), pebble: M({ color: '#5bc0c8' }),
    coral: M({ color: '#ff4f6d' }), seaglass: M({ color: '#7ff0b8', transparent: true, opacity: 0.75, roughness: 0.1 }),
    iron: M({ color: '#4d5560', roughness: 0.8 }), bottle: M({ color: '#5fbf7f', transparent: true, opacity: 0.6, roughness: 0.1 }), paper: M({ color: '#f4ead0' }),
    wood: M({ color: '#8a5a2b', roughness: 0.9 }), gold: M({ color: '#f2c230', metalness: 0.6, roughness: 0.3 }),
    crystal: M({ color: '#b98cff', emissive: '#9b5cff', emissiveIntensity: 1.2, transparent: true, opacity: 0.9, roughness: 0.1 }),
    gem: M({ color: '#ff4fa0', emissive: '#ff4fa0', emissiveIntensity: 0.3, roughness: 0.1 }), clay: M({ color: '#c46a3a', roughness: 0.9 }),
  };
  const g = {
    dome: G(new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
    ball: G(new THREE.SphereGeometry(0.1, 10, 8)),
    arm: G(new THREE.BoxGeometry(0.1, 0.06, 0.32).translate(0, 0, 0.18)),
    cone: G(new THREE.ConeGeometry(0.16, 0.5, 9)),
    blob: G(new THREE.SphereGeometry(0.22, 10, 8)),
    twig: G(new THREE.ConeGeometry(0.06, 0.45, 6).translate(0, 0.22, 0)),
    ico: G(new THREE.IcosahedronGeometry(0.18, 0)),
    bar: G(new THREE.BoxGeometry(0.08, 0.7, 0.08).translate(0, 0.35, 0)),
    hook: G(new THREE.TorusGeometry(0.22, 0.05, 6, 12, Math.PI)),
    ring: G(new THREE.TorusGeometry(0.09, 0.03, 6, 12)),
    bottle: G(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 10).rotateZ(Math.PI / 2)),
    neck: G(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8).rotateZ(Math.PI / 2).translate(0.3, 0, 0)),
    scroll: G(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).rotateZ(Math.PI / 2)),
    box: G(new THREE.BoxGeometry(0.7, 0.4, 0.5).translate(0, 0.2, 0)),
    lid: G(new THREE.BoxGeometry(0.72, 0.16, 0.52).translate(0, 0.08, 0.26)),
    trim: G(new THREE.BoxGeometry(0.72, 0.06, 0.52)),
    oct: G(new THREE.OctahedronGeometry(0.2, 0).scale(1, 2, 1)),
    band: G(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 14, 1, true)),
    spike: G(new THREE.ConeGeometry(0.05, 0.14, 5).translate(0, 0.14, 0)),
    vase: G(new THREE.LatheGeometry([[0, 0], [0.16, 0.02], [0.24, 0.2], [0.2, 0.42], [0.09, 0.52], [0.12, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 14)),
  };
  return { g, mat, dispose() { geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose()); } };
}

// type → Group (원점 = 바닥 위 놓인 자리)
function buildOne(kit, type) {
  const { g, mat } = kit;
  const grp = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.setScalar(s);
    grp.add(mesh);
    return mesh;
  };
  switch (type) {
    case 'shell': add(g.dome, mat.shell, 0, 0, 0, 0, 0, 0, 1).scale.set(1, 0.5, 1.1); break;
    case 'clam':
      add(g.dome, mat.clamShell).scale.set(1, 0.35, 1);
      add(g.dome, mat.clamShell, 0, 0.06, -0.05, Math.PI + 0.5, 0, 0).scale.set(1, 0.35, 1);
      add(g.ball, mat.pearl, 0, 0.08, 0.05);
      break;
    case 'starfish': for (let i = 0; i < 5; i++) add(g.arm, mat.starfish, 0, 0.04, 0, 0, (i / 5) * Math.PI * 2, 0); break;
    case 'conch': add(g.cone, mat.conch, 0, 0.16, 0, Math.PI / 2 - 0.3, 0, 0); add(g.ball, mat.conch, 0, 0.12, -0.2, 0, 0, 0, 1.6); break;
    case 'pebble': add(g.blob, mat.pebble).scale.set(1, 0.55, 0.8); break;
    case 'coral': for (let i = 0; i < 4; i++) add(g.twig, mat.coral, 0, 0, 0, 0.4 * (i ? 1 : 0), (i / 4) * 6.28, 0); break;
    case 'seaglass': add(g.ico, mat.seaglass, 0, 0.1, 0).scale.set(1.2, 0.6, 1); break;
    case 'anchor':
      add(g.bar, mat.iron, 0, 0, 0, 0, 0, 1.3);
      add(g.hook, mat.iron, -0.05, 0.12, 0, 0, 0, Math.PI + 1.3);
      add(g.ring, mat.iron, 0.66, 0.16, 0, Math.PI / 2, 0, 0);
      break;
    case 'bottle': add(g.bottle, mat.bottle, 0, 0.12, 0); add(g.neck, mat.bottle, 0, 0.12, 0); add(g.scroll, mat.paper, 0, 0.12, 0); break;
    case 'chest':
      add(g.box, mat.wood);
      add(g.lid, mat.wood, 0, 0.4, -0.26);
      add(g.trim, mat.gold, 0, 0.42, 0);
      add(g.trim, mat.gold, 0, 0.05, 0);
      grp.userData.lid = grp.children[1];
      break;
    case 'crystal':
      add(g.oct, mat.crystal, 0, 0.3, 0);
      add(g.oct, mat.crystal, 0.2, 0.2, 0.05, 0, 0, -0.5, 0.7);
      add(g.oct, mat.crystal, -0.18, 0.18, -0.08, 0.3, 0, 0.5, 0.6);
      break;
    case 'crown':
      add(g.band, mat.gold, 0, 0.07, 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(g.spike, mat.gold, Math.sin(a) * 0.2, 0.1, Math.cos(a) * 0.2); }
      add(g.ball, mat.gem, 0, 0.18, 0.2, 0, 0, 0, 0.6);
      break;
    case 'vase': add(g.vase, mat.clay, 0, 0, 0, 0.25, 0, 0.3); break;
  }
  return grp;
}

export function buildItems(items) {
  const kit = makeKit();
  const group = new THREE.Group();
  const models = new Map(); // uid → Group
  const wiggles = new Map(); // uid → 남은 시간
  for (const it of items) {
    const m = buildOne(kit, it.type);
    m.position.set(it.x, it.y - 0.2, it.z);
    m.rotation.y = (it.uid * 2.39) % (Math.PI * 2);
    m.scale.setScalar(it.type === 'chest' ? 1.3 : 1.2);
    if (PICKUPS[it.type].stuck) m.rotation.x = 0.15; // 바닥에 비스듬히 박힘
    group.add(m);
    models.set(it.uid, m);
  }
  // 집게 대상 강조: 노란 빛 구슬(뒷면만, 가산 혼합)
  const glowGeo = new THREE.SphereGeometry(0.75, 16, 12);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.visible = false;
  group.add(glow);

  return {
    group,
    modelOf: (it) => models.get(it.uid),
    // target: findTarget 결과 또는 null, camPos: 먼 물건 숨김용
    update(time, dt, target, camPos) {
      for (const [uid, m] of models) {
        if (m.parent !== group) continue; // 집게에 들려 있음
        m.visible = Math.hypot(m.position.x - camPos.x, m.position.z - camPos.z) < VIEW_DIST;
        const w = wiggles.get(uid);
        if (w !== undefined) {
          const left = w - dt;
          m.rotation.z = left > 0 ? Math.sin(time * 40) * 0.15 * left * 2 : 0;
          if (left > 0) wiggles.set(uid, left); else wiggles.delete(uid);
        }
      }
      if (target) {
        const m = models.get(target.item.uid);
        glow.visible = !!m && m.parent === group;
        if (glow.visible) {
          glow.position.copy(m.position).y += 0.25;
          const pulse = 0.5 + 0.5 * Math.sin(time * 6);
          glowMat.opacity = target.hint ? 0.1 + 0.06 * pulse : 0.3 + 0.25 * pulse;
          glow.scale.setScalar(target.item.type === 'chest' ? 1.4 : 1);
        }
      } else glow.visible = false;
    },
    wiggle(it) { wiggles.set(it.uid, 0.5); },
    remove(it) {
      const m = models.get(it.uid);
      if (!m) return;
      m.removeFromParent();
      models.delete(it.uid);
    },
    dispose() { kit.dispose(); glowGeo.dispose(); glowMat.dispose(); },
  };
}
