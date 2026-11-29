// Skywright boot and main loop: input is read every frame, the world advances
// in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between title and play; building happens with the mouse while the world is
// paused or running, exactly like a real sandbox.
//
// ?shot=cover|motion|build|collapse stages a deterministic scene instead of
// running the loop, paints it twice and sets window.__shotReady.
// ?selftest=1 runs a scripted build-and-collapse check and reports it on
// window.__selftest (and document.title) for automated verification.
import { FIELD, STEP, TOOL, TOOLS, CHALLENGES } from './config.js';
import { createRandom } from './rng.js';
import { createPhysics, KIND, CTYPE } from './physics.js';
import { createWorld, EVENT_SNAP, EVENT_WIN } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const selftest = params.get('selftest') === '1';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const phys = createPhysics();
const world = createWorld(phys);
const renderer = createRenderer(canvas);
const audio = createAudio();
const random = createRandom(seed);

const H = renderer.resize();
world.layout(H);
world.reset(0);

const particles = [];
let screen = 'title';
let tool = TOOL.BEAM;
let thrusterAngle = -Math.PI / 2;
let drag = { active: false, x1: 0, y1: 0, x2: 0, y2: 0, startPoint: null };
let accumulator = 0;
let last = performance.now();

function announce(msg) { status.textContent = msg; }

function snapVal(v) {
  if (!world.state.snap) return v;
  return Math.round(v / world.state.snap) * world.state.snap;
}

function burst(x, y, kind, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = random() * Math.PI * 2;
    const s = speed * (0.4 + random() * 0.8);
    particles.push({
      kind, x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
      life: 0.5 + random() * 0.5, maxLife: 1,
      size: 2 + random() * 4,
    });
  }
  if (particles.length > 320) particles.splice(0, particles.length - 320);
}

function onImpact(p, x, y, speed) {
  audio.thud(speed);
  if (speed > 240) {
    burst(x, y, 'dust', Math.min(10, Math.floor(speed / 40)), 60);
    if (speed > 520) renderer.addShake(Math.min(8, speed / 90));
  }
  if (y > world.terrain.waterY - 4 && x > world.terrain.waterX1 && x < world.terrain.waterX2) {
    burst(x, world.terrain.waterY, 'splash', 6, 90);
  }
}

function startGame() {
  screen = 'play';
  world.state.running = true;
  announce('Skywright. Build with the toolbar, Space runs or pauses the world.');
}

function applyToolDown(x, y) {
  audio.unlock();
  if (screen === 'title') { startGame(); return; }
  const Hh = renderer.view.h;
  const ch = input.challengeAt(x, y);
  if (ch !== null && y < FIELD.topbarH) {
    world.reset(ch);
    announce(CHALLENGES[ch].goal);
    return;
  }
  const action = input.actionAt(x, y, Hh);
  if (action === 'cart') { world.spawnCart(); announce('Cart rolling!'); return; }
  if (action === 'survive') {
    world.state.surviving = true;
    world.state.surviveLeft = 10;
    announce('Survive 10 seconds!');
    return;
  }
  if (action === 'reset') { world.reset(world.state.challengeId); announce('World reset.'); return; }
  const t = input.toolAt(x, y, Hh);
  if (t) { tool = t; announce(`Tool: ${t}.`); return; }
  if (y > Hh - FIELD.toolbarH || y < FIELD.topbarH + 2) return;
  const sx = snapVal(x);
  const sy = snapVal(y);
  if (tool === TOOL.BEAM || tool === TOOL.ROPE) {
    const near = phys.nearestPoint(sx, sy, 26);
    drag.active = true;
    drag.x1 = near ? near.x : sx;
    drag.y1 = near ? near.y : sy;
    drag.x2 = sx;
    drag.y2 = sy;
    drag.startPoint = near;
  } else if (tool === TOOL.WHEEL) {
    world.spawnWheel(sx, sy);
  } else if (tool === TOOL.BALLOON) {
    world.spawnBalloon(sx, sy);
  } else if (tool === TOOL.THRUSTER) {
    world.spawnThruster(sx, sy, thrusterAngle);
  } else if (tool === TOOL.CRATE) {
    world.spawnCrate(sx, sy);
  } else if (tool === TOOL.BALL) {
    world.spawnBall(sx, sy);
  } else if (tool === TOOL.ERASE) {
    const p = phys.nearestPoint(sx, sy, 26);
    if (p) { phys.removePoint(p); burst(p.x, p.y, 'dust', 8, 60); }
  }
}

function applyToolUp(x, y, moved) {
  if (!drag.active) return;
  const sx = snapVal(x);
  const sy = snapVal(y);
  const type = tool === TOOL.ROPE ? CTYPE.ROPE : CTYPE.BEAM;
  if (moved && Math.hypot(sx - drag.x1, sy - drag.y1) > 18) {
    let a = drag.startPoint;
    if (!a) a = phys.addPoint(drag.x1, drag.y1, { kind: KIND.WOOD, r: 4 });
    let b = phys.nearestPoint(sx, sy, 26);
    if (!b) b = phys.addPoint(sx, sy, { kind: KIND.WOOD, r: 4 });
    if (a !== b) {
      phys.addConstraint(a, b, type, { stiff: type === CTYPE.ROPE ? 0.9 : 0.95 });
      world.state.partsBuilt += 1;
    }
  }
  drag.active = false;
}

function handleKey(key) {
  audio.unlock();
  if (key === ' ') {
    if (screen === 'title') { startGame(); return; }
    world.state.running = !world.state.running;
    announce(world.state.running ? 'Running.' : 'Paused.');
    return;
  }
  if (screen !== 'play') return;
  if (key === 'g') { world.state.snap = world.state.snap ? 0 : 16; return; }
  if (key === 'r') { thrusterAngle += Math.PI / 4; return; }
  if (key === 'm') { audio.toggle(); return; }
  if (key === 'backspace') { world.reset(world.state.challengeId); return; }
  if (key === 'c') { world.spawnCart(); return; }
  if (key === 'v') { world.state.surviving = true; world.state.surviveLeft = 10; return; }
  if (key === 'arrowleft') { world.state.wind = Math.max(-1, world.state.wind - 0.25); phys.wind = world.state.wind; return; }
  if (key === 'arrowright') { world.state.wind = Math.min(1, world.state.wind + 0.25); phys.wind = world.state.wind; return; }
  const toolByKey = TOOLS.find((t) => t.key === key);
  if (toolByKey) tool = toolByKey.id;
}

let brokenSeen = 0;

function stepWorld(dt) {
  const events = world.step(dt, onImpact);
  const brokenNow = phys.constraints.filter((c) => c.broken).length;
  if (brokenNow < brokenSeen) brokenSeen = brokenNow; // world was reset
  if (brokenNow > brokenSeen) {
    // Freshly snapped joints: sparks + dust at the newest break.
    const fresh = phys.constraints.filter((c) => c.broken).slice(-(brokenNow - brokenSeen));
    for (const c of fresh) {
      burst((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2, 'spark', 8, 160);
      burst((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2, 'dust', 6, 50);
    }
    audio.snap();
    renderer.addShake(3);
  }
  brokenSeen = brokenNow;
  if (events & EVENT_SNAP) audio.creak();
  if (events & EVENT_WIN) {
    audio.win();
    announce(world.state.winText);
  }
  // Strain creaks: any beam near its limit groans.
  for (const c of phys.liveConstraints()) {
    if (c.type === 'beam' && c.stress > 0.11) { audio.creak(); break; }
  }
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 300 * dt;
    pt.vx *= 0.99;
  }
}

function runShot(name) {
  const scene = stageShot(name, world, phys, random);
  world.state.running = true;
  let painted = 0;
  function paint() {
    renderer.draw({ world, parts: particles, tool, drag: scene.drag || { active: false }, t: scene.t, screen: scene.screen });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runSelftest() {
  // Scripted play-through: build a tower, run physics, drop a ball, check
  // collapse and the bridge-cart win path. Results on window.__selftest.
  const results = {};
  try {
    world.reset(1);
    // Build a small tower of beams through the real API.
    const g = world.terrain.groundY;
    let prev = null;
    for (let i = 0; i < 5; i += 1) {
      const a = phys.addPoint(200, g - 4 - i * 40, { kind: KIND.WOOD, r: 4 });
      const b = phys.addPoint(252, g - 4 - i * 40, { kind: KIND.WOOD, r: 4 });
      phys.addConstraint(a, b, CTYPE.BEAM);
      if (prev) {
        phys.addConstraint(prev[0], a, CTYPE.BEAM);
        phys.addConstraint(prev[1], b, CTYPE.BEAM);
        phys.addConstraint(prev[0], b, CTYPE.BEAM);
      }
      prev = [a, b];
    }
    const before = phys.livePoints().length;
    for (let i = 0; i < 240; i += 1) world.step(STEP, () => {});
    const height = world.towerHeight();
    // Drop an iron ball on the tower and keep stepping: joints must snap.
    const ball = phys.addPoint(226, g - 320, { kind: KIND.BALL, mass: 5, r: 13 });
    void ball;
    let snapped = 0;
    for (let i = 0; i < 300; i += 1) {
      const ev = world.step(STEP, () => {});
      if (ev & EVENT_SNAP) snapped += 1;
    }
    const broken = phys.constraints.filter((c) => c.broken).length;
    // Bridge + cart win path: a truss deck (roadway on top, lower chord
    // hanging beneath it, diagonals between), as the challenge asks the
    // player to build — a single chain of beams sags and snaps under the
    // cart, and a truss above the roadway would block the cart's body.
    world.reset(1);
    const deckTop = [];
    const deckBot = [];
    for (let i = 0; i <= 8; i += 1) {
      const x = 420 + i * 55;
      deckTop.push(phys.addPoint(x, g, { kind: KIND.WOOD, r: 4 }));
      deckBot.push(phys.addPoint(x, g + 44, { kind: KIND.WOOD, r: 4 }));
      if (i > 0) {
        phys.addConstraint(deckTop[i - 1], deckTop[i], CTYPE.BEAM);
        phys.addConstraint(deckBot[i - 1], deckBot[i], CTYPE.BEAM);
        phys.addConstraint(deckTop[i - 1], deckBot[i], CTYPE.BEAM);
        phys.addConstraint(deckBot[i - 1], deckTop[i], CTYPE.BEAM);
      }
      phys.addConstraint(deckTop[i], deckBot[i], CTYPE.BEAM);
    }
    const aL = deckTop[0];
    const aR = deckTop[8];
    aL.fixed = true;
    aL.inv = 0;
    aR.fixed = true;
    aR.inv = 0;
    world.spawnCart();
    let won = false;
    for (let i = 0; i < 60 * 14; i += 1) {
      const ev = world.step(STEP, () => {});
      if (ev & EVENT_WIN) { won = true; break; }
    }
    results.pointsBefore = before;
    results.towerHeight = Math.round(height);
    results.snappedSteps = snapped;
    results.brokenConstraints = broken;
    results.bridgeCartWon = won;
    results.cartX = world.state.cart ? Math.round((world.state.cart.wheels[0].x + world.state.cart.wheels[1].x) / 2) : -1;
    results.pass = height > 100 && broken > 0 && won === true;
    // Paint one frame so a screenshot of the selftest also works.
    world.state.running = true;
    renderer.draw({ world, parts: particles, tool, drag: { active: false }, t: 5, screen: 'play' });
  } catch (err) {
    results.pass = false;
    results.error = String(err && err.message ? err.message : err);
  }
  window.__selftest = results;
  document.title = `SELFTEST ${results.pass ? 'PASS' : 'FAIL'} ${JSON.stringify(results)}`;
}

const input = createInput(canvas, renderer.view);

function runGame() {
  function frame(now) {
    requestAnimationFrame(frame);
    const dtReal = Math.min((now - last) / 1000, 0.25);
    last = now;
    for (const ev of input.takeEvents()) {
      if (ev.type === 'down') applyToolDown(ev.x, ev.y);
      else if (ev.type === 'up') applyToolUp(ev.x, ev.y, ev.moved);
      else if (ev.type === 'move' && drag.active) { drag.x2 = snapVal(ev.x); drag.y2 = snapVal(ev.y); }
      else if (ev.type === 'key') handleKey(ev.key);
    }
    if (world.state.running && screen === 'play') {
      const dt = world.state.slowmo ? STEP / 3 : STEP;
      accumulator += dtReal;
      let n = 0;
      while (accumulator >= dt && n < 5) {
        stepWorld(dt);
        accumulator -= dt;
        n += 1;
      }
      if (n === 5) accumulator = 0;
    }
    renderer.draw({
      world, parts: particles, tool, drag,
      t: phys.time, screen,
    });
  }
  window.addEventListener('resize', () => {
    const h = renderer.resize();
    world.layout(h);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') world.state.running = false;
  });
  announce('Skywright. Click or press Space to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else if (selftest) runSelftest();
else runGame();
