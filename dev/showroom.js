// 개발용 쇼룸: ?view=car&angle=right|left|front|top|threequarter — 차를 사진과 같은 각도로 렌더.
import * as THREE from 'three';
import { buildCar } from '../src/games/jungle/models/car.js';

export function showroom(root, params) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(root.clientWidth, root.clientHeight);
  renderer.shadowMap.enabled = true;
  root.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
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

  if (params.get('view') === 'car') {
    const car = buildCar();
    scene.add(car.group);
  }
  const cam = new THREE.PerspectiveCamera(30, root.clientWidth / root.clientHeight, 0.1, 100);
  const angle = params.get('angle') || 'threequarter';
  const D = 9;
  const pos = {
    right: [-D, 1.0, 0], // 오른쪽 = −x
    left: [D, 1.0, 0],
    front: [0, 4.5, D * 0.75],
    top: [0, D * 1.2, 0.01],
    threequarter: [-D * 0.7, 3.5, D * 0.55],
  }[angle];
  cam.position.set(...pos);
  cam.lookAt(0, 0.9, 0);
  renderer.render(scene, cam);
}
