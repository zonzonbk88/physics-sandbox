// Skywright physics: my own verlet point-and-constraint solver.
// Points carry position and previous position (velocity is implicit); distance
// constraints are relaxed several times per step; joints snap when their strain
// passes a threshold, which is what makes structures collapse for real.
// No engine, no library — just this file.
import { PHYS, STEP } from './config.js';

export const KIND = {
  WOOD: 'wood',
  METAL: 'metal',
  WHEEL: 'wheel',
  BALLOON: 'balloon',
  THRUSTER: 'thruster',
  CRATE: 'crate',
  BALL: 'ball',
  ANCHOR: 'anchor',
};

export const CTYPE = { BEAM: 'beam', ROPE: 'rope', ROD: 'rod' };

export function createPhysics() {
  const points = [];
  const constraints = [];
  let nextId = 1;
  let wind = 0; // -1..1, set by the player; gusts add on top
  let gust = 0;
  let time = 0;

  function addPoint(x, y, opts = {}) {
    const p = {
      id: nextId++,
      x, y, ox: x, oy: y,
      fx: 0, fy: 0,
      mass: opts.mass ?? 1,
      inv: opts.fixed ? 0 : 1 / (opts.mass ?? 1),
      fixed: !!opts.fixed,
      r: opts.r ?? 4,
      kind: opts.kind ?? KIND.WOOD,
      angle: opts.angle ?? -Math.PI / 2, // thruster / balloon aim
      fuel: opts.fuel ?? Infinity,
      dead: false,
    };
    points.push(p);
    return p;
  }

  function addConstraint(a, b, type, opts = {}) {
    const rest = opts.rest ?? Math.hypot(a.x - b.x, a.y - b.y);
    const c = {
      id: nextId++,
      a, b, rest, type,
      stiff: opts.stiff ?? (type === CTYPE.ROD ? 1 : 0.9),
      breakAt: opts.breakAt ?? (type === CTYPE.BEAM ? PHYS.breakBeam : type === CTYPE.ROPE ? PHYS.breakRope : PHYS.breakRod),
      stress: 0,
      broken: false,
      dead: false,
    };
    constraints.push(c);
    return c;
  }

  /** A beam between two points, optionally reusing existing nearby points. */
  function addBeam(ax, ay, bx, by) {
    const a = addPoint(ax, ay, { kind: KIND.WOOD });
    const b = addPoint(bx, by, { kind: KIND.WOOD });
    const c = addConstraint(a, b, CTYPE.BEAM);
    return { a, b, c };
  }

  function removePoint(p) {
    p.dead = true;
    for (const c of constraints) if (c.a === p || c.b === p) c.dead = true;
  }

  function removeConstraint(c) { c.dead = true; }

  function livePoints() { return points.filter((p) => !p.dead); }
  function liveConstraints() { return constraints.filter((c) => !c.dead && !c.broken); }

  /** Nearest live point within `radius` of (x, y), or null. */
  function nearestPoint(x, y, radius) {
    let best = null;
    let bestD = radius * radius;
    for (const p of points) {
      if (p.dead) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function integrate(dt) {
    const g = PHYS.gravity;
    const w = wind * PHYS.windMax + gust;
    for (const p of points) {
      if (p.dead || p.fixed) continue;
      const vx = (p.x - p.ox) * PHYS.damping;
      const vy = (p.y - p.oy) * PHYS.damping;
      p.ox = p.x;
      p.oy = p.y;
      let ax = p.fx * p.inv + w * 0.12 * p.inv;
      let ay = p.fy * p.inv + g;
      if (p.kind === KIND.BALLOON) ay -= PHYS.balloonLift * p.inv;
      if (p.kind === KIND.THRUSTER && p.fuel > 0) {
        ax += Math.cos(p.angle) * PHYS.thrusterForce * p.inv;
        ay += Math.sin(p.angle) * PHYS.thrusterForce * p.inv;
        p.fuel -= dt;
      }
      p.x += vx + ax * dt * dt;
      p.y += vy + ay * dt * dt;
      p.fx = 0;
      p.fy = 0;
    }
  }

  function solveConstraints() {
    // Strain is measured BEFORE each correction: after the solver runs, every
    // joint looks relaxed even when the load that just hit it was huge. The
    // peak pre-correction strain is what snaps a joint for real.
    for (const c of constraints) c.peakStrain = 0;
    for (let iter = 0; iter < PHYS.iterations; iter += 1) {
      for (const c of constraints) {
        if (c.dead || c.broken) continue;
        const { a, b } = c;
        if (a.dead || b.dead) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const strain = Math.abs(dist - c.rest) / Math.max(c.rest, 1);
        if (strain > c.peakStrain) c.peakStrain = strain;
        const diff = (dist - c.rest) / dist;
        // Ropes only resist stretching, never compression.
        if (c.type === CTYPE.ROPE && diff < 0) continue;
        const wSum = a.inv + b.inv;
        if (wSum === 0) continue;
        const k = c.stiff * 0.5;
        const ox = dx * diff * k;
        const oy = dy * diff * k;
        const fa = a.inv / wSum;
        const fb = b.inv / wSum;
        if (!a.fixed) { a.x += ox * 2 * fa; a.y += oy * 2 * fa; }
        if (!b.fixed) { b.x -= ox * 2 * fb; b.y -= oy * 2 * fb; }
      }
    }
    // Snap pass: any joint whose peak strain passed its limit breaks.
    const snapped = [];
    for (const c of constraints) {
      if (c.dead || c.broken) continue;
      const { a, b } = c;
      if (a.dead || b.dead) continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      c.stress = Math.abs(dist - c.rest) / c.rest;
      if (c.peakStrain > c.breakAt) {
        c.broken = true;
        snapped.push(c);
      }
    }
    return snapped;
  }

  /** Push a point out of a segment. `nx, ny` is the push direction (unit).
   * The normal component of velocity is always zeroed: the push itself must
   * never become velocity, or a resting point gets yanked off the surface
   * every step and tears its joints apart. */
  function pushOut(p, nx, ny, depth, onImpact, ix, iy) {
    const vx0 = p.x - p.ox;
    const vy0 = p.y - p.oy;
    const vn0 = vx0 * nx + vy0 * ny;
    p.x += nx * depth;
    p.y += ny * depth;
    const keep = p.kind === KIND.WHEEL ? 0.995 : 0.86;
    p.ox = p.x - (vx0 - vn0 * nx) * keep;
    p.oy = p.y - (vy0 - vn0 * ny) * keep;
    if (Math.abs(vn0) > 90 && onImpact) onImpact(p, ix, iy, Math.abs(vn0));
  }

  /** Collide every live point with the terrain segments and the world sides. */
  function collide(segments, width, height, onImpact) {
    for (const p of points) {
      if (p.dead || p.fixed) continue;
      // World sides and ceiling: clamp position and kill the velocity into
      // the wall, or the clamp itself becomes a phantom launch.
      if (p.x < p.r) { p.x = p.r; p.ox = p.x; }
      if (p.x > width - p.r) { p.x = width - p.r; p.ox = p.x; }
      if (p.y < p.r) { p.y = p.r; p.oy = p.y; }
      for (const s of segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        const vx0 = p.x - cx;
        const vy0 = p.y - cy;
        const d = Math.hypot(vx0, vy0);
        if (s.kind === 'cliff') {
          // Thin vertical wall: radial push is right for this one.
          if (d >= p.r) continue;
          let nx = vx0;
          let ny = vy0;
          let dd = d;
          if (dd < 0.0001) { nx = 0; ny = -1; dd = 1; }
          pushOut(p, nx / dd, ny / dd, p.r - d, onImpact, cx, cy);
        } else {
          // Ground, ledge, bank, riverbed: solid earth below the line, so
          // the push is always along the surface's up-facing normal. A point
          // is lifted out when it crossed the line this step (its old
          // position was above it) — however far the step carried it — or
          // when it rests near the line. A point that simply hangs below
          // the cliff edge (its old position already under the line) is
          // left alone: yanking it up would tear the structure apart.
          let nx = -dy;
          let ny = dx;
          const nl = Math.hypot(nx, ny) || 1;
          nx /= nl;
          ny /= nl;
          if (ny > 0) { nx = -nx; ny = -ny; }
          const along = vx0 * nx + vy0 * ny;
          const sdOld = (p.ox - s.x1) * nx + (p.oy - s.y1) * ny;
          const onSegment = t > 0 && t < 1;
          if (along < p.r && (onSegment ? sdOld >= 0 || d < p.r : d < p.r)) {
            pushOut(p, nx, ny, p.r - along, onImpact, cx, cy);
          }
        }
      }
      // Beams and rods are solid too: wheels and balls must be able to roll
      // and rest on a player-built deck. (Ropes are not solid.) A fast point
      // can cross a thin beam in one step, so a crossing of the beam's line
      // counts as a hit as well as plain closeness. The load is shared with
      // the beam's endpoints — otherwise a ball could sit on a deck forever
      // without the structure feeling any of its weight.
      for (const c of constraints) {
        if (c.dead || c.broken || c.type === CTYPE.ROPE) continue;
        if (c.a === p || c.b === p) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = c.a.x + dx * t;
        const cy = c.a.y + dy * t;
        let px = p.x - cx;
        let py = p.y - cy;
        let d = Math.hypot(px, py);
        const rr = p.r + 4;
        const shareLoad = (nx, ny, depth) => {
          // Push the point out (with its velocity kill) and press the beam's
          // endpoints down a little, moving their old positions with them so
          // the load is a steady press, not a velocity kick. A hard impact
          // also hands the beam real momentum: each endpoint gains a share
          // of the point's incoming normal velocity, so a dropped iron ball
          // genuinely hammers the joints it lands on.
          const vn0 = (p.x - p.ox) * nx + (p.y - p.oy) * ny;
          pushOut(p, nx, ny, depth * 0.85, onImpact, cx, cy);
          const share = depth * 0.075;
          for (const e of [c.a, c.b]) {
            if (e.fixed) continue;
            e.x += nx * share;
            e.y += ny * share;
            e.ox += nx * share;
            e.oy += ny * share;
            if (vn0 < -5) {
              // A real impact (over ~300 px/s): a rolling wheel's gentle
              // sink is only a couple of px/step and must not hammer the
              // deck apart one step at a time.
              const kick = Math.max(-8, vn0 * 0.8 * (p.mass / (p.mass + e.mass)));
              e.ox -= nx * kick;
              e.oy -= ny * kick;
            }
          }
        };
        if (d < rr) {
          if (d < 0.0001) { px = 0; py = -1; d = 1; }
          shareLoad(px / d, py / d, rr - d);
        } else if (t > 0 && t < 1) {
          const bl = Math.sqrt(len2);
          const nx = -dy / bl;
          const ny = dx / bl;
          const offOld = (p.ox - c.a.x) * nx + (p.oy - c.a.y) * ny;
          const offNew = (p.x - c.a.x) * nx + (p.y - c.a.y) * ny;
          if (offOld * offNew < 0 && Math.abs(offNew) < rr + 8) {
            const sgn = offNew >= 0 ? 1 : -1;
            shareLoad(nx * sgn, ny * sgn, rr - Math.abs(offNew));
          }
        }
      }
      // Pit floor: below the terrain the world still has a floor.
      if (p.y > height - p.r) {
        p.y = height - p.r;
        const vy = p.y - p.oy;
        if (vy > 90 && onImpact) onImpact(p, p.x, height, vy);
        p.oy = p.y;
      }
    }
  }

  /** One fixed step. Returns snapped constraints and impact events. */
  function step(segments, width, height, onImpact) {
    time += STEP;
    // Slow breathing gust, deterministic in `time`.
    gust = Math.sin(time * 0.7) * 30 + Math.sin(time * 1.7 + 1.3) * 18;
    integrate(STEP);
    const snapped = solveConstraints();
    collide(segments, width, height, onImpact);
    // Prune dead entries occasionally so long sessions stay fast.
    if ((points.length > 0 && points.filter((p) => p.dead).length > 60) || constraints.filter((c) => c.dead).length > 60) {
      for (let i = points.length - 1; i >= 0; i -= 1) if (points[i].dead) points.splice(i, 1);
      for (let i = constraints.length - 1; i >= 0; i -= 1) if (constraints[i].dead) constraints.splice(i, 1);
    }
    return { snapped };
  }

  function clear() {
    points.length = 0;
    constraints.length = 0;
    nextId = 1;
    time = 0;
  }

  return {
    points, constraints,
    get wind() { return wind; },
    set wind(v) { wind = Math.max(-1, Math.min(1, v)); },
    get gust() { return gust; },
    get time() { return time; },
    addPoint, addConstraint, addBeam, removePoint, removeConstraint,
    nearestPoint, livePoints, liveConstraints, step, clear,
  };
}
