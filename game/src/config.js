// Skywright — every tuning number and colour in one place.
// The playfield is always 1280 logical units wide; its logical height follows
// the window's aspect (720 at 16:9, 480 at 1280x480), so the game fills any
// desktop window and the toolbar always sits at the bottom of the screen.
export const FIELD = { width: 1280, toolbarH: 64, topbarH: 46 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const PHYS = {
  gravity: 950,
  damping: 0.999,
  iterations: 5,
  windMax: 260,
  balloonLift: 1150,
  thrusterForce: 2600,
  breakBeam: 0.13,
  breakRope: 0.28,
  breakRod: 0.10,
  maxPoints: 420,
  maxConstraints: 700,
};

export const TOOL = {
  BEAM: 'beam',
  ROPE: 'rope',
  WHEEL: 'wheel',
  BALLOON: 'balloon',
  THRUSTER: 'thruster',
  CRATE: 'crate',
  BALL: 'ball',
  ERASE: 'erase',
};

export const TOOLS = [
  { id: TOOL.BEAM, label: 'BEAM', key: '1', hint: 'drag: wood beam' },
  { id: TOOL.ROPE, label: 'ROPE', key: '2', hint: 'drag: rope line' },
  { id: TOOL.WHEEL, label: 'WHEEL', key: '3', hint: 'click: rolling wheel' },
  { id: TOOL.BALLOON, label: 'BALLOON', key: '4', hint: 'click near a part: lift' },
  { id: TOOL.THRUSTER, label: 'THRUSTER', key: '5', hint: 'click near a part: push (R rotates)' },
  { id: TOOL.CRATE, label: 'CRATE', key: '6', hint: 'click: wooden crate' },
  { id: TOOL.BALL, label: 'BALL', key: '7', hint: 'click: heavy iron ball' },
  { id: TOOL.ERASE, label: 'ERASE', key: '8', hint: 'click a part to remove it' },
];

/** The three goal challenges plus free play. */
export const CHALLENGES = [
  { id: 0, name: 'FREE PLAY', short: 'Free', goal: 'Build anything. No rules — just physics, wind and gravity.' },
  { id: 1, name: 'BRIDGE THE GAP', short: 'Bridge', goal: 'Span the river gap, then press TEST CART. Get the cart to the golden flag.' },
  { id: 2, name: 'SKY LIFT', short: 'Sky Lift', goal: 'Lift the brass chest onto the high ledge. Balloons, thrusters — your call.' },
  { id: 3, name: 'TOWER TRIAL', short: 'Tower', goal: 'Build the tallest tower you can, then press SURVIVE. It must stand 10 seconds.' },
];

export const PALETTE = {
  skyTop: '#7ec8e3',
  skyMid: '#f6d9a0',
  skyLow: '#f2a56b',
  sun: '#fff3c4',
  mountainFar: '#8fa8c8',
  mountainNear: '#6d8aa8',
  hill: '#7fae6a',
  hillDark: '#5d9153',
  groundTop: '#8fce62',
  groundDirt: '#8a5a33',
  groundDark: '#6b4226',
  water: '#3f9ec4',
  wood: '#b07a3f',
  woodDark: '#7d5226',
  woodLight: '#d9a05b',
  metal: '#9aa7b5',
  metalDark: '#5f6b78',
  rope: '#d8c08a',
  balloonRed: '#e2574c',
  balloonCream: '#f7ead0',
  panel: '#20242cd9',
  panelEdge: '#ffffff2e',
  text: '#fff8ec',
  muted: '#d8cdb8',
  accent: '#ffc53d',
  danger: '#ff5a4e',
  ok: '#7be382',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'skywright.best';
