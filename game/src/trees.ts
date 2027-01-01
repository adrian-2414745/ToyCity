import RAPIER from '@dimforge/rapier3d-compat';
import {
  Box3, BufferAttribute, DoubleSide, Frustum, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshStandardMaterial, MeshStandardNodeMaterial,
  PerspectiveCamera, Quaternion, Sphere, Vector3, WebGLCoordinateSystem,
  type Material, type Object3D, type Scene, type Vector3 as Position, type WebGPURenderer,
} from 'three/webgpu';
import { normalViewGeometry } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

const FIELDS = 6;
const DRAW_RADIUS = 500;
const SHADOW_RADIUS = 35;
const TRUNK_HEIGHT = 3;
const CELL = 50;
const MARGIN = MathUtils.degToRad(8);
const TURN = MathUtils.degToRad(5);
const MOVE = 1;

interface TreeFile {
  variants: string[];
  trees: number[];
}

interface Part {
  shadow: InstancedMesh;
  plain: InstancedMesh;
}

interface Cell {
  box: Box3;
  trees: number[];
}

function isMesh(obj: Object3D): obj is Mesh {
  return obj instanceof Mesh;
}

function isStandard(material: Material): material is MeshStandardMaterial {
  return material instanceof MeshStandardMaterial;
}

function leafMaterial(source: MeshStandardMaterial): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({
    map: source.map, roughness: source.roughness, metalness: 0, alphaTest: 0.5, alphaToCoverage: true, side: DoubleSide,
  });
  material.normalNode = normalViewGeometry;
  material.name = source.name;
  return material;
}

function numbers(value: unknown, length: number): number[] | undefined {
  return Array.isArray(value) && value.length === length && value.every((v) => typeof v === 'number') ? value : undefined;
}

export class Trees {
  readonly count: number;
  readonly instanceTriangles: number[];
  private readonly matrices: Float32Array;
  private readonly kinds: Uint8Array;
  private readonly positions: Float32Array;
  private readonly spheres: Float32Array;
  private readonly cells: Cell[];
  private readonly parts: Part[][] = [];
  private readonly group = new Group();
  private readonly view = new PerspectiveCamera();
  private readonly frustum = new Frustum();
  private readonly viewMatrix = new Matrix4();
  private readonly lastPosition = new Vector3(Infinity, 0, 0);
  private readonly lastRotation = new Quaternion();
  private readonly sphere = new Sphere();
  private lastFov = 0;
  private lastAspect = 0;

  private constructor(scene: Scene, physics: RAPIER.World, variants: Object3D[], data: TreeFile) {
    this.count = data.trees.length / FIELDS;
    this.matrices = new Float32Array(this.count * 16);
    this.kinds = new Uint8Array(this.count);
    this.positions = new Float32Array(this.count * 2);
    this.spheres = new Float32Array(this.count * 4);
    const counts = new Array<number>(variants.length).fill(0);
    const matrix = new Matrix4();
    const rotation = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const info = variants.map((node) => {
      const extras = node.userData as { height?: unknown; crown?: unknown; trunk?: unknown };
      return {
        height: typeof extras.height === 'number' ? extras.height : 10,
        crown: typeof extras.crown === 'number' ? extras.crown : 4,
        trunk: numbers(extras.trunk, 3) ?? [0, 0, 0.2],
      };
    });
    const bounds = variants.map((node) => {
      node.updateWorldMatrix(true, true);
      return new Box3().setFromObject(node, true).getBoundingSphere(new Sphere());
    });
    const cells = new Map<number, Cell>();
    for (let i = 0; i < this.count; i++) {
      const f = (k: number): number => data.trees[i * FIELDS + k] ?? 0;
      const x = f(0), z = f(1), kind = f(2), height = f(3), crown = f(4), yaw = f(5);
      const v = info[kind];
      if (!v) continue;
      const scale = height / v.height;
      const wide = scale * Math.min(1.25, Math.max(0.8, crown / (v.crown * scale)));
      rotation.setFromAxisAngle(up, yaw);
      matrix.compose(new Vector3(x, -0.05, z), rotation, new Vector3(wide, scale, wide));
      matrix.toArray(this.matrices, i * 16);
      const sphere = bounds[kind]?.clone().applyMatrix4(matrix) ?? new Sphere(new Vector3(x, height / 2, z), height);
      this.spheres.set([sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius + MOVE], i * 4);
      const key = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
      let cell = cells.get(key);
      if (!cell) {
        cell = { box: new Box3(), trees: [] };
        cells.set(key, cell);
      }
      cell.trees.push(i);
      cell.box.union(new Box3().setFromCenterAndSize(sphere.center, new Vector3().setScalar(2 * (sphere.radius + MOVE))));
      this.kinds[i] = kind;
      this.positions[i * 2] = x;
      this.positions[i * 2 + 1] = z;
      counts[kind] = (counts[kind] ?? 0) + 1;
      const [tx = 0, tz = 0, radius = 0.2] = v.trunk;
      const cx = x + (tx * Math.cos(yaw) + tz * Math.sin(yaw)) * wide;
      const cz = z + (-tx * Math.sin(yaw) + tz * Math.cos(yaw)) * wide;
      physics.createCollider(RAPIER.ColliderDesc.cylinder(TRUNK_HEIGHT / 2, radius * wide).setTranslation(cx, TRUNK_HEIGHT / 2, cz));
    }
    this.cells = [...cells.values()];
    this.instanceTriangles = variants.map(() => 0);
    for (const [kind, node] of variants.entries()) {
      const meshes: Mesh[] = [];
      node.traverse((obj) => {
        if (isMesh(obj)) meshes.push(obj);
      });
      const parts: Part[] = [];
      for (const mesh of meshes) {
        const source = mesh.material;
        if (Array.isArray(source)) continue;
        const material = source.name === 'tree_leaves' && isStandard(source) ? leafMaterial(source) : source;
        const geometry = mesh.geometry.clone();
        for (const name of ['position', 'normal']) {
          const attribute = geometry.getAttribute(name);
          const values = new Float32Array(attribute.count * 3);
          for (let i = 0; i < attribute.count; i++) values.set([attribute.getX(i), attribute.getY(i), attribute.getZ(i)], i * 3);
          geometry.setAttribute(name, new BufferAttribute(values, 3));
        }
        geometry.applyMatrix4(mesh.matrixWorld);
        const index = geometry.index;
        this.instanceTriangles[kind] = (this.instanceTriangles[kind] ?? 0) +
          (index ? index.count : geometry.getAttribute('position').count) / 3;
        const make = (shadow: boolean): InstancedMesh => {
          const instanced = new InstancedMesh(geometry, material, counts[kind] ?? 0);
          instanced.count = 0;
          instanced.visible = false;
          instanced.frustumCulled = false;
          instanced.castShadow = shadow;
          instanced.receiveShadow = true;
          instanced.name = `${node.name}_${material.name}_${shadow ? 'shadow' : 'plain'}`;
          this.group.add(instanced);
          return instanced;
        };
        parts.push({ shadow: make(true), plain: make(false) });
      }
      this.parts.push(parts);
    }
    scene.add(this.group);
  }

  static async load(url: string, dataUrl: string, scene: Scene, physics: RAPIER.World, renderer: WebGPURenderer): Promise<Trees> {
    const textures = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textures);
    const [gltf, response] = await Promise.all([loader.loadAsync(url).finally(() => { textures.dispose(); }), fetch(dataUrl)]);
    if (!response.ok) throw new Error(`${dataUrl}: HTTP ${String(response.status)}`);
    const data = (await response.json()) as TreeFile;
    const variants = data.variants.map((name) => {
      const node = gltf.scene.getObjectByName(name);
      if (!node) throw new Error(`${url}: tree ${name} missing`);
      return node;
    });
    return new Trees(scene, physics, variants, data);
  }

  set visible(value: boolean) {
    this.group.visible = value;
  }

  update(camera: PerspectiveCamera, position: Position): void {
    camera.updateMatrixWorld();
    if (camera.position.distanceTo(this.lastPosition) < MOVE && camera.quaternion.angleTo(this.lastRotation) < TURN &&
      camera.fov === this.lastFov && camera.aspect === this.lastAspect) return;
    this.lastPosition.copy(camera.position);
    this.lastRotation.copy(camera.quaternion);
    this.lastFov = camera.fov;
    this.lastAspect = camera.aspect;
    const half = MathUtils.degToRad(camera.fov / 2);
    const vertical = Math.tan(half + MARGIN);
    this.view.fov = MathUtils.radToDeg(2 * (half + MARGIN));
    this.view.aspect = Math.tan(Math.atan(Math.tan(half) * camera.aspect) + MARGIN) / vertical;
    this.view.near = camera.near;
    this.view.far = DRAW_RADIUS + 2 * CELL;
    this.view.updateProjectionMatrix();
    this.viewMatrix.multiplyMatrices(this.view.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewMatrix, WebGLCoordinateSystem);
    for (const parts of this.parts) {
      for (const { shadow, plain } of parts) {
        shadow.count = 0;
        plain.count = 0;
      }
    }
    const draw = DRAW_RADIUS * DRAW_RADIUS, near = SHADOW_RADIUS * SHADOW_RADIUS;
    const flat = new Vector3();
    for (const { box, trees } of this.cells) {
      flat.set(position.x, MathUtils.clamp(position.y, box.min.y, box.max.y), position.z);
      const d = box.distanceToPoint(flat);
      if (d > DRAW_RADIUS) continue;
      if (d > SHADOW_RADIUS && !this.frustum.intersectsBox(box)) continue;
      for (const i of trees) {
        const dx = (this.positions[i * 2] ?? 0) - position.x, dz = (this.positions[i * 2 + 1] ?? 0) - position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > draw) continue;
        if (d2 >= near) {
          this.sphere.center.fromArray(this.spheres, i * 4);
          this.sphere.radius = this.spheres[i * 4 + 3] ?? 0;
          if (!this.frustum.intersectsSphere(this.sphere)) continue;
        }
        for (const { shadow, plain } of this.parts[this.kinds[i] ?? 0] ?? []) {
          const target = d2 < near ? shadow : plain;
          target.instanceMatrix.array.set(this.matrices.subarray(i * 16, i * 16 + 16), target.count * 16);
          target.count++;
        }
      }
    }
    for (const parts of this.parts) {
      for (const { shadow, plain } of parts) {
        for (const mesh of [shadow, plain]) {
          mesh.visible = mesh.count > 0;
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
          mesh.instanceMatrix.needsUpdate = mesh.count > 0;
        }
      }
    }
  }
}
