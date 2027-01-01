import RAPIER from '@dimforge/rapier3d-compat';
import { Box3, Mesh, MeshStandardMaterial, MeshStandardNodeMaterial, Vector3, type Material, type Object3D, type Scene, type WebGPURenderer } from 'three/webgpu';
import { float, luminance, materialColor, mix, mx_fractal_noise_float, mx_noise_float, positionWorld, rotateUV, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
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

const SHADOW_CASTERS = ['facade_', 'roofs', 'bridges'];
const FILTERED = new Set(['grass', 'roads', 'footways', 'curbs', 'road_markings']);

function isMesh(obj: Object3D): obj is Mesh {
  return obj instanceof Mesh;
}

function isStandard(material: Material): material is MeshStandardMaterial {
  return material instanceof MeshStandardMaterial;
}

function grassMaterial(source: MeshStandardMaterial): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({
    map: source.map, normalMap: source.normalMap, normalScale: source.normalScale, roughnessMap: source.roughnessMap,
    metalnessMap: source.metalnessMap, aoMap: source.aoMap, roughness: source.roughness, metalness: source.metalness,
  });
  const ground = positionWorld.xz;
  const base = source.map ? mix(texture(source.map), texture(source.map, rotateUV(uv().mul(0.37), float(1.1), vec2(0))),
    smoothstep(-0.3, 0.3, mx_noise_float(vec3(ground.mul(0.25), 3)))).rgb : materialColor.rgb;
  const worn = smoothstep(0.1, 0.55, mx_fractal_noise_float(vec3(ground.mul(0.04), 0), 3));
  const shade = mx_noise_float(vec3(ground.mul(0.5), 7)).mul(0.15).add(1);
  const earth = vec3(luminance(base)).mul(vec3(1.45, 1.05, 0.72));
  material.colorNode = mix(base, earth, worn.mul(0.9)).mul(shade);
  return material;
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

  const anisotropy = Math.min(8, renderer.getMaxAnisotropy());
  const bounds = new Box3();
  root.traverse((obj) => {
    if (!isMesh(obj)) return;
    obj.receiveShadow = true;
    obj.castShadow = SHADOW_CASTERS.some((prefix) => obj.name.startsWith(prefix));
    const material = obj.material;
    if (!Array.isArray(material) && (obj.name.startsWith('facade_') || FILTERED.has(material.name)) && isStandard(material)) {
      for (const texture of [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap]) {
        if (texture) texture.anisotropy = anisotropy;
      }
    }
    if (Array.isArray(material)) return;
    if (material.name === 'ground' || material.name === 'grass') bounds.expandByObject(obj);
    if (material.name === 'grass' && isStandard(material)) obj.material = grassMaterial(material);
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
