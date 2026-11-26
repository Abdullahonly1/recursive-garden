// Realtime playback with a look-ahead scheduler ("A Tale of Two Clocks"):
// a timer wakes every 100 ms and creates only the sounds due in the next
// ~1.5 s. Timing stays sample-accurate (Web Audio clock), while the audio
// graph stays tiny — so playback is smooth even on modest laptops.

import { buildMix, scheduleComposition, scheduleEvents } from './mixer.js';

const LOOKAHEAD = 1.5;        // seconds of audio prepared ahead (visible tab)
const LOOKAHEAD_HIDDEN = 8;   // hidden tabs get throttled timers → prepare more
const TICK_MS = 100;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.state = 'stopped'; // 'stopped' | 'playing' | 'paused'
    this.sources = new Set();
    this.session = null;
    this.queue = null;
    this.startTime = 0;
    this.volume = 0.8;
    this.fade = 1; // sleep-timer fade multiplier
  }

  _ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'playback' }); // bigger buffer = fewer dropouts
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume * this.fade;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.85;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  _track = (node) => {
    this.sources.add(node);
    node.addEventListener('ended', () => this.sources.delete(node));
  };

  async play(comp, params) {
    this._ensure();
    this.stop(0.05);
    if (this.ctx.state === 'suspended') await this.ctx.resume();

    const session = this.ctx.createGain();
    session.connect(this.master);
    const mix = buildMix(this.ctx, session, params, comp.beat);
    const queue = [];
    const t0 = this.ctx.currentTime + 0.15;
    scheduleComposition(this.ctx, mix, comp, params, t0, this._track, (time, fn) => queue.push({ time, fn }));
    queue.sort((a, b) => a.time - b.time);

    Object.assign(this, { session, mix, queue, qi: 0, startTime: t0, state: 'playing' });
    this._pump();
    clearInterval(this.timer);
    this.timer = setInterval(() => this._pump(), TICK_MS);
  }

  _pump() {
    if (!this.queue) return;
    const horizon = this.ctx.currentTime + (document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
    const q = this.queue;
    let made = 0;
    // create at most 40 voices per tick so a busy moment never blocks the main thread
    while (this.qi < q.length && q[this.qi].time <= horizon && made < 40) {
      q[this.qi++].fn();
      made++;
    }
  }

  /** Play a short phrase on top of whatever is playing (touched-branch melodies). */
  async playLive(events, params, beat, duration) {
    this._ensure();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    let mix = this.state !== 'stopped' ? this.mix : null;
    if (!mix) {
      // one shared effects chain for touches while idle (not a new reverb per click)
      if (!this.liveMix) {
        const bus = this.ctx.createGain();
        bus.connect(this.master);
        this.liveMix = buildMix(this.ctx, bus, params, beat);
        this.liveMix.out = bus;
      }
      this.liveMix.reverbSend.gain.value = params.reverb;
      mix = this.liveMix;
      clearTimeout(this.liveTimer);
      this.liveTimer = setTimeout(() => { this.liveMix?.out.disconnect(); this.liveMix = null; }, (duration + 7) * 1000);
    }
    scheduleEvents(this.ctx, mix, events, this.ctx.currentTime + 0.04);
  }

  async pause() {
    if (this.state !== 'playing') return;
    await this.ctx.suspend();
    this.state = 'paused';
  }

  async resume() {
    if (this.state !== 'paused') return;
    await this.ctx.resume();
    this.state = 'playing';
  }

  stop(fade = 0.8) {
    clearInterval(this.timer);
    this.queue = null;
    if (!this.session) { this.state = 'stopped'; return; }
    const { ctx } = this;
    const session = this.session;
    const sources = [...this.sources];
    this.sources = new Set();
    const now = ctx.currentTime;
    session.gain.cancelScheduledValues(now);
    session.gain.setValueAtTime(session.gain.value, now);
    session.gain.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => {
      for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } }
      session.disconnect();
    }, fade * 1000 + 50);
    if (ctx.state === 'suspended') ctx.resume();
    this.session = null;
    this.mix = null;
    this.state = 'stopped';
  }

  _applyGain() {
    if (this.master) this.master.gain.setTargetAtTime(this.volume * this.fade, this.ctx.currentTime, 0.1);
  }

  setVolume(v) { this.volume = v; this._applyGain(); }
  setFade(f) {
    if (Math.abs(f - this.fade) < 0.002) return;
    this.fade = f;
    this._applyGain();
  }

  /** 0…1 loudness of the low/mid spectrum — drives the aurora and the play-button halo. */
  energy() {
    if (!this.analyser || this.state === 'stopped') return 0;
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    for (let i = 0; i < 48; i++) sum += this.freqData[i];
    return sum / (48 * 255);
  }

  /** Seconds since the composition started (0 when stopped). */
  get position() {
    if (!this.ctx || this.state === 'stopped') return 0;
    return Math.max(0, this.ctx.currentTime - this.startTime);
  }
}
