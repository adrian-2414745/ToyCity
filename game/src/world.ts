import RAPIER from '@dimforge/rapier3d-compat';
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D, type Scene } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const COLOURS: Record<string, number> = {
  ground: 0x9a9a8e,
  buildings: 0xe4ddd0,
  roads: 0x4a4a4f,
  footways: 0xb8b2a6,
  water: 0x4a86c5,
  parks: 0x6fa655,
  pitches: 0x8cc070,
};

const WALL_HEIGHT = 2;
const WALL_THICKNESS = 1;

export interface LoadedWorld {
  start: [number, number];
  bounds: Box3;
}

function isMesh(obj: Object3D): obj is Mesh {
  return obj instanceof Mesh;
}

function category(obj: Object3D): string | undefined {
  let o: Object3D | null = obj;
  while (o) {
    if (o.name in COLOURS) return o.name;
    o = o.parent;
  }
  return undefined;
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

export async function loadWorld(url: string, scene: Scene, physics: RAPIER.World): Promise<LoadedWorld> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  scene.add(root);
  root.updateMatrixWorld(true);

  const bounds = new Box3();
  const materials = new Map<string, MeshStandardMaterial>();
  root.traverse((obj) => {
    if (!isMesh(obj)) return;
    const name = category(obj);
    if (!name) {
      console.warn(`world.glb: unknown mesh ${obj.name}`);
      return;
    }
    let mat = materials.get(name);
    if (!mat) {
      mat = new MeshStandardMaterial({ color: COLOURS[name], roughness: 0.9, metalness: 0 });
      materials.set(name, mat);
    }
    obj.material = mat;
    obj.receiveShadow = true;
    obj.castShadow = name === 'buildings';
    if (name === 'buildings') addTrimesh(physics, obj);
    if (name === 'ground') bounds.expandByObject(obj);
  });

  if (bounds.isEmpty()) throw new Error('world.glb: ground mesh missing');

  const size = bounds.getSize(new Vector3());
  const c = bounds.getCenter(new Vector3());
  const hx = size.x / 2;
  const hz = size.z / 2;
  const t = WALL_THICKNESS / 2;
  const h = WALL_HEIGHT / 2;
  addBox(physics, hx, 1, hz, c.x, -1, c.z);
  addBox(physics, hx + WALL_THICKNESS, h, t, c.x, h, bounds.min.z - t);
  addBox(physics, hx + WALL_THICKNESS, h, t, c.x, h, bounds.max.z + t);
  addBox(physics, t, h, hz + WALL_THICKNESS, bounds.min.x - t, h, c.z);
  addBox(physics, t, h, hz + WALL_THICKNESS, bounds.max.x + t, h, c.z);

  const extras = root.userData as { start?: unknown };
  const s = extras.start;
  const start: [number, number] =
    Array.isArray(s) && typeof s[0] === 'number' && typeof s[1] === 'number' ? [s[0], s[1]] : [c.x, c.z];
  if (start[0] === c.x && start[1] === c.z) console.warn('world.glb: extras.start missing, using centre');

  return { start, bounds };
}
