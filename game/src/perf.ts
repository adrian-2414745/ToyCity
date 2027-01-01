import type { WebGPURenderer } from 'three/webgpu';

const el = document.createElement('div');
el.style.cssText =
  'position:fixed;top:8px;left:8px;padding:4px 8px;background:rgba(0,0,0,0.6);color:#0f0;font:12px monospace;white-space:pre;pointer-events:none;z-index:5';
document.body.appendChild(el);

let frames = 0;
let elapsed = 0;

export function updatePerf(renderer: WebGPURenderer, dt: number): void {
  frames++;
  elapsed += dt;
  if (elapsed < 0.5) return;
  const fps = frames / elapsed;
  const ms = (elapsed * 1000) / frames;
  const info = renderer.info.render;
  el.textContent = `fps ${fps.toFixed(0)}\nframe ${ms.toFixed(2)} ms\ndraw calls ${info.drawCalls.toString()}\ntriangles ${info.triangles.toString()}`;
  frames = 0;
  elapsed = 0;
}
