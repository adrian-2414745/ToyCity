import { PerspectiveCamera, Vector3 } from 'three/webgpu';

const BACK = 1.5;
const UP = 0.6;
const SMOOTH = 6;

const desired = new Vector3();
const target = new Vector3();

export function createCamera(): PerspectiveCamera {
  return new PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 2000);
}

export function updateCamera(camera: PerspectiveCamera, carPos: Vector3, yaw: number, dt: number, snap = false): void {
  desired.set(carPos.x - Math.cos(yaw) * BACK, carPos.y + UP, carPos.z + Math.sin(yaw) * BACK);
  if (snap) camera.position.copy(desired);
  else camera.position.lerp(desired, 1 - Math.exp(-SMOOTH * dt));
  target.set(carPos.x, carPos.y + 0.15, carPos.z);
  camera.lookAt(target);
}
