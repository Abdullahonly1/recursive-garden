import { mulberry32 } from '../recursion.js';

const impulseCache = new WeakMap();

/** Algorithmic reverb: a convolver fed with a generated, exponentially decaying noise impulse. */
export function createReverb(ctx, seconds = 3.6, decay = 2.6) {
  let buf = impulseCache.get(ctx);
  if (!buf) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    buf = ctx.createBuffer(2, len, rate);
    const rand = mulberry32(1234);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    impulseCache.set(ctx, buf);
  }
  const conv = ctx.createConvolver();
  conv.buffer = buf;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 5200;
  conv.connect(damp);
  return { input: conv, output: damp };
}

/** Feedback delay with a darkening filter in the loop (echoes get softer and warmer). */
export function createDelay(ctx, time = 0.5, feedback = 0.35) {
  const input = ctx.createGain();
  const delay = ctx.createDelay(4);
  delay.delayTime.value = time;
  const fbFilter = ctx.createBiquadFilter();
  fbFilter.type = 'lowpass';
  fbFilter.frequency.value = 2400;
  const fb = ctx.createGain();
  fb.gain.value = feedback;
  input.connect(delay);
  delay.connect(fbFilter).connect(fb).connect(delay);
  return { input, output: delay };
}
