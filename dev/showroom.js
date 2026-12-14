// 개발용 쇼룸.
//   ?view=car&angle=right|left|front|top|threequarter — 차를 사진 각도로
//   ?view=world&seed=N&cam=top|hill|chase|beach      — 섬 렌더링 확인
import * as THREE from 'three';
import { buildCar, updateCarModel } from '../src/games/jungle/models/car.js';
import { generateIsland, heightAt, typeAt, T } from '../src/games/jungle/island.js';
import { buildWorld } from '../src/games/jungle/world.js';
import { createCar, stepCar } from '../src/games/jungle/car.js';
import { buildAnimal, animateAnimal } from '../src/games/jungle/models/animals.js';
import { SPECIES_IDS } from '../src/games/jungle/animals.js';

export function showroom(root, params) {
  const W = root.clientWidth, H = root.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  root.appendChild(renderer.domElement);
  const cam = new THREE.PerspectiveCamera(params.get('view') === 'car' ? 30 : 55, W / H, 0.1, 3000);
  let scene;

  if (params.get('view') === 'animals') {
    // ?view=animals&act=<동작명>&p=0.5 : 10종 일렬 진열, 같은 동작/반응을 진행도 p에서 정지
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#cfe8f5');
    scene.add(new THREE.HemisphereLight('#ffffff', '#88a070', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 2.4);
    sun.position.set(5, 10, 8);
    scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshStandardMaterial({ color: '#8cc152' }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const only = params.get('only');
    const ids = only ? only.split(',') : SPECIES_IDS;
    const xs = [0, 4.2, 8, 11.2, 14, 16.8, 18.6, 21.4, 25.4, 28.6];
    ids.forEach((id, i) => {
      const m = buildAnimal(id);
      m.group.position.set(only ? i * 4 : xs[i], 0, 0);
      m.group.rotation.y = Number(params.get('yaw') || 0.6);
      scene.add(m.group);
      const act = params.get('act');
      const a = { species: id, uid: i, x: 0, z: 0, state: act ? 'action' : (params.get('state') || 'idle'), action: act };
      animateAnimal(m, a, 0, 0, null);
      if (act) { m._t = 0; const fx = { spawnWater() {}, spawnBubbles() {} }; const p = Number(params.get('p') || 0.5); const steps = 30; for (let k = 0; k < steps; k++) animateAnimal(m, a, k, (p * 2.5) / steps, fx); }
    });
    const cx = only ? (ids.length - 1) * 2 : 14.3;
    cam.position.set(cx, Number(params.get('cy') || 5), Number(params.get('cz') || 17));
    cam.lookAt(cx, 1.2, 0);
  } else if (params.get('view') === 'car') {
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9e9e6');
    scene.add(new THREE.HemisphereLight('#ffffff', '#b0b0a8', 2.4));
    const sun = new THREE.DirectionalLight('#ffffff', 2.6);
    sun.position.set(3, 6, 4);
    sun.castShadow = true;
    scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#dcdcd8' }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.add(buildCar().group);
    const D = 9;
    const pos = {
      right: [-D, 1.0, 0], left: [D, 1.0, 0], front: [0, 4.5, D * 0.75],
      top: [0, D * 1.2, 0.01], threequarter: [-D * 0.7, 3.5, D * 0.55],
    }[params.get('angle') || 'threequarter'];
    cam.position.set(...pos);
    cam.lookAt(0, 0.9, 0);
  } else {
    const island = generateIsland(Number(params.get('seed') || 1));
    const world = buildWorld(island, renderer);
    scene = world.scene;
    const carModel = buildCar();
    const car = createCar(island.spawn);
    const wd = { heightAt: (x, z) => heightAt(island, x, z), typeAt: (x, z) => typeAt(island, x, z), obstacles: island.trees };
    stepCar(car, { targetYaw: null, throttle: 0 }, wd, 0.016);
    updateCarModel(carModel, car);
    scene.add(carModel.group);
    const camMode = params.get('cam') || 'chase';
    const h = (x, z) => heightAt(island, x, z);
    if (camMode === 'top') {
      cam.position.set(0, 430, 1);
      cam.lookAt(0, 0, 0);
      scene.fog = null;
    } else if (camMode === 'hill') {
      const pk = island.peaks.reduce((a, b) => (b.h > a.h ? b : a));
      const dir = Math.atan2(pk.x, pk.z); // 섬 바깥쪽
      cam.position.set(pk.x, h(pk.x, pk.z) + 3, pk.z);
      cam.lookAt(pk.x + Math.sin(dir + 2.6) * 100, h(pk.x, pk.z) - 12, pk.z + Math.cos(dir + 2.6) * 100);
    } else if (camMode === 'beach') {
      let bx = 0, bz = 0;
      for (let r = 100; r < 200; r += 1) { if (typeAt(island, r, 0) === T.BEACH) { bx = r; break; } }
      cam.position.set(bx - 25, h(bx - 25, bz) + 6, bz - 10);
      cam.lookAt(bx + 10, 0, bz + 5);
    } else {
      const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      cam.position.set(car.x - fx * 9, car.y + 4.5, car.z - fz * 9);
      cam.lookAt(car.x + fx * 4, car.y + 1, car.z + fz * 4);
    }
    world.update(car);
  }
  renderer.render(scene, cam);
}
