// Procedural ambient beds — built from pink noise, no audio files needed.
// Long beds (noise loops + slow automation) start right away; short one-shots
// (rain drops, cricket chirps) go through `defer` so they are created just in time.

import { cleanupOnEnd } from './instruments.js';

const noiseCache = new WeakMap();

function pinkNoise(ctx, seconds = 6) {
  if (noiseCache.has(ctx)) return noiseCache.get(ctx);
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1; // Paul Kellet's pink-noise filter
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  }
  noiseCache.set(ctx, buf);
  return buf;
}

function filter(ctx, type, freq, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

const now = (t, fn) => fn();

export function scheduleAmbient(ctx, out, { type, level, t0, duration, rand, track, defer = now }) {
  if (!type || type === 'none' || level <= 0) return;
  const end = t0 + duration;
  const master = ctx.createGain();
  const peak = level * 0.6;
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(peak, t0 + 3);
  master.gain.setValueAtTime(peak, end - 4);
  master.gain.linearRampToValueAtTime(0, end);
  master.connect(out);

  const buf = pinkNoise(ctx);
  const noise = (offset = 0) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start(t0, offset % buf.duration);
    s.stop(end + 0.1);
    track(s);
    return s;
  };

  const chain = (src, ...nodes) => {
    nodes.reduce((a, n) => a.connect(n), src);
    cleanupOnEnd(src, [src, ...nodes.filter((n) => n !== master)]);
  };

  if (type === 'rain') {
    const hiss = ctx.createGain(); hiss.gain.value = 0.5;
    chain(noise(0), filter(ctx, 'highpass', 600), filter(ctx, 'lowpass', 7000), hiss, master);
    const rumble = ctx.createGain(); rumble.gain.value = 0.35;
    chain(noise(2.3), filter(ctx, 'lowpass', 280), rumble, master);
    // individual droplets: tiny band-passed noise bursts, created just in time
    const drops = Math.floor(duration * 2.5);
    for (let i = 0; i < drops; i++) {
      const t = t0 + rand() * duration;
      const f = 1800 + rand() * 3500;
      const peakG = 0.5 + rand() * 0.6;
      const pan = rand() * 1.6 - 0.8;
      const offset = rand() * 5;
      defer(t, () => {
        const s = ctx.createBufferSource();
        s.buffer = buf;
        const bp = filter(ctx, 'bandpass', f, 9);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peakG, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        const p = ctx.createStereoPanner(); p.pan.value = pan;
        chain(s, bp, g, p, master);
        s.start(t, offset);
        s.stop(t + 0.1);
        track(s);
      });
    }
  }

  if (type === 'wind') {
    [-0.6, 0.6].forEach((pan, i) => {
      const bp = filter(ctx, 'bandpass', 400, 0.9);
      const g = ctx.createGain();
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      g.gain.setValueAtTime(0.3, t0);
      bp.frequency.setValueAtTime(350, t0);
      for (let t = t0; t < end; t += 3 + rand() * 4) {
        bp.frequency.linearRampToValueAtTime(220 + rand() * 750, t);
        g.gain.linearRampToValueAtTime(0.25 + rand() * 0.6, t);
      }
      chain(noise(i * 2.1), bp, g, p, master);
    });
  }

  if (type === 'ocean') {
    const lp = filter(ctx, 'lowpass', 500);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t0);
    lp.frequency.setValueAtTime(450, t0);
    for (let t = t0; t < end; ) {
      const period = 7 + rand() * 4;
      g.gain.linearRampToValueAtTime(0.85, t + period * 0.4);
      lp.frequency.linearRampToValueAtTime(1300 + rand() * 500, t + period * 0.4);
      g.gain.linearRampToValueAtTime(0.12, t + period);
      lp.frequency.linearRampToValueAtTime(400, t + period);
      t += period;
    }
    chain(noise(0), lp, g, master);
  }

  if (type === 'night') {
    const g = ctx.createGain(); g.gain.value = 0.3;
    chain(noise(1), filter(ctx, 'lowpass', 380), g, master);
    // crickets: short amplitude-pulsed sine chirps, created just in time
    for (let t = t0 + 1 + rand() * 2; t < end - 1; t += 1.3 + rand() * 2.2) {
      const f = 4300 + rand() * 500;
      const pulses = 3 + Math.floor(rand() * 3);
      const pan = rand() * 1.6 - 0.8;
      const start = t;
      defer(start, () => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0, start);
        for (let k = 0; k < pulses; k++) {
          const s = start + k * 0.07;
          cg.gain.setValueAtTime(0, s);
          cg.gain.linearRampToValueAtTime(0.025, s + 0.012);
          cg.gain.linearRampToValueAtTime(0, s + 0.045);
        }
        const p = ctx.createStereoPanner(); p.pan.value = pan;
        chain(o, cg, p, master);
        o.start(start);
        o.stop(start + pulses * 0.07 + 0.05);
        track(o);
      });
    }
  }
}
