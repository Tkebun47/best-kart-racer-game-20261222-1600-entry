// input.js — keyboard driving (arrows/WASD, Shift drift, Space item,
// P/Esc pause) and mouse clicks mapped into the 1280x720 stage.

export function createInput(canvas, handlers) {
  const keys = new Set();
  const input = { steer: 0, accel: false, brake: false, drift: false };
  let mouse = { x: -1, y: -1 };

  function refresh() {
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    input.steer = (right ? 1 : 0) - (left ? 1 : 0);
    input.accel = keys.has('ArrowUp') || keys.has('KeyW');
    input.brake = keys.has('ArrowDown') || keys.has('KeyS');
    input.drift = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    refresh();
    if (e.code === 'Space') handlers.onUseItem();
    if (e.code === 'Enter') handlers.onConfirm();
    if (e.code === 'KeyM') handlers.onMute();
    if (e.code === 'KeyR') handlers.onRestart();
    if (e.code === 'KeyP' || e.code === 'Escape') handlers.onPause();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    refresh();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    refresh();
  });

  function toStage(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
  }
  canvas.addEventListener('mousemove', (e) => { mouse = toStage(e); });
  canvas.addEventListener('mousedown', (e) => {
    mouse = toStage(e);
    handlers.onClick(mouse.x, mouse.y);
  });
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    mouse = toStage(t);
    handlers.onClick(mouse.x, mouse.y);
    e.preventDefault();
  }, { passive: false });

  return {
    input,
    get mouse() { return mouse; },
    inside(rect) {
      return mouse.x >= rect.x && mouse.x <= rect.x + rect.w &&
        mouse.y >= rect.y && mouse.y <= rect.y + rect.h;
    },
  };
}
