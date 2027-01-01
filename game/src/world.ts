import RAPIER from '@dimforge/rapier3d-compat';
import { Box3, Mesh, Vector3, type Object3D, type Scene, type WebGPURenderer } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

const WALL_HEIGHT = 2;
const WALL_THICKNESS = 1;

export interface LoadedWorld {
  start: [number, number];
  bounds: Box3;
  support: Set<number>;
}

function isMesh(obj: Object3D): obj is Mesh {
  return obj instanceof Mesh;
}

function addTrimesh(world: RAPIER.World, mesh: Mesh): void {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  const v = new Vector3();
  const vertices = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    vertices[i * 3] = v.x;
    vertices[i * 3 + 1] = v.y;
    vertices[i * 3 + 2] = v.z;
  }
  const index = geo.getIndex();
  const indices = index ? Uint32Array.from(index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
  world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
}

function addBox(world: RAPIER.World, hx: number, hy: number, hz: number, x: number, y: number, z: number): void {
  world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z));
}

async function loadCollision(physics: RAPIER.World): Promise<Set<number>> {
  const response = await fetch('/collision.bin');
  if (!response.ok) throw new Error(`collision.bin: HTTP ${String(response.status)}`);
  const data = await response.arrayBuffer();
  const header = new DataView(data);
  const support = new Set<number>();
  let offset = 0;
  for (let group = 0; group < 4; group++) {
    const vertexCount = header.getUint32(offset, true);
    const indexCount = header.getUint32(offset + 4, true);
    offset += 8;
    const vertices = new Float32Array(data, offset, vertexCount);
    offset += vertexCount * 4;
    const indices = new Uint32Array(data, offset, indexCount);
    offset += indexCount * 4;
    if (indices.length === 0) continue;
    const collider = physics.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
    if (group < 3) support.add(collider.handle);
  }
  return support;
}

export async function loadWorld(url: string, scene: Scene, physics: RAPIER.World,
  renderer: WebGPURenderer): Promise<LoadedWorld> {
  const textures = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textures);
  const [gltf, support] = await Promise.all([loader.loadAsync(url).finally(() => { textures.dispose(); }), loadCollision(physics)]);
  const root = gltf.scene;
  scene.add(root);
  root.updateMatrixWorld(true);

  const bounds = new Box3();
  root.traverse((obj) => {
    if (!isMesh(obj)) return;
    obj.receiveShadow = true;
    obj.castShadow = obj.name === 'buildings';
    if (obj.name === 'buildings') addTrimesh(physics, obj);
    if (obj.name === 'ground') bounds.expandByObject(obj);
  });

  if (bounds.isEmpty()) throw new Error('world.glb: ground mesh missing');

  const size = bounds.getSize(new Vector3());
  const c = bounds.getCenter(new Vector3());
  const hx = size.x / 2;
  const hz = size.z / 2;
  const t = WALL_THICKNESS / 2;
  const h = WALL_HEIGHT / 2;
  addBox(physics, hx + WALL_THICKNESS, h, t, c.x, h, bounds.min.z - t);
  addBox(physics, hx + WALL_THICKNESS, h, t, c.x, h, bounds.max.z + t);
  addBox(physics, t, h, hz + WALL_THICKNESS, bounds.min.x - t, h, c.z);
  addBox(physics, t, h, hz + WALL_THICKNESS, bounds.max.x + t, h, c.z);

  const extras = root.userData as { start?: unknown };
  const s = extras.start;
  const start: [number, number] =
    Array.isArray(s) && typeof s[0] === 'number' && typeof s[1] === 'number' ? [s[0], s[1]] : [c.x, c.z];
  if (start[0] === c.x && start[1] === c.z) console.warn('world.glb: extras.start missing, using centre');

  return { start, bounds, support };
}
