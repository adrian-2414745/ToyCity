import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';

const ktxDirectory = 'C:/Program Files/KTX-Software/bin';
const env = { ...process.env };
if (existsSync(`${ktxDirectory}/ktx.exe`)) env.PATH = `${ktxDirectory};${env.PATH ?? ''}`;

function run(executable: string, args: string[]): void {
  const result = spawnSync(executable, args, { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.argv[2] === 'bake') {
  run(env.BLENDER_BIN ?? 'D:/blender-5.2.0-windows-x64/blender.exe',
    ['-b', '--factory-startup', '--python-exit-code', '1', '--python', 'src/materials.py']);
} else if (process.argv[2] === 'car') {
  mkdirSync('../game/public', { recursive: true });
  copyFileSync('../assets/models/rc-car/rc-car.glb', '../game/public/rc-car.glb');
} else {
  const cli = 'node_modules/@gltf-transform/cli/bin/cli.js';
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
}
