import RAPIER from '@dimforge/rapier3d-compat';
import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3, type Scene } from 'three/webgpu';

const SIZE = { x: 0.45, y: 0.15, z: 0.25 };
const GEAR_SPEED = 8;
const MAX_GEAR = 6;
const REVERSE_SPEED = 4;
const TURN_RATE = 2;
const MARGIN = 0.01;
const CHUNK = 0.05;
const SLIDE_ANGLES = [0.3, 0.6, 0.9, 1.2, 1.5];
const RIDE_HEIGHT = SIZE.y / 2 + 0.02;

const gearEl = document.createElement('div');
gearEl.style.cssText =
  'position:fixed;bottom:24px;left:8px;padding:4px 8px;background:rgba(0,0,0,0.6);color:#fff;font:14px monospace;pointer-events:none;z-index:5';
document.body.appendChild(gearEl);

let gear = 1;
function showGear(): void {
  gearEl.textContent = `gear ${gear.toString()}  ${(gear * GEAR_SPEED).toString()} m/s`;
}
showGear();

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'BracketRight' && gear < MAX_GEAR) gear++;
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

function yawRotation(yaw: number): RAPIER.Rotation {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

export class Car {
  readonly mesh: Mesh;
  readonly position = new Vector3();
  yaw = 0;
  private prevX: number;
  private prevZ: number;
  private prevYaw = 0;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly start: [number, number];
  private readonly world: RAPIER.World;
  private readonly probe = new RAPIER.Cuboid(SIZE.x / 2 + MARGIN, SIZE.y / 2, SIZE.z / 2 + MARGIN);

  constructor(scene: Scene, world: RAPIER.World, start: [number, number]) {
    this.start = start;
    this.world = world;
    this.prevX = start[0];
    this.prevZ = start[1];
    this.mesh = new Mesh(new BoxGeometry(SIZE.x, SIZE.y, SIZE.z), new MeshStandardMaterial({ color: 0xd8342c }));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start[0], RIDE_HEIGHT, start[1]),
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.cuboid(SIZE.x / 2, SIZE.y / 2, SIZE.z / 2), this.body);
    this.sync(1);
  }

  reset(): void {
    this.yaw = 0;
    this.prevYaw = 0;
    this.prevX = this.start[0];
    this.prevZ = this.start[1];
    this.body.setTranslation({ x: this.start[0], y: RIDE_HEIGHT, z: this.start[1] }, true);
    this.body.setRotation(yawRotation(0), true);
  }

  private free(x: number, z: number, rot: RAPIER.Rotation): boolean {
    const pos = { x, y: RIDE_HEIGHT, z };
    return !this.world.intersectionWithShape(pos, rot, this.probe, undefined, undefined, this.collider);
  }

  private slide(x: number, z: number, dx: number, dz: number, rot: RAPIER.Rotation): [number, number] | null {
    if (this.free(x + dx, z + dz, rot)) return [dx, dz];
    for (const a of SLIDE_ANGLES) {
      const c = Math.cos(a);
      for (const s of [1, -1]) {
        const sn = Math.sin(a * s);
        const vx = (dx * c - dz * sn) * c;
        const vz = (dx * sn + dz * c) * c;
        if (this.free(x + vx, z + vz, rot)) return [vx, vz];
      }
    }
    return null;
  }

  step(dt: number): void {
    if (down('KeyR')) {
      this.reset();
      return;
    }
    const p = this.body.translation();
    this.prevX = p.x;
    this.prevZ = p.z;
    this.prevYaw = this.yaw;
    let speed = 0;
    if (down('KeyW')) speed = gear * GEAR_SPEED;
    else if (down('KeyS')) speed = -REVERSE_SPEED;
    let turn = 0;
    if (down('KeyA')) turn += 1;
    if (down('KeyD')) turn -= 1;

    const rot = yawRotation(this.yaw);
    const n = Math.ceil((Math.abs(speed) * dt) / CHUNK);
    const dx = (Math.cos(this.yaw) * speed * dt) / n;
    const dz = (-Math.sin(this.yaw) * speed * dt) / n;
    let x = p.x;
    let z = p.z;
    for (let i = 0; i < n; i++) {
      const v = this.slide(x, z, dx, dz, rot);
      if (!v) break;
      x += v[0];
      z += v[1];
    }
    this.body.setNextKinematicTranslation({ x, y: RIDE_HEIGHT, z });

    const yaw = this.yaw + turn * TURN_RATE * dt;
    const next = yawRotation(yaw);
    if (turn !== 0 && this.free(x, z, next)) {
      this.yaw = yaw;
      this.body.setNextKinematicRotation(next);
    }
  }

  sync(alpha: number): void {
    const p = this.body.translation();
    const a = 1 - alpha;
    this.position.set(this.prevX * a + p.x * alpha, RIDE_HEIGHT, this.prevZ * a + p.z * alpha);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.set(0, this.prevYaw * a + this.yaw * alpha, 0);
  }
}
