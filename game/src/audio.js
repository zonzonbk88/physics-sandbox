// Skywright audio: tiny WebAudio synth, no sound files. A low thud on hard
// impacts, a wooden creak when a beam is under strain, a pop when a joint
// snaps, and a soft chime on a win. Everything is generated, nothing fetched.
export function createAudio() {
  let ctx = null;
  let enabled = true;
  let lastThud = 0;
  let lastCreak = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** Call from a user gesture so the browser unlocks audio. */
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function noiseBurst(dur, freq, gainVal) {
    const c = ensure();
    if (!c || !enabled) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = c.createGain();
    gain.gain.value = gainVal;
    src.connect(filter).connect(gain).connect(c.destination);
    src.start();
  }

  function tone(freq, dur, type, gainVal, slideTo) {
    const c = ensure();
    if (!c || !enabled) return;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(gainVal, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + dur);
  }

  function thud(speed) {
    const now = performance.now();
    if (now - lastThud < 90) return;
    lastThud = now;
    noiseBurst(0.12, 320, Math.min(0.5, speed / 900));
    tone(70, 0.14, 'sine', Math.min(0.4, speed / 1100), 45);
  }

  function creak() {
    const now = performance.now();
    if (now - lastCreak < 700) return;
    lastCreak = now;
    tone(180 + Math.random() * 90, 0.22, 'sawtooth', 0.045, 120);
  }

  function snap() {
    noiseBurst(0.07, 2400, 0.35);
    tone(320, 0.08, 'square', 0.12, 140);
  }

  function win() {
    tone(523, 0.18, 'sine', 0.25);
    setTimeout(() => tone(659, 0.18, 'sine', 0.25), 140);
    setTimeout(() => tone(784, 0.32, 'sine', 0.28), 280);
  }

  function toggle() {
    enabled = !enabled;
    return enabled;
  }

  return { unlock, thud, creak, snap, win, toggle, get enabled() { return enabled; } };
}
