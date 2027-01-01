import RAPIER from '@dimforge/rapier3d-compat';
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  Scene,
  Timer,
  WebGPURenderer,
  Vector3,
} from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWorld } from './world';
import { Car } from './car';
import { createCamera, updateCamera } from './camera';
import { updatePerf } from './perf';
import { Minimap } from './minimap';
import { Trees } from './trees';
import './devpanel';

const STEP = 1 / 60;
const SHADOW_EXTENT = 30;
const SKY_INTENSITY = 0.4;
const SUN_OFFSET = new Vector3(40, 80, 30);

document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';

const renderer = new WebGPURenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const attribution = document.createElement('div');
attribution.textContent = '© OpenStreetMap contributors · Canopy height: Meta/WRI (CC BY 4.0)';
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

const sky = new SkyMesh();
sky.scale.setScalar(1000);
sky.sunPosition.value.copy(SUN_OFFSET);
sky.cloudCoverage.value = 0.4;
sky.cloudScale.value = 0.0003;
sky.rayleigh.value = 2.5;
sky.mieCoefficient.value = 0.002;
sky.material.colorNode = sky.skyNode.mul(SKY_INTENSITY);
scene.add(sky);

const camera = createCamera();

await RAPIER.init();
const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
physics.timestep = STEP;
physics.maxCcdSubsteps = 8;

await renderer.init();
const [{ start, support }, minimap, carModel, trees] = await Promise.all([loadWorld('/world.glb', scene, physics, renderer),
  Minimap.load('/buildings.json'), new GLTFLoader().loadAsync('/rc-car.glb'),
  Trees.load('/trees.glb', '/trees.json', scene, physics, renderer)]);
const car = new Car(scene, physics, carModel.scene, start, support);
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
  sun.position.copy(car.position).add(SUN_OFFSET);
  sun.target.position.copy(car.position);
  trees.update(camera, car.position);
  sky.visible = false;
  trees.visible = false;
  minimap.update(renderer, scene, car.position, car.yaw, dt);
  trees.visible = true;
  sky.visible = true;
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  minimap.draw(renderer);
  updatePerf(renderer, dt);
});
