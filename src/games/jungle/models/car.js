// 진이 블록 차 3D 모델 — carBricks 데이터 → three 메시. 바퀴 회전·서스펜션·자세 갱신.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STUD, PLATE, CAR_BRICKS, WHEELS, WHEEL, RACK, RIDE_ANCHORS, ORIGIN_Z } from '../carBricks.js';
import { buildBrickGroup, brickMaterial } from './brick.js';

export function buildCar() {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const body = new THREE.Group();
  group.add(body);
  const offset = { x: 0, y: 0, z: -ORIGIN_Z * STUD };
  body.add(buildBrickGroup(CAR_BRICKS, offset));
  body.add(buildRack(offset));

  // 차축
  const axleGeo = new THREE.CylinderGeometry(0.035, 0.035, 10.4 * STUD, 8);
  axleGeo.rotateZ(Math.PI / 2);
  for (const z of [...new Set(WHEELS.map((w) => w.z))]) {
    const axle = new THREE.Mesh(axleGeo, brickMaterial('darkGray'));
    axle.position.set(0, WHEEL.radius * PLATE, (z - ORIGIN_Z) * STUD);
    group.add(axle);
  }

  const wheels = WHEELS.map((w) => {
    const holder = new THREE.Group();
    holder.position.set(w.x * STUD, WHEEL.radius * PLATE, (w.z - ORIGIN_Z) * STUD);
    const spin = buildWheel(w);
    holder.add(spin);
    group.add(holder);
    spin.userData.holder = holder;
    spin.userData.front = w.z > ORIGIN_Z; // 앞바퀴는 핸들 따라 꺾임
    return spin;
  });

  const anchors = {};
  for (const [k, a] of Object.entries(RIDE_ANCHORS)) {
    const o = new THREE.Object3D();
    o.position.set(a.x, a.y, a.z);
    body.add(o);
    anchors[k] = o;
  }
  return { group, body, wheels, anchors };
}

export function updateCarModel(model, car) {
  model.group.position.set(car.x, car.y, car.z);
  model.group.rotation.set(-car.pitch, car.yaw, car.roll, 'YXZ');
  model.body.position.y = car.bounce;
  for (const w of model.wheels) {
    w.rotation.x = car.wheelSpin;
    if (w.userData.front) w.userData.holder.rotation.y = car.steerAngle || 0;
  }
}

// 다이아몬드 격자 루프랙
function buildRack(offset) {
  const x0 = RACK.x0 * STUD, x1 = RACK.x1 * STUD;
  const z0 = RACK.z0 * STUD + offset.z, z1 = RACK.z1 * STUD + offset.z;
  const y = (RACK.y + RACK.h / 2) * PLATE;
  const spacing = 0.95 * STUD;
  const geos = [];
  for (const dir of [1, -1]) {
    // 직선 z = dir*x + c 를 사각형으로 자르기
    const cs = [dir * -x1 + z0, dir * -x0 + z0, dir * -x1 + z1, dir * -x0 + z1];
    const cMin = Math.min(...cs), cMax = Math.max(...cs);
    for (let c = cMin + spacing / 2; c < cMax; c += spacing) {
      const pts = [];
      for (const x of [x0, x1]) { const z = dir * x + c; if (z >= z0 && z <= z1) pts.push([x, z]); }
      for (const z of [z0, z1]) { const x = (z - c) / dir; if (x >= x0 && x <= x1) pts.push([x, z]); }
      if (pts.length < 2) continue;
      const [a, b] = [pts[0], pts[pts.length - 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.01) continue;
      const g = new THREE.BoxGeometry(0.014, RACK.h * PLATE * 0.8, len);
      g.rotateY(Math.atan2(b[0] - a[0], b[1] - a[1]));
      g.translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
      geos.push(g);
    }
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, brickMaterial(RACK.color));
  mesh.castShadow = true;
  return mesh;
}

// 바퀴: 블록 트레드 타이어 + 림 + 기어 허브. 반환 그룹은 x축 회전(굴러감).
function buildWheel(w) {
  const r = WHEEL.radius * PLATE;
  const width = WHEEL.width * STUD;
  const out = Math.sign(w.x); // 바깥쪽(+x 왼쪽)
  const spin = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(r * 0.9, r * 0.9, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, brickMaterial('black'));
  tire.castShadow = true;
  spin.add(tire);
  // 트레드 블록(엇갈린 두 줄)
  const lugs = 18;
  const lugGeo = new THREE.BoxGeometry(width * 0.46, r * 0.14, r * 0.26);
  const lugMesh = new THREE.InstancedMesh(lugGeo, brickMaterial('black'), lugs * 2);
  const m4 = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < lugs; i++) {
    for (const row of [-1, 1]) {
      const a = ((i + (row > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2;
      m4.makeRotationX(a);
      m4.setPosition(row * width * 0.25, Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93);
      lugMesh.setMatrixAt(n++, m4);
    }
  }
  lugMesh.castShadow = true;
  spin.add(lugMesh);
  // 림
  const rimColor = w.rim === 'black' ? 'black' : 'lightGray';
  const rimGeo = new THREE.CylinderGeometry(r * 0.56, r * 0.56, width * 0.9, 20);
  rimGeo.rotateZ(Math.PI / 2);
  rimGeo.translate(out * width * 0.06, 0, 0);
  spin.add(new THREE.Mesh(rimGeo, brickMaterial(rimColor)));
  const lipGeo = new THREE.TorusGeometry(r * 0.5, r * 0.05, 6, 24);
  lipGeo.rotateY(Math.PI / 2);
  lipGeo.translate(out * width * 0.51, 0, 0);
  spin.add(new THREE.Mesh(lipGeo, brickMaterial(w.rim === 'black' ? 'darkGray' : 'lightGray')));
  // 기어 허브
  const hubColor = w.rim === 'black' ? 'black' : 'lightGray';
  const hubGeo = new THREE.CylinderGeometry(r * 0.24, r * 0.24, 0.03, 16);
  hubGeo.rotateZ(Math.PI / 2);
  hubGeo.translate(out * (width * 0.5 + 0.01), 0, 0);
  spin.add(new THREE.Mesh(hubGeo, brickMaterial(hubColor)));
  const teeth = 12;
  const toothGeo = new THREE.BoxGeometry(0.03, r * 0.07, r * 0.07);
  const toothMesh = new THREE.InstancedMesh(toothGeo, brickMaterial(hubColor), teeth);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    m4.makeRotationX(a);
    m4.setPosition(out * (width * 0.5 + 0.01), Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27);
    toothMesh.setMatrixAt(i, m4);
  }
  spin.add(toothMesh);
  const crossGeo = new THREE.BoxGeometry(0.035, r * 0.16, r * 0.04);
  crossGeo.translate(out * (width * 0.5 + 0.02), 0, 0);
  const cross2 = crossGeo.clone().rotateX(Math.PI / 2);
  spin.add(new THREE.Mesh(mergeGeometries([crossGeo, cross2]), brickMaterial('darkGray')));
  return spin;
}
