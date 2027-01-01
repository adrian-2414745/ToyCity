const panel = document.createElement('div');
panel.style.cssText =
  'position:fixed;top:0;right:0;width:320px;height:100%;background:rgba(20,20,24,0.9);color:#eee;font:12px monospace;overflow:auto;display:none;box-sizing:border-box;padding:8px;z-index:10';
document.body.appendChild(panel);

export const devPanelContent = panel;

window.addEventListener('keydown', (e) => {
  if (e.code === 'Backquote') {
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  }
});
