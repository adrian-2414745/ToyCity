import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Quaternion, Vector3, type Object3D, type Scene } from 'three/webgpu';

const SIZE = { x: 0.45, y: 0.15, z: 0.25 };
const TYRE = { x: 0.08, y: 0.02, z: 0.046 };
const TYRE_SKIN = 0.01;
const SPEEDS = [2, 4, 6, 8, 10, 12, 14, 20, 25, 30];
const RIDE_HEIGHT = 0.222;
const WHEELBASE = 0.42;
const MAX_STEER = 0.45;
const MAX_YAW_RATE = 4;
const JUMP_HEIGHT = 0.2;
const GRAVITY = 9.81;
const WHEELS = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];
const SUSPENSION_REST = 0.15;
const MIN_VISUAL_SUSPENSION = 0.105;
const STEER_SMOOTH = 10;

const gearEl = document.createElement('div');
gearEl.style.cssText =
  'position:fixed;bottom:24px;left:8px;padding:4px 8px;background:rgba(0,0,0,0.6);color:#fff;font:14px monospace;pointer-events:none;z-index:5';
document.body.appendChild(gearEl);

let gear = 1;
let jumpPressed = false;
function showGear(): void {
  gearEl.textContent = `gear ${gear.toString()}  ${String(SPEEDS[gear - 1])} m/s`;
}
showGear();

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Space') {
    jumpPressed = true;
    return;
  }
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
  readonly position = new Vector3();
  yaw = 0;
  private readonly previous = new Vector3();
  private readonly previousRotation = new Quaternion();
  private readonly forward = new Vector3();
  private readonly right = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly body: RAPIER.RigidBody;
  private readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  private jumping = false;
  private readonly wheels: Object3D[];
  private readonly lengths = [0, 0, 0, 0];
  private readonly contacts = [false, false, false, false];
  private readonly spins = [0, 0, 0, 0];
  private readonly previousSpins = [0, 0, 0, 0];
  private steer = 0;
  private previousSteer = 0;

  constructor(scene: Scene, world: RAPIER.World, private readonly mesh: Object3D,
    private readonly start: [number, number], private readonly support: Set<number>) {
    mesh.traverse((obj) => {
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    this.wheels = WHEELS.map((name) => {
      const wheel = mesh.getObjectByName(name);
      if (!wheel) throw new Error(`rc-car.glb: ${name} missing`);
      wheel.rotation.order = 'YZX';
      return wheel;
    });
    scene.add(mesh);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).enabledRotations(false, true, false));
    world.createCollider(RAPIER.ColliderDesc.cuboid(SIZE.x / 2, SIZE.y / 2, SIZE.z / 2).setMass(2).setFriction(0.3), this.body);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.02, 0.015, SIZE.z / 2)
      .setTranslation(0.24, -0.06, 0).setDensity(0), this.body);
    for (const x of [0.23, -0.19]) {
      for (const z of [-0.12, 0.12]) {
        world.createCollider(RAPIER.ColliderDesc.cuboid(TYRE.x, TYRE.y, TYRE.z)
          .setTranslation(x, -SIZE.y / 2 + TYRE.y, z).setDensity(0).setFriction(0.3).setContactSkin(TYRE_SKIN), this.body);
      }
    }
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
    this.jumping = false;
    jumpPressed = false;
    this.lengths.fill(SUSPENSION_REST);
    this.contacts.fill(false);
    this.steer = 0;
    this.previousSteer = 0;
    this.sync(1);
  }

  step(dt: number): void {
    if (down('KeyR')) {
      this.reset();
      return;
    }
    this.previous.copy(this.body.translation());
    this.previousRotation.copy(this.body.rotation());
    this.previousSteer = this.steer;
    for (let i = 0; i < 4; i++) this.previousSpins[i] = this.spins[i] ?? 0;
    this.forward.set(1, 0, 0).applyQuaternion(this.previousRotation);
    const speed = this.forward.dot(this.body.linvel());
    const direction = Number(down('KeyW')) - Number(down('KeyS'));
    const limit = direction < 0 ? 3 : (SPEEDS[gear - 1] ?? 2);
    const brake = direction !== 0 && (speed * direction < -0.1 || speed * direction > limit + 0.1);
    const force = !brake && speed * direction < limit ? direction * 6 : 0;
    const steer = Number(down('KeyA')) - Number(down('KeyD'));
    const yawRate = Math.max(-MAX_YAW_RATE, Math.min(MAX_YAW_RATE, (speed * Math.tan(MAX_STEER * steer)) / WHEELBASE));
    const v = this.body.linvel();
    this.right.set(0, 0, 1).applyQuaternion(this.previousRotation);
    const lateral = this.right.x * v.x + this.right.z * v.z;
    this.body.setLinvel({ x: v.x - this.right.x * lateral, y: v.y, z: v.z - this.right.z * lateral }, true);
    this.body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);
    let contacts = 0;
    for (let i = 0; i < 4; i++) contacts += Number(this.vehicle.wheelIsInContact(i));
    if (this.jumping && contacts >= 2 && this.body.linvel().y <= 0) this.jumping = false;
    if (jumpPressed && !this.jumping && contacts >= 2) {
      this.body.applyImpulse({ x: 0, y: this.body.mass() * Math.sqrt(2 * GRAVITY * JUMP_HEIGHT), z: 0 }, true);
      this.jumping = true;
    }
    jumpPressed = false;
    for (let i = 0; i < 4; i++) {
      this.vehicle.setWheelEngineForce(i, i >= 2 ? force : 0);
      this.vehicle.setWheelBrake(i, brake ? 0.35 : 0);
    }
    this.vehicle.updateVehicle(dt, undefined, undefined, (collider) => this.support.has(collider.handle));
    this.steer += (MAX_STEER * steer - this.steer) * (1 - Math.exp(-STEER_SMOOTH * dt));
    for (let i = 0; i < 4; i++) {
      this.lengths[i] = this.vehicle.wheelSuspensionLength(i) ?? SUSPENSION_REST;
      this.contacts[i] = this.vehicle.wheelIsInContact(i);
      this.spins[i] = this.vehicle.wheelRotation(i) ?? 0;
    }
  }

  sync(alpha: number): void {
    this.position.copy(this.previous).lerp(this.body.translation(), alpha);
    this.rotation.copy(this.body.rotation());
    this.mesh.position.copy(this.position);
    this.mesh.quaternion.copy(this.previousRotation).slerp(this.rotation, alpha);
    this.forward.set(1, 0, 0).applyQuaternion(this.mesh.quaternion);
    this.yaw = Math.atan2(-this.forward.z, this.forward.x);
    const steer = MathUtils.lerp(this.previousSteer, this.steer, alpha);
    const rise = this.position.y - this.previous.y;
    this.wheels.forEach((wheel, i) => {
      const length = (this.lengths[i] ?? SUSPENSION_REST) + (this.contacts[i] ? rise : 0);
      wheel.position.y = -MathUtils.clamp(length, MIN_VISUAL_SUSPENSION, SUSPENSION_REST);
      wheel.rotation.z = -MathUtils.lerp(this.previousSpins[i] ?? 0, this.spins[i] ?? 0, alpha);
      if (i < 2) wheel.rotation.y = steer;
    });
  }
}
