import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Scene } from 'three/webgpu';

const SIZE = { x: 0.45, y: 0.15, z: 0.25 };
const SPEEDS = [2, 4, 6, 8, 10, 12, 14, 20, 25, 30];
const RIDE_HEIGHT = 0.222;
const WHEELBASE = 0.42;
const MAX_STEER = 0.45;
const MAX_YAW_RATE = 4;

const gearEl = document.createElement('div');
gearEl.style.cssText =
  'position:fixed;bottom:24px;left:8px;padding:4px 8px;background:rgba(0,0,0,0.6);color:#fff;font:14px monospace;pointer-events:none;z-index:5';
document.body.appendChild(gearEl);

let gear = 1;
function showGear(): void {
  gearEl.textContent = `gear ${gear.toString()}  ${String(SPEEDS[gear - 1])} m/s`;
}
showGear();

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'BracketRight' && gear < SPEEDS.length) gear++;
  else if (e.code === 'BracketLeft' && gear > 1) gear--;
  else return;
  showGear();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
});

function down(...codes: string[]): boolean {
  return codes.some((c) => keys.has(c));
}

export class Car {
  readonly mesh: Mesh;
  readonly position = new Vector3();
  yaw = 0;
  private readonly previous = new Vector3();
  private readonly previousRotation = new Quaternion();
  private readonly forward = new Vector3();
  private readonly right = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly body: RAPIER.RigidBody;
  private readonly vehicle: RAPIER.DynamicRayCastVehicleController;

  constructor(scene: Scene, world: RAPIER.World, private readonly start: [number, number],
    private readonly support: Set<number>) {
    this.mesh = new Mesh(new BoxGeometry(SIZE.x, SIZE.y, SIZE.z), new MeshStandardMaterial({ color: 0xd8342c }));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).enabledRotations(false, true, false));
    world.createCollider(RAPIER.ColliderDesc.cuboid(SIZE.x / 2, SIZE.y / 2, SIZE.z / 2).setMass(2).setFriction(0.3), this.body);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.02, 0.015, SIZE.z / 2)
      .setTranslation(0.24, -0.06, 0).setDensity(0), this.body);
    this.vehicle = world.createVehicleController(this.body);
    this.vehicle.indexUpAxis = 1;
    this.vehicle.setIndexForwardAxis = 0;
    for (const x of [0.23, -0.19]) {
      for (const z of [-0.12, 0.12]) {
        const i = this.vehicle.numWheels();
        this.vehicle.addWheel({ x, y: 0, z }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, 0.15, 0.08);
        this.vehicle.setWheelSuspensionStiffness(i, 80);
        this.vehicle.setWheelSuspensionCompression(i, 4);
        this.vehicle.setWheelSuspensionRelaxation(i, 4);
        this.vehicle.setWheelMaxSuspensionTravel(i, 0.14);
      }
    }
    this.reset();
  }

  reset(): void {
    this.previous.set(this.start[0], RIDE_HEIGHT, this.start[1]);
    this.previousRotation.identity();
    this.body.setTranslation(this.previous, true);
    this.body.setRotation(this.previousRotation, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.sync(1);
  }

  step(dt: number): void {
    if (down('KeyR')) {
      this.reset();
      return;
    }
    this.previous.copy(this.body.translation());
    this.previousRotation.copy(this.body.rotation());
    this.forward.set(1, 0, 0).applyQuaternion(this.previousRotation);
    const speed = this.forward.dot(this.body.linvel());
    const direction = Number(down('KeyW')) - Number(down('KeyS'));
    const limit = direction < 0 ? 3 : (SPEEDS[gear - 1] ?? 2);
    const brake = direction !== 0 && (speed * direction < -0.1 || speed * direction > limit + 0.1);
    const force = !brake && speed * direction < limit ? direction * 4 : 0;
    const steer = Number(down('KeyA')) - Number(down('KeyD'));
    const yawRate = Math.max(-MAX_YAW_RATE, Math.min(MAX_YAW_RATE, (speed * Math.tan(MAX_STEER * steer)) / WHEELBASE));
    const v = this.body.linvel();
    this.right.set(0, 0, 1).applyQuaternion(this.previousRotation);
    const lateral = this.right.x * v.x + this.right.z * v.z;
    this.body.setLinvel({ x: v.x - this.right.x * lateral, y: v.y, z: v.z - this.right.z * lateral }, true);
    this.body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);
    for (let i = 0; i < 4; i++) {
      this.vehicle.setWheelEngineForce(i, i >= 2 ? force : 0);
      this.vehicle.setWheelBrake(i, brake ? 0.35 : 0);
    }
    this.vehicle.updateVehicle(dt, undefined, undefined, (collider) => this.support.has(collider.handle));
  }

  sync(alpha: number): void {
    this.position.copy(this.previous).lerp(this.body.translation(), alpha);
    this.rotation.copy(this.body.rotation());
    this.mesh.position.copy(this.position);
    this.mesh.quaternion.copy(this.previousRotation).slerp(this.rotation, alpha);
    this.forward.set(1, 0, 0).applyQuaternion(this.mesh.quaternion);
    this.yaw = Math.atan2(-this.forward.z, this.forward.x);
  }
}
