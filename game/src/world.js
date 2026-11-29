// Skywright world: the terrain, the challenge definitions and every spawn
// helper that turns a toolbar click into real physics bodies. No drawing here.
import { CHALLENGES, FIELD, PHYS } from './config.js';
import { KIND, CTYPE } from './physics.js';

export const EVENT_SNAP = 1;
export const EVENT_IMPACT = 2;
export const EVENT_WIN = 4;
export const EVENT_CART = 8;

/**
 * Terrain for a given logical height H. Two grassy plateaus with a river gap
 * between them, a high ledge on the right for the Sky Lift flag, and a
 * cottage hill on the left. Segments are {x1,y1,x2,y2, kind}.
 */
export function buildTerrain(H) {
  const groundY = H - 80;
  const segs = [
    { x1: -40, y1: groundY, x2: 430, y2: groundY, kind: 'ground' },
    { x1: 850, y1: groundY, x2: 1320, y2: groundY, kind: 'ground' },
    { x1: 430, y1: groundY, x2: 470, y2: H - 18, kind: 'bank' },
    { x1: 810, y1: H - 18, x2: 850, y2: groundY, kind: 'bank' },
    { x1: 470, y1: H - 18, x2: 810, y2: H - 18, kind: 'riverbed' },
    { x1: 960, y1: 300, x2: 1200, y2: 300, kind: 'ledge' },
    { x1: 960, y1: 300, x2: 960, y2: 380, kind: 'cliff' },
    { x1: 1200, y1: 300, x2: 1200, y2: 380, kind: 'cliff' },
  ];
  return {
    segs,
    groundY,
    waterY: H - 34,
    waterX1: 470,
    waterX2: 810,
    flagBridge: { x: 900, y: groundY },
    flagLift: { x: 1080, y: 300 },
    cartStart: { x: 120, y: groundY - 30 },
    chestStart: { x: 640, y: groundY - 40 },
  };
}

export function createWorld(phys) {
  let challengeId = 0;
  let H = 720;
  let terrain = buildTerrain(H);
  let state = freshState();

  function freshState() {
    return {
      challengeId,
      running: false,
      slowmo: false,
      wind: 0,
      snap: 16,
      elapsed: 0,
      surviveLeft: 0,
      surviving: false,
      won: false,
      winText: '',
      cart: null,
      chest: null,
      score: 0,
      bestHeight: 0,
      partsBuilt: 0,
      message: '',
      messageT: 0,
    };
  }

  function layout(height) {
    H = height;
    terrain = buildTerrain(H);
  }

  function reset(challenge) {
    challengeId = challenge ?? state.challengeId;
    phys.clear();
    state = freshState();
    state.challengeId = challengeId;
    if (challengeId === 2) spawnChest();
    state.message = CHALLENGES[challengeId].goal;
    state.messageT = 6;
    return state;
  }

  /** The brass chest the Sky Lift challenge must get onto the ledge. */
  function spawnChest() {
    const c = { x: terrain.chestStart.x, y: terrain.chestStart.y };
    const s = 17;
    const pts = [
      phys.addPoint(c.x - s, c.y - s, { kind: KIND.CRATE, mass: 2.2, r: 5 }),
      phys.addPoint(c.x + s, c.y - s, { kind: KIND.CRATE, mass: 2.2, r: 5 }),
      phys.addPoint(c.x + s, c.y + s, { kind: KIND.CRATE, mass: 2.2, r: 5 }),
      phys.addPoint(c.x - s, c.y + s, { kind: KIND.CRATE, mass: 2.2, r: 5 }),
    ];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    for (const [a, b] of edges) phys.addConstraint(pts[a], pts[b], CTYPE.ROD, { stiff: 1, breakAt: 0.5 });
    state.chest = { pts, cx: c.x, cy: c.y };
    return state.chest;
  }

  /** A two-wheeled cart with a little wooden body, for the bridge test. */
  function spawnCart() {
    const g = terrain.groundY;
    const x = terrain.cartStart.x;
    const w1 = phys.addPoint(x - 26, g - 14, { kind: KIND.WHEEL, mass: 1.4, r: 14 });
    const w2 = phys.addPoint(x + 26, g - 14, { kind: KIND.WHEEL, mass: 1.4, r: 14 });
    const b1 = phys.addPoint(x - 26, g - 44, { kind: KIND.WOOD, mass: 1, r: 4 });
    const b2 = phys.addPoint(x + 26, g - 44, { kind: KIND.WOOD, mass: 1, r: 4 });
    const top = phys.addPoint(x, g - 66, { kind: KIND.WOOD, mass: 0.8, r: 4 });
    const links = [[w1, b1], [w2, b2], [b1, b2], [b1, top], [b2, top], [w1, w2]];
    for (const [a, b] of links) phys.addConstraint(a, b, CTYPE.ROD, { stiff: 1, breakAt: 0.35 });
    phys.addConstraint(w1, b2, CTYPE.ROD, { stiff: 1, breakAt: 0.35 });
    phys.addConstraint(w2, b1, CTYPE.ROD, { stiff: 1, breakAt: 0.35 });
    // A gentle push so the cart rolls on its own.
    for (const p of [w1, w2, b1, b2, top]) { p.ox = p.x - 2.2; }
    state.cart = { wheels: [w1, w2], body: [b1, b2, top] };
    return state.cart;
  }

  function spawnCrate(x, y) {
    const s = 16;
    const pts = [
      phys.addPoint(x - s, y - s, { kind: KIND.CRATE, mass: 1.6, r: 5 }),
      phys.addPoint(x + s, y - s, { kind: KIND.CRATE, mass: 1.6, r: 5 }),
      phys.addPoint(x + s, y + s, { kind: KIND.CRATE, mass: 1.6, r: 5 }),
      phys.addPoint(x - s, y + s, { kind: KIND.CRATE, mass: 1.6, r: 5 }),
    ];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]]) {
      phys.addConstraint(pts[a], pts[b], CTYPE.ROD, { stiff: 1, breakAt: 0.4 });
    }
    state.partsBuilt += 1;
    return pts;
  }

  function spawnBall(x, y) {
    const p = phys.addPoint(x, y, { kind: KIND.BALL, mass: 4.5, r: 13 });
    state.partsBuilt += 1;
    return p;
  }

  function spawnWheel(x, y) {
    const p = phys.addPoint(x, y, { kind: KIND.WHEEL, mass: 1.3, r: 15 });
    // Auto-axle: if a beam end is close, bolt the wheel to it.
    const near = phys.nearestPoint(x, y, 70);
    if (near && near !== p) phys.addConstraint(p, near, CTYPE.ROD, { stiff: 1, breakAt: 0.3 });
    state.partsBuilt += 1;
    return p;
  }

  function spawnBalloon(x, y) {
    const anchor = phys.nearestPoint(x, y, 90);
    const b = phys.addPoint(x, y - 46, { kind: KIND.BALLOON, mass: 0.5, r: 15 });
    if (anchor) phys.addConstraint(b, anchor, CTYPE.ROPE, { stiff: 0.95, breakAt: PHYS.breakRope });
    // No anchor nearby: the balloon simply floats free on its own.
    state.partsBuilt += 1;
    return b;
  }

  function spawnThruster(x, y, angle) {
    const anchor = phys.nearestPoint(x, y, 90);
    const t = phys.addPoint(x, y, { kind: KIND.THRUSTER, mass: 0.9, r: 9, angle });
    if (anchor && anchor !== t) phys.addConstraint(t, anchor, CTYPE.ROD, { stiff: 1, breakAt: 0.3 });
    state.partsBuilt += 1;
    return t;
  }

  /** Tallest live structure point above the ground (for the tower trial). */
  function towerHeight() {
    let top = terrain.groundY;
    for (const p of phys.points) {
      if (p.dead || p.fixed) continue;
      if (p.y < top) top = p.y;
    }
    return Math.max(0, terrain.groundY - top);
  }

  function step(dt, onImpact) {
    // The test cart is wind-up motorised: its wheels keep a gentle drive
    // (capped speed) so the challenge is whether the bridge holds, not
    // whether the player gave it a hard enough shove.
    if (state.cart) {
      for (const w of state.cart.wheels) {
        if (!w.dead && w.x - w.ox < 2.4) w.fx += 120;
      }
    }
    const res = phys.step(terrain.segs, FIELD.width, H, onImpact);
    state.elapsed += dt;
    if (state.messageT > 0) state.messageT -= dt;
    const h = towerHeight();
    if (h > state.bestHeight) state.bestHeight = h;
    let events = 0;
    if (res.snapped.length > 0) events |= EVENT_SNAP;
    // Challenge win checks.
    if (!state.won && state.cart) {
      const cx = (state.cart.wheels[0].x + state.cart.wheels[1].x) / 2;
      const cy = (state.cart.wheels[0].y + state.cart.wheels[1].y) / 2;
      if (cx > terrain.flagBridge.x - 30 && cy < terrain.groundY + 30 && cy > terrain.groundY - 90) {
        state.won = true;
        state.winText = 'BRIDGE CROSSED! The cart reached the golden flag.';
        events |= EVENT_WIN;
      }
    }
    if (!state.won && state.chest) {
      const cx = state.chest.pts.reduce((s, p) => s + p.x, 0) / 4;
      const cy = state.chest.pts.reduce((s, p) => s + p.y, 0) / 4;
      if (cx > 960 && cx < 1200 && cy < 300 && cy > 180) {
        state.won = true;
        state.winText = 'SKY LIFT DONE! The chest rests on the high ledge.';
        events |= EVENT_WIN;
      }
    }
    if (state.surviving) {
      state.surviveLeft -= dt;
      if (state.surviveLeft <= 0) {
        state.surviving = false;
        const hNow = towerHeight();
        if (hNow > 260) {
          state.won = true;
          state.winText = `TOWER STOOD! ${Math.round(hNow)} px tall after 10 seconds.`;
        } else {
          state.winText = `Tower fell to ${Math.round(hNow)} px — build taller and try again.`;
          state.message = state.winText;
          state.messageT = 5;
        }
        events |= EVENT_WIN;
      }
    }
    if (state.won) state.score = Math.max(state.score, Math.round(state.bestHeight) + state.partsBuilt * 10);
    return events;
  }

  return {
    phys,
    get state() { return state; },
    get terrain() { return terrain; },
    get H() { return H; },
    layout, reset, spawnCrate, spawnBall, spawnWheel, spawnBalloon, spawnThruster,
    spawnCart, spawnChest, towerHeight, step,
  };
}
