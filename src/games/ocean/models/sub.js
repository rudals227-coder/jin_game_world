// 진이 잠수함 3D 모델 — 각진 부품은 블록(buildBrickGroup), 돔·덕트·프로펠러·파이프·라이트는 three 기본 도형.
// 구조: group(위치·yaw) → body(기울기·둥둥) → 블록/둥근 부품/프로펠러/집게 팔. 원점 = SUB_ORIGIN(몸체 중심).
import * as THREE from 'three';
import { buildBrickGroup, brickMaterial } from '../../jungle/models/brick.js';
import { STUD, PLATE } from '../../jungle/carBricks.js';
import { SUB_BRICKS, SUB_ROUND, SUB_ORIGIN, SUB_COLORS } from '../subBricks.js';

const O = SUB_ORIGIN;
const P = (x, y, z) => new THREE.Vector3((x - O.x) * STUD, (y - O.y) * PLATE, (z - O.z) * STUD);
const ARM_W = 0.14;
const DOWN = new THREE.Vector3(0, -1, 0);

export function buildSub() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(buildBrickGroup(SUB_BRICKS, { x: -O.x * STUD, y: -O.y * PLATE, z: -O.z * STUD }));

  // 투명 돔 + 안의 주황 의자
  const d = SUB_ROUND.dome;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(d.r * STUD, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#e8fbff', transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.05, side: THREE.DoubleSide }),
  );
  dome.position.copy(P(d.x, d.y, d.z));
  dome.renderOrder = 2;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.12), brickMaterial(SUB_COLORS.orange));
  seat.position.copy(P(0, d.y - 1, d.z + 1));
  const pilot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.14), brickMaterial('#f6d7b0'));
  pilot.position.copy(P(0, d.y + 3, d.z + 1.8));
  body.add(dome, seat, pilot);

  // 덕트(파란 원통) + 프로펠러
  const ductMat = new THREE.MeshStandardMaterial({ color: SUB_COLORS.blue, roughness: 0.4, side: THREE.DoubleSide });
  for (const u of [...SUB_ROUND.sideDucts, SUB_ROUND.rearDuct]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(u.r * STUD, u.r * STUD, u.len * STUD, 24, 1, true).rotateX(Math.PI / 2), ductMat);
    m.position.copy(P(u.x, u.y, u.z + u.len / 2));
    body.add(m);
  }
  const bladeMat = brickMaterial(SUB_COLORS.lightGray);
  const props = SUB_ROUND.props.map((p) => {
    const g = new THREE.Group();
    g.position.copy(P(p.x, p.y, p.z));
    for (let i = 0; i < p.blades; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, p.r * STUD * 0.95, 0.02).translate(0, p.r * STUD * 0.5, 0), bladeMat);
      b.rotation.set(0, 0.5, (i / p.blades) * Math.PI * 2);
      g.add(b);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10).rotateX(Math.PI / 2), brickMaterial(SUB_COLORS.yellow));
    g.add(hub);
    body.add(g);
    return g;
  });

  // 노란 파이프 범퍼
  const pipeMat = brickMaterial(SUB_COLORS.yellow);
  for (const pipe of SUB_ROUND.pipes) {
    const curve = new THREE.CatmullRomCurve3(pipe.points.map(([x, y, z]) => P(x, y, z)), false, 'catmullrom', 0.1);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, pipe.r * STUD, 8, false), pipeMat));
  }

  // 라이트(켜면 발광)
  const lightMeshes = SUB_ROUND.lights.map((l) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(l.r * STUD, l.r * STUD, 0.05, 16).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: l.color, emissive: l.color, emissiveIntensity: 0.15, roughness: 0.3 }),
    );
    m.position.copy(P(l.x, l.y, l.z));
    body.add(m);
    return m;
  });
  const front = P(0, 25, 31);
  const spot = new THREE.SpotLight('#fff3d6', 0, 45, 0.5, 0.45, 1.2);
  spot.position.copy(front);
  spot.target.position.set(front.x, front.y - 3, front.z + 15);
  body.add(spot, spot.target);
  const BEAM = 16;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(4, BEAM, 24, 1, true).translate(0, -BEAM / 2, 0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.copy(front);
  beam.rotation.x = 0.12;
  beam.visible = false;
  body.add(beam);

  // 집게 팔: pivot(받침) → 늘어나는 팔 → 집게 머리(tip) + 양쪽 집게
  const cm = SUB_ROUND.clawMount;
  const pivot = new THREE.Group();
  pivot.position.copy(P(cm.x, cm.y, cm.z));
  const arm = new THREE.Mesh(new THREE.BoxGeometry(ARM_W, 1, ARM_W).translate(0, -0.5, 0), pipeMat);
  const link = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1, 0.04).translate(0.11, -0.5, 0), brickMaterial(SUB_COLORS.black));
  const tip = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.2), pipeMat);
  const jawMat = brickMaterial(SUB_COLORS.blue);
  const mkJaw = (s) => {
    const j = new THREE.Group();
    j.position.set(s * 0.15, -0.04, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.14).translate(0, -0.15, 0), jawMat);
    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.14).translate(-s * 0.04, -0.3, 0), brickMaterial(SUB_COLORS.black));
    j.add(m, toe);
    tip.add(j);
    return j;
  };
  tip.add(head);
  const jawL = mkJaw(1), jawR = mkJaw(-1);
  const hold = new THREE.Group(); // 집은 물건을 붙이는 자리
  hold.position.set(0, -0.32, 0);
  tip.add(hold);
  pivot.add(arm, link, tip);
  body.add(pivot);

  return { group, body, props, claw: { pivot, arm, link, tip, jawL, jawR, hold }, lightMeshes, spot, beam };
}

const tmpDir = new THREE.Vector3(), tmpP = new THREE.Vector3(), Q0 = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();

// opts: { extent 0..1, jaw 0(열림)..1(닫힘), light, aim: Vector3(월드)|null }
export function updateSubModel(model, sub, time, opts) {
  const { group, body, props, claw } = model;
  group.position.set(sub.x, sub.y, sub.z);
  group.rotation.set(0, sub.yaw, 0);
  const idle = Math.abs(sub.speed) < 0.2 && Math.abs(sub.vy) < 0.2;
  body.position.y = Math.sin(time * 1.3) * (idle ? 0.05 : 0.02);
  body.rotation.set(sub.tilt + Math.sin(time * 0.9) * 0.01, 0, -sub.turn * 0.1);
  props[0].rotation.z = sub.propSpin * 3;
  props[1].rotation.z = -sub.propSpin * 3;
  props[2].rotation.z = sub.propSpin * 2;

  // 집게: aim 쪽으로 팔 방향, 길이 = extent × 거리(허탕이면 3.5m)
  let len = 3.5;
  tmpDir.set(0, -1, 0.25).normalize();
  if (opts.aim) {
    group.updateMatrixWorld(true);
    tmpP.copy(opts.aim);
    claw.pivot.parent.worldToLocal(tmpP);
    tmpDir.copy(tmpP).sub(claw.pivot.position);
    len = Math.max(0.5, tmpDir.length() - 0.3);
    tmpDir.normalize();
  }
  const e = opts.extent;
  const L = 0.35 + e * (len - 0.35);
  claw.pivot.quaternion.slerpQuaternions(Q0, tmpQ.setFromUnitVectors(DOWN, tmpDir), Math.min(1, e * 3));
  claw.arm.scale.y = L;
  claw.link.scale.y = L * 0.95;
  claw.tip.position.set(0, -L, 0);
  const open = 0.5 * (1 - opts.jaw);
  claw.jawL.rotation.z = open;
  claw.jawR.rotation.z = -open;

  // 라이트
  for (const m of model.lightMeshes) m.material.emissiveIntensity = opts.light ? 2.2 : 0.15;
  model.spot.intensity = opts.light ? 80 : 0;
  model.beam.visible = opts.light;
}
