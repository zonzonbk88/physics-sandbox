// Skywright input: mouse building on the canvas plus keyboard shortcuts.
// All positions are converted into the 1280-wide logical playfield. The module
// only reports intent (clicks, drags, keys); main.js decides what to build.
import { FIELD, TOOLS } from './config.js';

export function createInput(canvas, view) {
  const keys = new Set();
  const queue = [];
  let mouse = { x: 0, y: 0, down: false, downX: 0, downY: 0, moved: false };

  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);
    return { x: px / view.scale, y: py / view.scale };
  }

  canvas.addEventListener('mousedown', (e) => {
    const p = toLogical(e);
    mouse = { x: p.x, y: p.y, down: true, downX: p.x, downY: p.y, moved: false };
    queue.push({ type: 'down', x: p.x, y: p.y });
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = toLogical(e);
    if (mouse.down && Math.hypot(p.x - mouse.downX, p.y - mouse.downY) > 4) mouse.moved = true;
    mouse.x = p.x;
    mouse.y = p.y;
    queue.push({ type: 'move', x: p.x, y: p.y, down: mouse.down });
  });
  window.addEventListener('mouseup', (e) => {
    if (!mouse.down) return;
    const p = toLogical(e);
    queue.push({ type: 'up', x: p.x, y: p.y, moved: mouse.moved, downX: mouse.downX, downY: mouse.downY });
    mouse.down = false;
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    queue.push({ type: 'key', key: e.key.toLowerCase() });
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(e.key.toLowerCase())) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function takeEvents() {
    return queue.splice(0, queue.length);
  }

  /** Toolbar hit-test: which tool button (if any) sits at logical (x, y). */
  function toolAt(x, y, H) {
    const ty = H - FIELD.toolbarH;
    if (y < ty + 10 || y > ty + 52) return null;
    let bx = 12;
    for (const t of TOOLS) {
      if (x >= bx && x <= bx + 92) return t.id;
      bx += 99;
    }
    return null;
  }

  /** Top-bar challenge tab hit-test. */
  function challengeAt(x, y) {
    if (y < 8 || y > 38) return null;
    let bx = 470;
    for (let i = 0; i < 4; i += 1) {
      if (x >= bx && x <= bx + 104) return i;
      bx += 112;
    }
    return null;
  }

  /** Action buttons in the toolbar (TEST CART / SURVIVE / RESET). */
  function actionAt(x, y, H) {
    const ty = H - FIELD.toolbarH;
    if (y < ty + 10 || y > ty + 52) return null;
    let bx = 12 + 8 * 99 + 6;
    const labels = ['cart', 'survive', 'reset'];
    for (const label of labels) {
      if (x >= bx && x <= bx + 108) return label;
      bx += 116;
    }
    return null;
  }

  return { takeEvents, toolAt, challengeAt, actionAt, get mouse() { return mouse; } };
}
