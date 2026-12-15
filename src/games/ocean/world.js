// 바닷속 렌더링 — 해저 지형(깊이별 색)·산호·해초(흔들림)·바위·아치·수면·빛줄기·떠다니는 입자·깊이별 물빛.
// 성능: 그림자 없음, 산호·해초·바위는 인스턴싱.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD_SIZE, GRID, SURFACE_Y } from './seabed.js';
import { ambienceAt } from './ambience.js';
import { mulberry32 } from '../jungle/island.js';

const SAND = '#f2e3b3';
const MID = '#8aa0a8';
const DEEP = '#2b3442';
const ROCK = '#6b6f78';
const BOMMIE = '#a08a7e'; // 산호 언덕 바위: 따뜻한 석회암 빛
const RAY_COUNT = 10;
const SNOW = 700;
const SNOW_BOX = 40;

export function buildWorld(sea, renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5fd3f0');
  scene.fog = new THREE.FogExp2('#5fd3f0', 0.012);
  const rng = mulberry32((sea.seed * 17 + 3) >>> 0);
  const disposables = [];

  scene.add(buildTerrain(sea));
  const surface = buildSurface(disposables);
  scene.add(surface.mesh);
  const corals = buildCorals(sea, rng);
  for (const m of corals.meshes) scene.add(m);
  const kelp = buildKelp(sea, rng);
  scene.add(kelp.mesh);
  scene.add(buildRocks(sea, rng));
  const rays = buildRays();
  scene.add(rays.group);
  const snow = buildSnow(rng);
  scene.add(snow.points);
  const vortices = buildVortices(sea);
  scene.add(vortices.group);

  const hemi = new THREE.HemisphereLight('#bfefff', '#2a4a5a', 1.6);
  const sun = new THREE.DirectionalLight('#fffbe8', 2);
  sun.position.set(30, 100, 20);
  scene.add(hemi, sun);
  renderer.shadowMap.enabled = false;

  let time = 0;
  const col = new THREE.Color();
  // camPos: 카메라 위치, light: 잠수함 라이트 켜짐
  function update(camPos, dt = 0, light = false) {
    time += dt;
    const a = ambienceAt(SURFACE_Y - camPos.y);
    col.setRGB(a.fog[0], a.fog[1], a.fog[2], THREE.SRGBColorSpace);
    scene.fog.color.copy(col);
    scene.background.copy(col);
    scene.fog.density = a.fogDensity * (light ? 0.75 : 1);
    hemi.intensity = 0.15 + a.ambient * 1.5;
    sun.intensity = a.sun * 2;
    surface.map.offset.set(time * 0.01, time * 0.013);
    kelp.uTime.value = time;
    corals.uTime.value = time;
    rays.update(camPos, a.rays, time);
    snow.update(camPos, dt);
    vortices.update(time);
  }
  update(sea.spawn);

  function dispose() {
    for (const d of disposables) d.dispose();
  }
  return { scene, update, dispose };
}

function buildTerrain(sea) {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID - 1, GRID - 1);
  geo.rotateX(-Math.PI / 2); // 정점 j*GRID+i → x=-200+2i, z=-200+2j (seabed 격자와 동일)
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), sand = new THREE.Color(SAND), mid = new THREE.Color(MID), deep = new THREE.Color(DEEP), rock = new THREE.Color(ROCK);
  const H = sea.heights;
  for (let k = 0; k < pos.count; k++) {
    const h = H[k];
    pos.setY(k, h);
    if (h > -12) c.copy(sand);
    else if (h > -30) c.copy(sand).lerp(mid, (-12 - h) / 18);
    else c.copy(mid).lerp(deep, Math.min(1, (-30 - h) / 30));
    const i = k % GRID, j = (k - i) / GRID;
    if (i > 0 && j > 0 && i < GRID - 1 && j < GRID - 1) {
      const g = Math.hypot(H[k + 1] - H[k - 1], H[k + GRID] - H[k - GRID]) / 4;
      if (g > 0.8) c.lerp(rock, Math.min(0.8, (g - 0.8) / 0.8));
    }
    // 아주 약간의 얼룩
    const n = Math.sin(i * 1.7 + j * 0.9) * Math.cos(j * 1.3 - i * 0.4) * 0.04;
    colors[k * 3] = c.r + n; colors[k * 3 + 1] = c.g + n; colors[k * 3 + 2] = c.b + n;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }));
}

// 아래에서 올려다본 수면: 일렁이는 밝은 무늬
function buildSurface(disposables) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#7fe0f5';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 3;
  const r = mulberry32(5);
  for (let n = 0; n < 40; n++) {
    g.beginPath();
    const x = r() * 256, y = r() * 256, s = 20 + r() * 40;
    g.ellipse(x, y, s, s * 0.6, r() * 3, 0, Math.PI * 2);
    g.stroke();
  }
  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(30, 30);
  map.colorSpace = THREE.SRGBColorSpace;
  disposables.push(map);
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 1.5, WORLD_SIZE * 1.5).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, opacity: 0.9 }));
  mesh.position.y = SURFACE_Y;
  return { mesh, map };
}

function coralGeometries() {
  const brain = new THREE.SphereGeometry(0.6, 10, 8).scale(1, 0.65, 1).translate(0, 0.3, 0);
  const branch = mergeGeometries([0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * Math.PI * 2;
    return new THREE.ConeGeometry(0.12, 1.2, 5).rotateZ(i === 0 ? 0 : 0.5).rotateY(a).translate(Math.sin(a) * (i ? 0.25 : 0), 0.6, Math.cos(a) * (i ? 0.25 : 0));
  }));
  const tube = mergeGeometries([[0, 0, 1], [0.3, 0.1, 0.7], [-0.25, -0.2, 0.8]].map(([x, z, h]) => new THREE.CylinderGeometry(0.14, 0.12, h, 7, 1, true).translate(x, h / 2, z)));
  const fan = new THREE.CircleGeometry(0.8, 12, 0, Math.PI).translate(0, 0.05, 0);
  const table = mergeGeometries([new THREE.CylinderGeometry(0.1, 0.15, 0.5, 6).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.8, 0.7, 0.12, 10).translate(0, 0.55, 0)]);
  // 말미잘: 둥근 몸통 + 둘레로 퍼진 촉수 두 겹
  const anemone = mergeGeometries([
    new THREE.CylinderGeometry(0.25, 0.3, 0.25, 10).translate(0, 0.12, 0),
    ...Array.from({ length: 16 }, (_, i) => {
      const inner = i % 2, a = (i / 16) * Math.PI * 2, r = inner ? 0.1 : 0.2;
      return new THREE.CylinderGeometry(0.03, 0.05, 0.6, 4).translate(0, 0.3, 0).rotateZ(inner ? 0.25 : 0.6).rotateY(a).translate(Math.sin(a) * r, 0.22, Math.cos(a) * r);
    }),
  ]);
  // 사슴뿔: 줄기 3개가 비스듬히 뻗고 끝에서 두 갈래
  const seg = (o, tilt, rotY, len, r) => {
    const geo = new THREE.CylinderGeometry(r * 0.6, r, len, 5).translate(0, len / 2, 0).rotateZ(tilt).rotateY(rotY).translate(o[0], o[1], o[2]);
    const end = [o[0] - len * Math.sin(tilt) * Math.cos(rotY), o[1] + len * Math.cos(tilt), o[2] + len * Math.sin(tilt) * Math.sin(rotY)];
    return { geo, end };
  };
  const stag = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const main = seg([0, 0, 0], 0.45, a, 0.8, 0.09);
    stag.push(main.geo, seg(main.end, 0.2, a + 0.6, 0.45, 0.06).geo, seg(main.end, 0.7, a - 0.5, 0.4, 0.06).geo);
  }
  const staghorn = mergeGeometries(stag);
  // 통 해면: 위가 넓은 속 빈 통
  const barrel = new THREE.CylinderGeometry(0.42, 0.28, 1.1, 10, 1, true).translate(0, 0.55, 0);
  return [brain, branch, tube, fan, table, anemone, staghorn, barrel];
}

// 종류별 물결 흔들림 세기(로컬 높이² 비례): 부채는 살짝, 말미잘 촉수는 크게
const CORAL_SWAY = [0, 0, 0, 0.12, 0, 0.45, 0, 0];
const CORAL_DOUBLE = [3, 7]; // 얇은 면이라 양면 렌더
const CORAL_GLOW = 0.28; // 자기 색으로 살짝 빛남(물빛에 묻히지 않게)

function buildCorals(sea, rng) {
  const geos = coralGeometries();
  const meshes = [];
  const uTime = { value: 0 };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  geos.forEach((geo, kind) => {
    const list = sea.corals.filter((k) => k.kind === kind);
    if (!list.length) { geo.dispose(); return; }
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: CORAL_DOUBLE.includes(kind) ? THREE.DoubleSide : THREE.FrontSide });
    const sway = CORAL_SWAY[kind];
    mat.onBeforeCompile = (sh) => {
      if (sway) {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n  float ph = instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3;\n  float yy = position.y * position.y;\n  transformed.x += sin(uTime * 1.6 + ph) * ${sway.toFixed(2)} * yy;\n  transformed.z += cos(uTime * 1.3 + ph) * ${(sway * 0.7).toFixed(2)} * yy;`,
        );
      }
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${CORAL_GLOW.toFixed(2)};`,
      );
    };
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((k, i) => {
      e.set(0, rng() * Math.PI * 2, 0);
      q.setFromEuler(e);
      m4.compose(p.set(k.x, k.y - 0.05, k.z), q, s.setScalar(k.scale));
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, c.setHSL(k.hue, 0.85 + rng() * 0.15, 0.52 + rng() * 0.12));
    });
    if (sway) mesh.frustumCulled = false; // 흔들림으로 경계가 바뀜
    meshes.push(mesh);
  });
  return { meshes, uTime };
}

function buildKelp(sea, rng) {
  const geo = new THREE.BoxGeometry(0.25, 1, 0.06, 1, 6, 1).translate(0, 0.5, 0);
  const uTime = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: '#3f9a4a', roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  float ph = instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;\n  transformed.x += sin(uTime * 1.2 + ph) * 0.35 * position.y * position.y;\n  transformed.z += cos(uTime * 0.9 + ph) * 0.2 * position.y * position.y;',
    );
  };
  const mesh = new THREE.InstancedMesh(geo, mat, sea.kelp.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  sea.kelp.forEach((k, i) => {
    q.setFromEuler(e.set(0, rng() * Math.PI, 0));
    m4.compose(p.set(k.x, k.y - 0.1, k.z), q, s.set(1, k.height, 1));
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, c.setHSL(0.3 + rng() * 0.08, 0.55, 0.32 + rng() * 0.1));
  });
  mesh.frustumCulled = false; // 흔들림으로 경계가 바뀜
  return { mesh, uTime };
}

// 바위 + 아치 + 산호 언덕(구 장애물들을 거친 돌로)
function buildRocks(sea, rng) {
  const bommie = new Set(sea.bommies.flatMap((b) => b.spheres));
  const all = [...sea.rocks, ...sea.arches.flatMap((a) => a.spheres), ...bommie];
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.85 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.25;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), all.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  all.forEach((r, i) => {
    q.setFromEuler(e.set(rng() * 3, rng() * 3, rng() * 3));
    m4.compose(p.set(r.x, r.y, r.z), q, s.setScalar(r.r * 1.05));
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, c.set(bommie.has(r) ? BOMMIE : ROCK).offsetHSL(0, 0, (rng() - 0.5) * 0.12));
  });
  return mesh;
}

// 수면에서 내려오는 빛줄기(얕은 곳에서만 보임)
function buildRays() {
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(1.2, 3.5, 30, 8, 1, true).translate(0, -15, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const list = [];
  for (let i = 0; i < RAY_COUNT; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.userData = { ox: (Math.random() - 0.5) * 60, oz: (Math.random() - 0.5) * 60, ph: Math.random() * 6 };
    m.rotation.z = 0.2;
    group.add(m);
    list.push(m);
  }
  return {
    group,
    update(cam, strength, time) {
      group.visible = strength > 0.02;
      mat.opacity = 0.035 * strength;
      for (const m of list) {
        const u = m.userData;
        m.position.set(Math.round(cam.x / 60) * 60 + u.ox, SURFACE_Y, Math.round(cam.z / 60) * 60 + u.oz);
        m.scale.x = m.scale.z = 0.8 + 0.3 * Math.sin(time * 0.5 + u.ph);
      }
    },
  };
}

// 소용돌이: 빙빙 도는 반투명 나선 리본 3겹 + 위로 오르는 거품
function buildVortices(sea) {
  const group = new THREE.Group();
  const H = 8;
  const ribbons = [0, 1, 2].map((i) => {
    const pts = [];
    for (let k = 0; k <= 60; k++) {
      const t = k / 60, a = t * Math.PI * 6 + (i * Math.PI * 2) / 3, r = 1 + t * 3.5;
      pts.push(new THREE.Vector3(Math.sin(a) * r, -H / 2 + t * H, Math.cos(a) * r));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.18, 6, false);
  });
  const mat = new THREE.MeshBasicMaterial({ color: '#c8f4ff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  const BUB = 40;
  const bubGeo = new THREE.SphereGeometry(0.12, 6, 4);
  const bubMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 });
  const spins = [];
  const bubbles = [];
  for (const v of sea.vortices) {
    const g = new THREE.Group();
    g.position.set(v.x, v.y, v.z);
    const spin = new THREE.Group();
    for (const geo of ribbons) spin.add(new THREE.Mesh(geo, mat));
    g.add(spin);
    const bm = new THREE.InstancedMesh(bubGeo, bubMat, BUB);
    g.add(bm);
    group.add(g);
    spins.push(spin);
    bubbles.push({ mesh: bm, seeds: Array.from({ length: BUB }, (_, i) => [((i * 0.618) % 1) * Math.PI * 2, (i * 0.37) % 1, 0.5 + ((i * 0.71) % 1) * 3]) });
  }
  const m4 = new THREE.Matrix4();
  return {
    group,
    update(time) {
      for (const s of spins) s.rotation.y = -time * 2.2;
      for (const b of bubbles) {
        for (let i = 0; i < b.seeds.length; i++) {
          const sd = b.seeds[i], a = sd[0], ph = sd[1], r = sd[2];
          const t = (ph + time * 0.25) % 1;
          const ang = a + time * 2;
          m4.makeTranslation(Math.sin(ang) * r * (1 - t * 0.5), -H / 2 + t * H, Math.cos(ang) * r * (1 - t * 0.5));
          b.mesh.setMatrixAt(i, m4);
        }
        b.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// 카메라 주변 떠다니는 작은 입자(바다 눈)
function buildSnow(rng) {
  const base = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW * 3; i++) base[i] = rng() * SNOW_BOX;
  const pos = new Float32Array(SNOW * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#e6f6ff', size: 0.08, transparent: true, opacity: 0.6, depthWrite: false }));
  points.frustumCulled = false;
  let drift = 0;
  const wrap = (v, c) => c - SNOW_BOX / 2 + ((((v - c + SNOW_BOX / 2) % SNOW_BOX) + SNOW_BOX) % SNOW_BOX);
  return {
    points,
    update(cam, dt) {
      drift += dt * 0.15;
      // 입자는 세계에 고정된 채 천천히 가라앉고, 카메라 둘레 상자 안으로 감싸 돌린다
      for (let i = 0; i < SNOW; i++) {
        pos[i * 3] = wrap(base[i * 3], cam.x);
        pos[i * 3 + 1] = Math.min(SURFACE_Y - 0.2, wrap(base[i * 3 + 1] - drift, cam.y));
        pos[i * 3 + 2] = wrap(base[i * 3 + 2], cam.z);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
