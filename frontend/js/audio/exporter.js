// Audio export: renders the full composition faster-than-realtime with an
// OfflineAudioContext, then encodes a 16-bit stereo WAV file.

import { buildMix, scheduleComposition } from './mixer.js';

export async function renderWav(comp, params, sampleRate = 44100) {
  const length = Math.ceil(comp.duration * sampleRate);
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  const mix = buildMix(ctx, ctx.destination, params, comp.beat);
  scheduleComposition(ctx, mix, comp, params, 0.05);
  const buffer = await ctx.startRendering();
  return encodeWav(buffer);
}

export function encodeWav(buffer) {
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const frames = buffer.length;

  // Gentle peak normalisation to -1 dBFS
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(ch[i]));
  const gain = peak > 0 ? 0.89 / peak : 1;

  const bytesPerFrame = 4;
  const view = new DataView(new ArrayBuffer(44 + frames * bytesPerFrame));
  const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + frames * bytesPerFrame, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // stereo
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * bytesPerFrame, true);
  view.setUint16(32, bytesPerFrame, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, frames * bytesPerFrame, true);

  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (const ch of channels) {
      const s = Math.max(-1, Math.min(1, ch[i] * gain));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([view], { type: 'audio/wav' });
}
