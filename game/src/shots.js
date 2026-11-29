// Screenshot scenes behind ?shot=cover|motion|build|collapse (with &seed=N).
// Each one builds a real structure through the game's own spawn helpers, runs
// the real physics forward a fixed number of steps, and paints one frame, so
// the picture is what a short game really looks like — same seed, same frame.
import { STEP } from './config.js';
import { createRandom } from './rng.js';

function stepN(world, phys, n, onImpact) {
  for (let i = 0; i < n; i += 1) world.step(STEP, onImpact);
}

function bridgeDeck(phys, world, H) {
  const g = world.terrain.groundY;
  // A truss bridge across the river gap: roadway on top, a lower chord
  // hanging beneath it, diagonals between — nothing above the roadway to
  // block the cart that will roll across it.
  const top = [];
  const bot = [];
  const yTop = g;
  const yBot = g + 44;
  for (let i = 0; i <= 7; i += 1) {
    const x = 420 + i * 55;
    top.push(phys.addPoint(x, yTop, { kind: 'wood', r: 4 }));
    bot.push(phys.addPoint(x, yBot, { kind: 'wood', r: 4 }));
  }
  const link = (a, b, type = 'beam') => phys.addConstraint(a, b, type, { stiff: 0.95 });
  for (let i = 0; i < 7; i += 1) {
    link(top[i], top[i + 1]);
    link(bot[i], bot[i + 1]);
    link(top[i], bot[i + 1]);
    link(bot[i], top[i + 1]);
    link(top[i], bot[i]);
  }
  link(top[7], bot[7]);
  // Anchor the ends to the cliffs: the roadway's own end points are fixed,
  // so no degenerate zero-length anchor constraint is needed.
  top[0].fixed = true;
  top[0].inv = 0;
  top[7].fixed = true;
  top[7].inv = 0;
  return top;
}

function tower(phys, world, H, floors) {
  const g = world.terrain.groundY;
  const x0 = 210;
  const w = 52;
  const h = 44;
  // One continuous grid: floors+1 levels of two points each, so no two
  // points ever share a position (a link between coincident points has a
  // zero rest length and snaps on the first step).
  const levels = [];
  for (let f = 0; f <= floors; f += 1) {
    const y = g - 4 - f * h;
    levels.push([
      phys.addPoint(x0 - w / 2, y, { kind: 'wood', r: 4 }),
      phys.addPoint(x0 + w / 2, y, { kind: 'wood', r: 4 }),
    ]);
  }
  const link = (a, b) => phys.addConstraint(a, b, 'beam', { stiff: 0.95 });
  for (let f = 0; f <= floors; f += 1) {
    link(levels[f][0], levels[f][1]);
    if (f < floors) {
      link(levels[f][0], levels[f + 1][0]);
      link(levels[f][1], levels[f + 1][1]);
      link(levels[f][0], levels[f + 1][1]);
    }
  }
  return levels[floors];
}

function flyer(phys, world, H) {
  // A balloon-and-thruster flying machine: two balloons, a thruster, a crate.
  const g = world.terrain.groundY;
  const cx = 640;
  const b1 = phys.addPoint(cx - 30, g - 150, { kind: 'balloon', r: 15, mass: 0.5 });
  const b2 = phys.addPoint(cx + 30, g - 150, { kind: 'balloon', r: 15, mass: 0.5 });
  const c1 = phys.addPoint(cx - 24, g - 96, { kind: 'wood', r: 4 });
  const c2 = phys.addPoint(cx + 24, g - 96, { kind: 'wood', r: 4 });
  const th = phys.addPoint(cx, g - 84, { kind: 'thruster', r: 9, angle: -Math.PI / 2, mass: 0.9 });
  phys.addConstraint(b1, c1, 'rope');
  phys.addConstraint(b2, c2, 'rope');
  phys.addConstraint(c1, c2, 'beam');
  phys.addConstraint(c1, th, 'rod');
  phys.addConstraint(c2, th, 'rod');
  phys.addConstraint(b1, b2, 'rope');
  return { b1, b2, c1, c2, th };
}

/**
 * Stage the named scene on a fresh world. Returns { screen, t } for the
 * renderer: the ambient clock is fixed per scene so clouds, birds and smoke
 * sit in the same place every run.
 */
export function stageShot(name, world, phys, random) {
  const H = world.H;
  const g = world.terrain.groundY;
  const noop = () => {};
  world.reset(0);
  world.state.running = true;
  if (name === 'cover') {
    bridgeDeck(phys, world, H);
    world.spawnCart();
    // Start the cart already on the bridge (shift it right without adding
    // velocity) so it crosses mid-frame instead of ramming the tower.
    for (const p of [...world.state.cart.wheels, ...world.state.cart.body]) {
      p.x += 400;
      p.ox += 400;
    }
    flyer(phys, world, H);
    tower(phys, world, H, 3);
    stepN(world, phys, 150, noop);
    // Nudge the cart onto the bridge and let the flyer rise.
    return { screen: 'play', t: 14.5 };
  }
  if (name === 'motion') {
    bridgeDeck(phys, world, H);
    world.spawnCart();
    stepN(world, phys, 260, noop);
    return { screen: 'play', t: 9.2 };
  }
  if (name === 'build') {
    world.reset(1);
    tower(phys, world, H, 2);
    bridgeDeck(phys, world, H);
    stepN(world, phys, 40, noop);
    return { screen: 'play', t: 6.8, drag: { active: true, x1: 420, y1: g - 64, x2: 585, y2: g - 64 } };
  }
  if (name === 'collapse') {
    const top = tower(phys, world, H, 6);
    // Overload the tower: drop an iron ball on it and cut one joint.
    const ball = phys.addPoint(210, g - 340, { kind: 'ball', mass: 5, r: 13 });
    void ball;
    stepN(world, phys, 55, noop);
    const cons = phys.liveConstraints();
    if (cons.length > 4) cons[4].broken = true;
    stepN(world, phys, 55, noop);
    return { screen: 'play', t: 18.3 };
  }
  // Default: title-ish free play scene.
  tower(phys, world, H, 3);
  stepN(world, phys, 90, noop);
  return { screen: 'play', t: 11.0 };
}
