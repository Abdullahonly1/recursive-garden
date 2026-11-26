// Hand-built Web Audio instruments (no samples, no libraries).
// Every voice disconnects its own nodes when it finishes, so the audio
// graph stays small and the audio thread never gets overloaded.

const TIMBRES = {
  //            attack  decay  brightness  partials: [ratio, amp, wave, decayMul]
  kalimba: { attack: 0.004, decay: 2.2, bright: 6, partials: [[1, 1, 'sine', 1], [2, 0.16, 'sine', 0.5], [5.4, 0.1, 'sine', 0.15]] },
  glass:   { attack: 0.012, decay: 3.4, bright: 8, partials: [[1, 0.9, 'sine', 1], [2.76, 0.22, 'sine', 0.6], [5.4, 0.08, 'sine', 0.3]] },
  harp:    { attack: 0.006, decay: 2.6, bright: 4, partials: [[1, 0.8, 'triangle', 1], [2, 0.22, 'sine', 0.6], [3, 0.08, 'sine', 0.4]] },
};

/** When `src` ends, disconnect every node of the voice. */
export function cleanupOnEnd(src, nodes) {
  src.addEventListener('ended', () => {
    for (const n of nodes) { try { n.disconnect(); } catch { /* already gone */ } }
  });
}

function percEnv(ctx, t, peak, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

function panTo(ctx, out, pan) {
  const p = ctx.createStereoPanner();
  p.pan.value = pan || 0;
  p.connect(out);
  return p;
}

/** Melodic pluck — one per branch note. */
export function playPluck(ctx, out, { time, freq, vel, pan, timbre }, track) {
  const T = TIMBRES[timbre] || TIMBRES.kalimba;
  const panner = panTo(ctx, out, pan);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(freq * T.bright, 12000), time);
  lp.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 300), time + T.decay);
  lp.connect(panner);

  const nodes = [panner, lp];
  let longest = null;
  for (const [ratio, amp, wave, decayMul] of T.partials) {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.value = freq * ratio;
    const d = T.decay * decayMul;
    const env = percEnv(ctx, time, vel * amp, T.attack, d);
    o.connect(env).connect(lp);
    o.start(time);
    o.stop(time + T.attack + d + 0.05);
    track(o);
    nodes.push(o, env);
    if (decayMul === 1) longest = o;
  }
  cleanupOnEnd(longest, nodes);
}

/** FM bell — the sound of the recursion's base case (leaves). */
export function playBell(ctx, out, { time, freq, vel, pan }, track) {
  const panner = panTo(ctx, out, pan);
  const carrier = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  carrier.frequency.value = freq;
  mod.frequency.value = freq * 3.5;
  modGain.gain.setValueAtTime(freq * 1.2, time);
  modGain.gain.exponentialRampToValueAtTime(freq * 0.01, time + 2.5);
  mod.connect(modGain).connect(carrier.frequency);
  const env = percEnv(ctx, time, vel, 0.006, 4.5);
  carrier.connect(env).connect(panner);
  for (const o of [carrier, mod]) {
    o.start(time);
    o.stop(time + 4.7);
    track(o);
  }
  cleanupOnEnd(carrier, [carrier, mod, modGain, env, panner]);
}

/** Warm evolving pad — one chord per recursion level. */
export function playPad(ctx, out, { time, dur, freqs, vel }, track) {
  const attack = Math.min(1.8, dur * 0.4);
  const release = 2.8;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(450, time);
  lp.frequency.linearRampToValueAtTime(1100, time + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(600, time + dur + release);

  const g = ctx.createGain();
  const peak = 0.045 * (vel ?? 1);
  g.gain.setValueAtTime(0, time);
  g.gain.linearRampToValueAtTime(peak, time + attack);
  g.gain.setValueAtTime(peak, time + dur);
  g.gain.linearRampToValueAtTime(0, time + dur + release);
  lp.connect(g).connect(out);

  const nodes = [lp, g];
  for (const f of freqs) {
    for (const detune of [-9, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(lp);
      o.start(time);
      o.stop(time + dur + release + 0.1);
      track(o);
      nodes.push(o);
    }
  }
  cleanupOnEnd(nodes[2], nodes);
}

/** Soft sub-bass drone — the trunk. */
export function playBass(ctx, out, { time, dur, freq, vel }, track) {
  const release = 2.2;
  const g = ctx.createGain();
  const peak = 0.16 * (vel ?? 1);
  g.gain.setValueAtTime(0, time);
  g.gain.linearRampToValueAtTime(peak, time + 1.2);
  g.gain.setValueAtTime(peak, time + dur);
  g.gain.linearRampToValueAtTime(0, time + dur + release);
  g.connect(out);
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const o2 = ctx.createOscillator();
  o2.type = 'triangle';
  o2.frequency.value = freq * 2;
  const g2 = ctx.createGain();
  g2.gain.value = 0.15;
  o.connect(g);
  o2.connect(g2).connect(g);
  for (const osc of [o, o2]) {
    osc.start(time);
    osc.stop(time + dur + release + 0.1);
    track(osc);
  }
  cleanupOnEnd(o, [o, o2, g2, g]);
}
