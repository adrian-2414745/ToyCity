import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ktxDirectory = 'C:/Program Files/KTX-Software/bin';
const env = { ...process.env };
if (existsSync(`${ktxDirectory}/ktx.exe`)) env.PATH = `${ktxDirectory};${env.PATH ?? ''}`;

function run(executable: string, args: string[]): void {
  const result = spawnSync(executable, args, { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const blender = env.BLENDER_BIN ?? 'D:/blender-5.2.0-windows-x64/blender.exe';
const cli = 'node_modules/@gltf-transform/cli/bin/cli.js';
const SAPLING = 'https://extensions.blender.org/download/sha256:159b559d6502fa5b730f40b4fda993aa5ad3e734efa932175eec36e8d2319ec1/add-on-sapling-tree-gen-v1.3.4.zip';
const SAPLING_SHA256 = '159b559d6502fa5b730f40b4fda993aa5ad3e734efa932175eec36e8d2319ec1';

if (process.argv[2] === 'bake') {
  run(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', 'src/materials.py']);
} else if (process.argv[2] === 'trees') {
  const started = performance.now();
  const zip = 'cache/sapling-tree-gen-v1.3.4.zip';
  mkdirSync('cache', { recursive: true });
  if (!existsSync(zip)) {
    const response = await fetch(`${SAPLING}?repository=%2Fapi%2Fv1%2Fextensions%2F&blender_version_min=5.2.0`);
    if (!response.ok) throw new Error(`Sapling download: HTTP ${String(response.status)}`);
    const data = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== SAPLING_SHA256) throw new Error('Sapling zip: sha256 mismatch');
    writeFileSync(zip, data);
  }
  env.BLENDER_USER_RESOURCES = resolve('cache/blender-user');
  if (!existsSync('cache/blender-user/extensions/user_default/sapling_tree_gen')) {
    run(blender, ['-b', '--factory-startup', '--command', 'extension', 'install-file', '-r', 'user_default', '--enable', zip]);
  }
  run(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', 'src/trees.py']);
  run('ktx', ['--version']);
  run(process.execPath, [cli, 'uastc', 'out/trees.raw.glb', 'out/trees.normals.glb', '--slots', 'normalTexture', '--jobs', '2']);
  run(process.execPath, [cli, 'etc1s', 'out/trees.normals.glb', 'out/trees.ktx2.glb', '--jobs', '2']);
  run(process.execPath, [cli, 'meshopt', 'out/trees.ktx2.glb', 'out/trees.optimized.glb', '--quantize-position', '16']);
  mkdirSync('../game/public', { recursive: true });
  copyFileSync('out/trees.optimized.glb', '../game/public/trees.glb');
  console.log(`trees: ${((performance.now() - started) / 1000).toFixed(1)} s`);
} else if (process.argv[2] === 'car') {
  mkdirSync('../game/public', { recursive: true });
  copyFileSync('../assets/models/rc-car/rc-car.glb', '../game/public/rc-car.glb');
} else {
  run('ktx', ['--version']);
  run(process.execPath, [cli, 'uastc', 'out/world.baked.glb', 'out/world.normals.glb', '--slots', 'normalTexture', '--jobs', '2']);
  run(process.execPath, [cli, 'etc1s', 'out/world.normals.glb', 'out/world.ktx2.glb', '--jobs', '2']);
  run(process.execPath, [cli, 'optimize', 'out/world.ktx2.glb', 'out/world.merged.glb',
    '--compress', 'false', '--texture-compress', 'false', '--join-named', 'false',
    '--palette', 'false', '--simplify', 'false', '--prune-attributes', 'false']);
  run(process.execPath, [cli, 'meshopt', 'out/world.merged.glb', 'out/world.optimized.glb', '--quantize-position', '16']);
  mkdirSync('../game/public/basis', { recursive: true });
  for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
    copyFileSync(`../game/node_modules/three/examples/jsm/libs/basis/${file}`, `../game/public/basis/${file}`);
  }
  copyFileSync('out/world.optimized.glb', '../game/public/world.glb');
  copyFileSync('out/collision.bin', '../game/public/collision.bin');
  copyFileSync('out/buildings.json', '../game/public/buildings.json');
  copyFileSync('out/trees.json', '../game/public/trees.json');
}
