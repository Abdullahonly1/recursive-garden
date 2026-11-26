// Shared by realtime playback and offline WAV export, so the download
// sounds exactly like what the user heard.

import { createReverb, createDelay } from './effects.js';
import { playPluck, playBell, playPad, playBass } from './instruments.js';
import { scheduleAmbient } from './ambient.js';
import { mulberry32 } from '../recursion.js';

export function buildMix(ctx, output, params, beat) {
  const bus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  comp.attack.value = 0.02;
  comp.release.value = 0.3;
  bus.connect(comp).connect(output);

  const reverb = createReverb(ctx);
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = params.reverb;
  reverbSend.connect(reverb.input);
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.9;
  reverb.output.connect(reverbReturn).connect(bus);

  const delay = createDelay(ctx, beat * 0.75, 0.38);
  const delaySend = ctx.createGain();
  delaySend.gain.value = 0.22;
  delaySend.connect(delay.input);
  const delayReturn = ctx.createGain();
  delayReturn.gain.value = 0.55;
  delay.output.connect(delayReturn);
  delayReturn.connect(bus);
  delayReturn.connect(reverbSend);

  // Instrument buses
  const melody = ctx.createGain();
  melody.gain.value = 0.5;
  melody.connect(bus); melody.connect(reverbSend); melody.connect(delaySend);

  const pads = ctx.createGain();
  pads.gain.value = 1;
  pads.connect(bus); pads.connect(reverbSend);

  const ambient = ctx.createGain();
  ambient.gain.value = 1;
  ambient.connect(bus);

  return { bus, melody, pads, ambient, reverbSend };
}

export function playEvent(ctx, mix, e, track) {
  if (e.type === 'note') playPluck(ctx, mix.melody, e, track);
  else if (e.type === 'bell') playBell(ctx, mix.melody, e, track);
  else if (e.type === 'pad') playPad(ctx, mix.pads, e, track);
  else if (e.type === 'bass') playBass(ctx, mix.pads, e, track);
}

const immediately = (time, fn) => fn();

/**
 * `defer(time, fn)` decides WHEN the nodes for an event are created.
 * Offline export: immediately. Realtime: a look-ahead scheduler creates them
 * ~1.5 s before they sound, so only a handful of nodes are alive at once.
 */
export function scheduleEvents(ctx, mix, events, t0, track = () => {}, defer = immediately) {
  for (const ev of events) {
    const e = { ...ev, time: ev.time + t0 };
    defer(e.time, () => playEvent(ctx, mix, e, track));
  }
}

export function scheduleComposition(ctx, mix, comp, params, t0, track = () => {}, defer = immediately) {
  scheduleEvents(ctx, mix, comp.events, t0, track, defer);
  scheduleAmbient(ctx, mix.ambient, {
    type: params.ambient,
    level: params.ambientLevel,
    t0,
    duration: comp.duration,
    rand: mulberry32(params.seed + 99),
    track,
    defer,
  });
}
