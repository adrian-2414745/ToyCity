import RAPIER from '@dimforge/rapier3d-compat';
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  Scene,
  Timer,
  WebGPURenderer,
} from 'three/webgpu';
import { loadWorld } from './world';
import { Car } from './car';
import { createCamera, updateCamera } from './camera';
import { updatePerf } from './perf';
import { Minimap } from './minimap';
import './devpanel';

const STEP = 1 / 60;
const SHADOW_EXTENT = 30;

document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';

const renderer = new WebGPURenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const attribution = document.createElement('div');
attribution.textContent = '© OpenStreetMap contributors';
attribution.style.cssText =
  'position:fixed;bottom:6px;left:8px;color:#fff;font:11px sans-serif;text-shadow:0 0 3px #000;pointer-events:none;z-index:5';
document.body.appendChild(attribution);

const scene = new Scene();
scene.background = new Color(0xa8c8e8);
scene.add(new HemisphereLight(0xdfefff, 0x6b6b5a, 1.2));
const sun = new DirectionalLight(0xffffff, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -SHADOW_EXTENT;
sun.shadow.camera.right = SHADOW_EXTENT;
sun.shadow.camera.top = SHADOW_EXTENT;
sun.shadow.camera.bottom = -SHADOW_EXTENT;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 300;
scene.add(sun, sun.target);

const camera = createCamera();

await RAPIER.init();
const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
physics.timestep = STEP;
physics.maxCcdSubsteps = 8;

await renderer.init();
const [{ start, support }, minimap] = await Promise.all([loadWorld('/world.glb', scene, physics, renderer), Minimap.load('/buildings.json')]);
const car = new Car(scene, physics, start, support);
updateCamera(camera, car.position, car.yaw, 0, true);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const timer = new Timer();
let acc = 0;

void renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.25);
  acc += dt;
  while (acc >= STEP) {
    car.step(STEP);
    physics.step();
    acc -= STEP;
  }
  car.sync(acc / STEP);
  updateCamera(camera, car.position, car.yaw, dt);
  sun.position.set(car.position.x + 40, car.position.y + 80, car.position.z + 30);
  sun.target.position.copy(car.position);
  minimap.update(renderer, scene, car.position, car.yaw, dt);
  renderer.render(scene, camera);
  minimap.draw(renderer);
  updatePerf(renderer, dt);
});
