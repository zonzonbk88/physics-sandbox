// Skywright renderer: everything the eye sees, painted on one canvas.
// The scene is layered and alive — gradient dawn sky, drifting clouds, birds,
// two parallax mountain ridges, swaying hills and trees, a cottage with curling
// chimney smoke, falling leaves, dust motes and shimmering river water — then
// the physics world drawn with textured materials, strain colours, dust and
// sparks, and finally the HUD and build toolbar.
import { FIELD, FONT, PALETTE, TOOLS, CHALLENGES } from './config.js';
import { KIND } from './physics.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, w: 1280, h: 720, ox: 0, oy: 0 };
  let shake = 0;
  let shakeT = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const cw = Math.round(window.innerWidth * ratio);
    const ch = Math.round(window.innerHeight * ratio);
    canvas.width = cw;
    canvas.height = ch;
    view.scale = cw / FIELD.width;
    view.w = FIELD.width;
    view.h = ch / view.scale;
    view.ox = 0;
    view.oy = 0;
    return view.h;
  }

  function addShake(amount) {
    shake = Math.min(14, shake + amount);
    shakeT = 0.35;
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align = 'left', weight = 'bold') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  // ---- living scenery -------------------------------------------------
  function drawSky(t, H) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, H);
    // Sun with slow light rays.
    const sx = 1060;
    const sy = 92;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(t * 0.05) * 0.05);
    ctx.strokeStyle = 'rgba(255,243,196,0.5)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + t * 0.02;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.lineTo(Math.cos(a) * (58 + Math.sin(t + i) * 8), Math.sin(a) * (58 + Math.sin(t + i) * 8));
      ctx.stroke();
    }
    ctx.restore();
    const sg = ctx.createRadialGradient(sx, sy, 6, sx, sy, 60);
    sg.addColorStop(0, '#fffbe8');
    sg.addColorStop(0.6, PALETTE.sun);
    sg.addColorStop(1, 'rgba(255,243,196,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 60, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 317 + t * (6 + i * 2)) % 1500) - 110;
      const cy = 52 + i * 26;
      const s = 26 + (i % 3) * 9;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 1.7, s * 0.62, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - s, cy + 6, s, s * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + s, cy + 5, s * 0.9, s * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Birds crossing the sky.
    ctx.strokeStyle = 'rgba(60,50,60,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const bx = ((i * 431 + t * 26) % 1500) - 110;
      const by = 120 + i * 34 + Math.sin(t * 2 + i * 2) * 6;
      const flap = Math.sin(t * 9 + i * 3) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 9, by);
      ctx.quadraticCurveTo(bx - 3, by - 5 - flap, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 5 - flap, bx + 9, by);
      ctx.stroke();
    }
  }

  function ridge(baseY, amp, color, phase, t) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-20, baseY + 120);
    for (let x = -20; x <= FIELD.width + 20; x += 20) {
      const y = baseY - Math.abs(Math.sin(x * 0.004 + phase + t * 0.01)) * amp
        - Math.abs(Math.sin(x * 0.011 + phase * 2)) * amp * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(FIELD.width + 20, baseY + 120);
    ctx.closePath();
    ctx.fill();
  }

  function drawHills(t, H, wind) {
    ridge(H - 190, 90, PALETTE.mountainFar, 1.2, t * 0.2);
    ridge(H - 150, 70, PALETTE.mountainNear, 4.1, t * 0.3);
    // Rolling green hills, swaying with the wind.
    ctx.fillStyle = PALETTE.hill;
    ctx.beginPath();
    ctx.moveTo(0, H - 80);
    for (let x = 0; x <= FIELD.width; x += 16) {
      ctx.lineTo(x, H - 80 - Math.sin(x * 0.006 + 2) * 26 - Math.sin(x * 0.013) * 10);
    }
    ctx.lineTo(FIELD.width, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillDark;
    ctx.beginPath();
    ctx.moveTo(0, H - 80);
    for (let x = 0; x <= FIELD.width; x += 16) {
      ctx.lineTo(x, H - 66 - Math.sin(x * 0.005 + 5) * 20);
    }
    ctx.lineTo(FIELD.width, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    drawCottage(t, H, wind);
    drawTrees(t, H, wind);
    drawLeaves(t, H, wind);
    drawMotes(t, H);
  }

  function drawCottage(t, H, wind) {
    const x = 96;
    const gy = H - 80 - Math.sin(96 * 0.006 + 2) * 26 - Math.sin(96 * 0.013) * 10;
    // Walls.
    ctx.fillStyle = '#f3dfae';
    ctx.fillRect(x, gy - 58, 92, 58);
    ctx.fillStyle = '#c96f4a';
    ctx.beginPath();
    ctx.moveTo(x - 8, gy - 58);
    ctx.lineTo(x + 46, gy - 96);
    ctx.lineTo(x + 100, gy - 58);
    ctx.closePath();
    ctx.fill();
    // Door + window, warm light.
    ctx.fillStyle = '#7d5226';
    ctx.fillRect(x + 38, gy - 34, 20, 34);
    ctx.fillStyle = '#ffd977';
    ctx.fillRect(x + 12, gy - 44, 16, 14);
    ctx.fillRect(x + 66, gy - 44, 16, 14);
    // Chimney + curling smoke.
    ctx.fillStyle = '#9a8a7a';
    ctx.fillRect(x + 68, gy - 92, 12, 30);
    for (let i = 0; i < 6; i += 1) {
      const age = ((t * 0.55 + i / 6) % 1);
      const sx = x + 74 + Math.sin(age * 9 + t) * 10 * age + wind * 22 * age;
      const sy = gy - 96 - age * 62;
      ctx.fillStyle = `rgba(235,235,235,${0.55 * (1 - age)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 4 + age * 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrees(t, H, wind) {
    const spots = [[310, 0.9], [1150, 1.15], [880, 0.8], [60, 0.7]];
    for (const [bx, s] of spots) {
      const gy = H - 80 - Math.sin(bx * 0.006 + 2) * 26;
      const sway = Math.sin(t * 1.1 + bx) * 3 + wind * 6;
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 7 * s;
      ctx.beginPath();
      ctx.moveTo(bx, gy);
      ctx.lineTo(bx + sway, gy - 52 * s);
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        const cy = gy - 56 * s - i * 16 * s;
        const cx = bx + sway * (1 + i * 0.4);
        ctx.fillStyle = i === 2 ? '#6fae5e' : i === 1 ? '#5d9a4f' : '#4e8a44';
        ctx.beginPath();
        ctx.arc(cx, cy, (30 - i * 5) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawLeaves(t, H, wind) {
    ctx.fillStyle = '#e8b64c';
    for (let i = 0; i < 14; i += 1) {
      const fall = ((t * (14 + i % 5) + i * 97) % (H + 40)) - 20;
      const lx = (i * 173 + Math.sin(t + i * 2) * 26 + wind * 40 + t * 8) % 1320 - 20;
      ctx.save();
      ctx.translate(lx, fall);
      ctx.rotate(Math.sin(t * 3 + i) * 1.2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMotes(t, H) {
    ctx.fillStyle = 'rgba(255,250,220,0.5)';
    for (let i = 0; i < 22; i += 1) {
      const mx = (i * 211 + Math.sin(t * 0.4 + i) * 18) % 1280;
      const my = (i * 137 + Math.cos(t * 0.3 + i * 2) * 14) % (H - 120) + 60;
      ctx.beginPath();
      ctx.arc(mx, my, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- terrain, water, flags ------------------------------------------
  function drawTerrain(terrain, H, t) {
    const g = terrain.groundY;
    // River water with shimmer.
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(terrain.waterX1, terrain.waterY, terrain.waterX2 - terrain.waterX1, H - terrain.waterY);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const wy = terrain.waterY + 6 + i * 7;
      const off = Math.sin(t * 1.6 + i * 2.1) * 9;
      ctx.beginPath();
      ctx.moveTo(terrain.waterX1 + 12 + off, wy);
      ctx.lineTo(terrain.waterX1 + 90 + off, wy);
      ctx.moveTo(terrain.waterX1 + 150 - off, wy);
      ctx.lineTo(terrain.waterX1 + 230 - off, wy);
      ctx.stroke();
    }
    // Dirt body with speckled texture.
    ctx.fillStyle = PALETTE.groundDirt;
    ctx.fillRect(0, g, 430, H - g);
    ctx.fillRect(850, g, 430, H - g);
    ctx.fillStyle = PALETTE.groundDark;
    for (let i = 0; i < 90; i += 1) {
      const px = (i * 67) % 1280;
      const py = g + 14 + ((i * 41) % (H - g - 20));
      if ((px < 430 || px > 850) && py < H - 4) {
        ctx.fillRect(px, py, 5, 3);
      }
    }
    // Grassy tops.
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, g - 4, 430, 10);
    ctx.fillRect(850, g - 4, 430, 10);
    ctx.strokeStyle = '#5d9153';
    ctx.lineWidth = 2;
    for (let x = 6; x < 1280; x += 14) {
      if (x > 430 && x < 850) continue;
      const sway = Math.sin(t * 1.4 + x * 0.3) * 2;
      ctx.beginPath();
      ctx.moveTo(x, g - 4);
      ctx.lineTo(x + sway, g - 13 - (x % 5));
      ctx.stroke();
    }
    // High ledge.
    ctx.fillStyle = PALETTE.groundDirt;
    ctx.fillRect(960, 300, 240, 86);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(960, 296, 240, 10);
    ctx.fillStyle = PALETTE.groundDark;
    ctx.fillRect(960, 300, 240, 4);
    drawFlag(terrain.flagBridge.x, terrain.flagBridge.y, 'BRIDGE', t);
    drawFlag(terrain.flagLift.x, terrain.flagLift.y, 'LEDGE', t);
  }

  function drawFlag(x, groundY, label, t) {
    const wave = Math.sin(t * 4) * 4;
    ctx.strokeStyle = '#5f6b78';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, groundY - 52);
    ctx.stroke();
    ctx.fillStyle = '#ffc53d';
    ctx.beginPath();
    ctx.moveTo(x, groundY - 52);
    ctx.quadraticCurveTo(x + 20, groundY - 52 + wave, x + 38, groundY - 46 + wave);
    ctx.lineTo(x, groundY - 34);
    ctx.closePath();
    ctx.fill();
    text(label, x + 4, groundY + 16, 11, '#fff8ec', 'left');
  }

  // ---- physics bodies ---------------------------------------------------
  function woodBeam(a, b, stress) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const w = 9;
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(ang);
    const heat = Math.min(1, stress / 0.16);
    const base = heat > 0.55
      ? `rgb(${176 + Math.round(79 * heat)},${122 - Math.round(60 * heat)},${63 - Math.round(20 * heat)})`
      : PALETTE.wood;
    ctx.fillStyle = base;
    rr(-len / 2, -w / 2, len, w, 4);
    ctx.fill();
    // Wood grain.
    ctx.strokeStyle = 'rgba(125,82,38,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-len / 2 + 4, -1.5);
    ctx.lineTo(len / 2 - 4, -1.5 + Math.sin(len) * 1.5);
    ctx.moveTo(-len / 2 + 4, 2);
    ctx.lineTo(len / 2 - 4, 2 - Math.sin(len * 0.7) * 1.5);
    ctx.stroke();
    // Rivets at the ends.
    ctx.fillStyle = PALETTE.metalDark;
    ctx.beginPath();
    ctx.arc(-len / 2 + 5, 0, 2.4, 0, Math.PI * 2);
    ctx.arc(len / 2 - 5, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawConstraint(c) {
    const { a, b } = c;
    if (c.type === 'beam') woodBeam(a, b, c.stress);
    else if (c.type === 'rope') {
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + Math.max(0, Math.hypot(b.x - a.x, b.y - a.y) * 0.04);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = PALETTE.metal;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.metalDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function drawPoint(p, t) {
    if (p.kind === KIND.WOOD || p.kind === KIND.CRATE) {
      ctx.fillStyle = p.kind === KIND.CRATE ? '#c98f4e' : PALETTE.woodDark;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === KIND.WHEEL) {
      ctx.fillStyle = '#2e2a28';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8d3c8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2e2a28';
      ctx.lineWidth = 2;
      const rot = (p.x * 0.06 + t) % (Math.PI * 2);
      for (let i = 0; i < 3; i += 1) {
        const a = rot + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(a) * p.r * 0.9, p.y + Math.sin(a) * p.r * 0.9);
        ctx.stroke();
      }
    } else if (p.kind === KIND.BALLOON) {
      const sway = Math.sin(t * 2 + p.id) * 2;
      ctx.fillStyle = PALETTE.balloonRed;
      ctx.beginPath();
      ctx.ellipse(p.x + sway, p.y, 17, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.balloonCream;
      ctx.beginPath();
      ctx.ellipse(p.x + sway - 6, p.y - 2, 5, 18, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a3a32';
      ctx.beginPath();
      ctx.moveTo(p.x + sway - 6, p.y + 20);
      ctx.lineTo(p.x + sway + 6, p.y + 20);
      ctx.lineTo(p.x + sway, p.y + 27);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === KIND.THRUSTER) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = PALETTE.metalDark;
      ctx.beginPath();
      ctx.moveTo(-8, -7);
      ctx.lineTo(4, -7);
      ctx.lineTo(10, 0);
      ctx.lineTo(4, 7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.metal;
      ctx.fillRect(-10, -6, 8, 12);
      // Flame when it is pushing.
      if (p.fuel > 0) {
        const fl = 16 + Math.sin(t * 31 + p.id) * 7;
        const fg = ctx.createLinearGradient(10, 0, 10 + fl, 0);
        fg.addColorStop(0, '#ffe08a');
        fg.addColorStop(0.6, '#ff8a3d');
        fg.addColorStop(1, 'rgba(255,90,60,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(10, -5);
        ctx.lineTo(10 + fl, 0);
        ctx.lineTo(10, 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (p.kind === KIND.BALL) {
      const g = ctx.createRadialGradient(p.x - 4, p.y - 5, 2, p.x, p.y, p.r + 2);
      g.addColorStop(0, '#c8d2dc');
      g.addColorStop(0.6, '#6b7683');
      g.addColorStop(1, '#39424d');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- particles --------------------------------------------------------
  function drawParticles(parts) {
    for (const pt of parts) {
      const life = pt.life / pt.maxLife;
      if (pt.kind === 'dust') {
        ctx.fillStyle = `rgba(214,196,160,${0.75 * life})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.6 - life * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'spark') {
        ctx.strokeStyle = `rgba(255,190,80,${life})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03);
        ctx.stroke();
      } else if (pt.kind === 'splash') {
        ctx.fillStyle = `rgba(160,220,245,${0.8 * life})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ---- HUD + toolbar ------------------------------------------------------
  function drawTopbar(state, H) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, FIELD.topbarH);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(0, FIELD.topbarH, FIELD.width, 2);
    text('SKYWRIGHT', 16, 30, 24, PALETTE.text);
    text('build  ·  launch  ·  watch it fall', 168, 29, 13, PALETTE.muted, 'left', 'normal');
    // Challenge tabs.
    let x = 470;
    for (const ch of CHALLENGES) {
      const w = 104;
      const active = state.challengeId === ch.id;
      ctx.fillStyle = active ? PALETTE.accent : 'rgba(255,255,255,0.10)';
      rr(x, 8, w, 30, 8);
      ctx.fill();
      text(ch.short.toUpperCase(), x + w / 2, 29, 13, active ? '#2a1f08' : PALETTE.text, 'center');
      x += w + 8;
    }
    const windTxt = state.wind === 0 ? 'Wind calm' : state.wind > 0 ? `Wind E ${Math.round(Math.abs(state.wind) * 10)}` : `Wind W ${Math.round(Math.abs(state.wind) * 10)}`;
    text(windTxt, 930, 29, 13, PALETTE.muted, 'left', 'normal');
    text(state.running ? 'RUNNING — Space to pause' : 'PAUSED — Space to run', 1264, 29, 13, state.running ? PALETTE.ok : PALETTE.accent, 'right');
    if (state.messageT > 0 && state.message) {
      ctx.fillStyle = 'rgba(32,36,44,0.82)';
      const mw = Math.min(760, 24 + state.message.length * 7.4);
      rr((FIELD.width - mw) / 2, FIELD.topbarH + 10, mw, 34, 10);
      ctx.fill();
      text(state.message, FIELD.width / 2, FIELD.topbarH + 33, 14, PALETTE.text, 'center', 'normal');
    }
    if (state.won) {
      ctx.fillStyle = 'rgba(20,40,20,0.85)';
      rr(340, 96, 600, 44, 12);
      ctx.fill();
      ctx.strokeStyle = PALETTE.ok;
      ctx.lineWidth = 2;
      rr(340, 96, 600, 44, 12);
      ctx.stroke();
      text(state.winText, 640, 125, 17, PALETTE.ok, 'center');
    }
    if (state.surviving) {
      text(`SURVIVE: ${Math.ceil(state.surviveLeft)}s — hold it together!`, 640, 76, 16, PALETTE.danger, 'center');
    }
  }

  function drawToolbar(tool, snap, H, drag) {
    const y = H - FIELD.toolbarH;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, y, FIELD.width, FIELD.toolbarH);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(0, y, FIELD.width, 2);
    let x = 12;
    for (const t of TOOLS) {
      const w = 92;
      const active = tool === t.id;
      ctx.fillStyle = active ? PALETTE.accent : 'rgba(255,255,255,0.10)';
      rr(x, y + 10, w, 42, 9);
      ctx.fill();
      text(t.label, x + w / 2, y + 30, 13, active ? '#2a1f08' : PALETTE.text, 'center');
      text(`[${t.key}]`, x + w / 2, y + 45, 10, active ? '#5a4510' : PALETTE.muted, 'center', 'normal');
      x += w + 7;
    }
    const bx = x + 6;
    const btns = [
      { label: 'TEST CART', key: 'C' },
      { label: 'SURVIVE 10s', key: 'V' },
      { label: 'RESET', key: 'Bksp' },
    ];
    let bxx = bx;
    for (const b of btns) {
      ctx.fillStyle = 'rgba(123,227,130,0.25)';
      rr(bxx, y + 10, 108, 42, 9);
      ctx.fill();
      ctx.strokeStyle = PALETTE.ok;
      ctx.lineWidth = 1.5;
      rr(bxx, y + 10, 108, 42, 9);
      ctx.stroke();
      text(b.label, bxx + 54, y + 30, 12, PALETTE.text, 'center');
      text(`[${b.key}]`, bxx + 54, y + 45, 10, PALETTE.muted, 'center', 'normal');
      bxx += 116;
    }
    text(snap ? 'GRID SNAP ON [G]' : 'GRID OFF [G]', 1240, y + 30, 12, PALETTE.muted, 'right', 'normal');
    // Drag preview ghost.
    if (drag && drag.active) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(drag.x1, drag.y1);
      ctx.lineTo(drag.x2, drag.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.arc(drag.x1, drag.y1, 5, 0, Math.PI * 2);
      ctx.arc(drag.x2, drag.y2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTitle(t, H) {
    // Positions are fractions of the logical height so the title never
    // collides with the toolbar on short (480 px) windows.
    ctx.fillStyle = 'rgba(20,24,36,0.45)';
    ctx.fillRect(0, 0, FIELD.width, H);
    text('SKYWRIGHT', 640, H * 0.33, 72, PALETTE.text, 'center');
    text('A physics sandbox in the clouds', 640, H * 0.39, 22, PALETTE.accent, 'center', 'normal');
    text('Build bridges, towers and flying machines from beams, wheels,', 640, H * 0.47, 17, PALETTE.text, 'center', 'normal');
    text('balloons and thrusters — then let gravity have its say.', 640, H * 0.505, 17, PALETTE.text, 'center', 'normal');
    text('Pick a tool below, drag to build, press SPACE to run the world.', 640, H * 0.57, 16, PALETTE.muted, 'center', 'normal');
    text('Click or press SPACE to start', 640, H * 0.65, 18, PALETTE.accent, 'center');
  }

  /** Paint one frame. `scene` carries world, particles, UI state and time. */
  function draw(scene) {
    const { world, parts, tool, drag, t, screen } = scene;
    const H = view.h;
    const terrain = world.terrain;
    ctx.save();
    if (shakeT > 0) {
      shakeT -= 1 / 60;
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      if (shakeT <= 0) shake = 0;
    }
    ctx.scale(view.scale, view.scale);
    drawSky(t, H);
    drawHills(t, H, world.state.wind);
    drawTerrain(terrain, H, t);
    for (const c of world.phys.liveConstraints()) drawConstraint(c);
    for (const p of world.phys.livePoints()) drawPoint(p, t);
    drawParticles(parts);
    drawTopbar(world.state, H);
    drawToolbar(tool, world.state.snap > 0, H, drag);
    if (screen === 'title') drawTitle(t, H);
    ctx.restore();
  }

  return { resize, draw, addShake, get view() { return view; } };
}
