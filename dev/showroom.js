// 개발용 쇼룸.
//   ?view=car&angle=right|left|front|top|threequarter — 차를 사진 각도로
//   ?view=world&seed=N&cam=top|hill|chase|beach      — 섬 렌더링 확인
import * as THREE from 'three';
import { buildCar, updateCarModel } from '../src/games/jungle/models/car.js';
import { generateIsland, heightAt, typeAt, T } from '../src/games/jungle/island.js';
import { buildWorld } from '../src/games/jungle/world.js';
import { createCar, stepCar } from '../src/games/jungle/car.js';

export function showroom(root, params) {
  const W = root.clientWidth, H = root.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  root.appendChild(renderer.domElement);
  const cam = new THREE.PerspectiveCamera(params.get('view') === 'car' ? 30 : 55, W / H, 0.1, 3000);
  let scene;

  if (params.get('view') === 'car') {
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
