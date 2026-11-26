// Canvas visualisation: a living tree that grows in sync with the music,
// sways in the wind, glows where it sings, blossoms at the base case,
// sheds seasonal particles and sits under an audio-reactive aurora.

import { mulberry32 } from './recursion.js';
import { Weather } from './weather.js';

const SEASONS = {
  spring: {
    branch: (k) => [28 + k * 112, 45, 38 + k * 30],
    bloom: (i) => `hsla(${330 + (i % 5) * 8},80%,82%,`,
    particle: 'petal', pColor: [255, 196, 222],
    aurora: [[120, 220, 190], [240, 170, 210]],
  },
  summer: {
    branch: (k) => [28 + k * 92, 50, 34 + k * 26],
    bloom: (i) => `hsla(${46 + (i % 4) * 7},92%,72%,`,
    particle: 'firefly', pColor: [255, 226, 140],
    aurora: [[140, 230, 160], [120, 200, 240]],
  },
  autumn: {
    branch: (k) => [24 + k * 10, 35 + k * 30, 32 + k * 22],
    bloom: (i) => `hsla(${12 + (i % 5) * 9},85%,60%,`,
    particle: 'leaf', pColor: [236, 140, 70],
    aurora: [[255, 190, 120], [230, 120, 110]],
  },
  winter: {
    branch: (k) => [215 - k * 15, 14 + k * 14, 55 + k * 25],
    bloom: () => 'hsla(200,70%,96%,',
    particle: 'snow', pColor: [235, 245, 255],
    aurora: [[150, 220, 255], [190, 170, 255]],
  },
};

export class Visualizer {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.reducedMotion = reducedMotion;
    this.insets = { left: 0, bottom: 0, right: 0 };
    this.season = SEASONS.spring;
    this.wind = 0.25;
    this.gust = 0;
    this.energy = 0;
    this.focusId = null;
    this.livePulses = [];
    this.particles = [];
    this.lastNow = 0;
    const r = mulberry32(7);
    this.stars = Array.from({ length: 150 }, () => ({ x: r(), y: r() * 0.75, s: r() * 1.3 + 0.3, p: r() * 6.28, v: 0.4 + r() }));
    this.flies = Array.from({ length: 24 }, () => ({ x: r(), y: 0.4 + r() * 0.5, p: r() * 6.28, v: 0.3 + r() * 0.5 }));
    this.rand = r;
    this.weather = new Weather(reducedMotion);
    this.lowPower = false; // set automatically when the device struggles
    this.frameNo = 0;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  setInsets(left, bottom, right = 0) {
    this.insets = { left, bottom, right };
    this._fit();
  }

  setSeason(name, wind) {
    this.season = SEASONS[name] || SEASONS.spring;
    this.wind = wind;
    this.particles = [];
  }

  setWeather(type, level) {
    this.weather.set(type, level);
  }

  addGust(dx) {
    this.gust = Math.max(-0.05, Math.min(0.05, this.gust + dx * 0.00008));
  }

  addLivePulses(pulses, nowMs) {
    for (const p of pulses) this.livePulses.push({ ...p, at: nowMs + p.time * 1000 });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // capped: fewer pixels = smoother audio + visuals
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    this._fit();
  }

  setScene(tree, comp) {
    this.tree = tree;
    this.comp = comp;
    this.pos = new Float32Array(tree.nodes.length * 4);
    this.off = new Float32Array(tree.nodes.length);
    this.particles = [];
    this.leafList = null;
    this._fit();
  }

  _fit() {
    if (!this.tree || !this.w) return;
    const b = this.tree.bounds;
    const { left, bottom, right } = this.insets;
    const areaW = this.w - left - right - 40;
    const areaH = this.h - bottom - 70;
    this.groundY = this.h - bottom - 30;
    this.scale = Math.min(areaW / (b.maxX - b.minX), (areaH - 20) / (b.maxY - b.minY));
    const cx = left + 20 + areaW / 2;
    this.ox = cx - ((b.minX + b.maxX) / 2) * this.scale;
    this.oy = this.groundY - b.maxY * this.scale;
  }

  // Forward kinematics: every limb inherits its parent's sway → the whole tree breathes.
  _sway(now) {
    const { nodes } = this.tree;
    const amp = this.reducedMotion ? 0 : 0.004 + this.wind * 0.012 + this.weather.swayBoost;
    const tt = now * 0.00055;
    this.gust *= 0.97;
    const { pos, off } = this;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const p = n.parent;
      const o = (p >= 0 ? off[p] : 0) + amp * Math.sin(tt + n.level * 0.8 + (i % 5) * 0.2) * Math.min(1, n.level * 0.5) + this.gust * n.level * 0.25;
      off[i] = o;
      const a = n.angle + o;
      const x1 = p >= 0 ? pos[p * 4 + 2] : n.x1;
      const y1 = p >= 0 ? pos[p * 4 + 3] : n.y1;
      pos[i * 4] = this.ox + x1 * this.scale;
      pos[i * 4 + 1] = this.oy + y1 * this.scale;
      // store tip in tree units for children, then convert below
      pos[i * 4 + 2] = x1 + Math.cos(a) * n.length;
      pos[i * 4 + 3] = y1 + Math.sin(a) * n.length;
    }
    // convert tips to screen space in a second pass (children already read tree units)
    for (let i = 0; i < nodes.length; i++) {
      pos[i * 4 + 2] = this.ox + pos[i * 4 + 2] * this.scale;
      pos[i * 4 + 3] = this.oy + pos[i * 4 + 3] * this.scale;
    }
  }

  /** Returns the id of the branch nearest to a screen point, or null. */
  hitTest(x, y) {
    if (!this.tree) return null;
    const { pos } = this;
    let best = null;
    let bestD = 14;
    for (let i = 0; i < this.tree.nodes.length; i++) {
      const x1 = pos[i * 4], y1 = pos[i * 4 + 1], x2 = pos[i * 4 + 2], y2 = pos[i * 4 + 3];
      const dx = x2 - x1, dy = y2 - y1;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
      const d = Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t));
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /** @param t playback time in seconds, or Infinity for the fully-grown garden */
  render(t, now, energy = 0) {
    const { g, w, h } = this;
    const dt = Math.min(0.05, (now - (this.lastNow || now)) / 1000);
    this.lastNow = now;
    this.frameNo++;
    this.weather.lowPower = this.lowPower;
    this.energy += (energy - this.energy) * 0.15;
    g.clearRect(0, 0, w, h);
    this.weather.update(dt);
    const ws = { w, h, now, dt, gust: this.gust, insets: this.insets, groundY: this.groundY ?? h - 30, trunkX: this.ox };
    this.weather.back(g, ws);
    this._aurora(now);
    this._sky(now);
    this._ground();
    this.weather.ground(g, ws);
    if (!this.tree) return;
    this._sway(now);
    this._branches(t);
    this._focusPath(t);
    this._blossoms(t);
    this._pulses(t, now);
    this._particles(t, dt, now);
    this.weather.front(g, ws);
  }

  // Drawn on a tiny offscreen canvas (¼ size) and scaled up: naturally soft,
  // and ~16× cheaper than blurring at full resolution.
  _aurora(now) {
    const { g, w, h } = this;
    const S = 0.25;
    if (!this.aCanvas) {
      this.aCanvas = document.createElement('canvas');
      this.ag = this.aCanvas.getContext('2d');
    }
    const aw = Math.ceil(w * S);
    const ah = Math.ceil(h * 0.5 * S);
    if (this.aCanvas.width !== aw || this.aCanvas.height !== ah) {
      this.aCanvas.width = aw;
      this.aCanvas.height = ah;
    }
    // low-power: redraw the aurora only every 4th frame (cached image in between)
    if (this.lowPower && this.frameNo % 4 !== 0 && this.aReady) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.drawImage(this.aCanvas, 0, 0, w, ah / S);
      g.restore();
      return;
    }
    this.aReady = true;
    const ag = this.ag;
    const e = this.energy;
    ag.clearRect(0, 0, aw, ah);
    ag.globalCompositeOperation = 'lighter';
    ag.filter = 'blur(3px)';
    ag.lineCap = 'round';
    this.season.aurora.forEach(([r, gg, b], band) => {
      const a = (0.06 + e * 0.32) * (1 - this.weather.mix.rain * 0.6);
      ag.strokeStyle = `rgba(${r},${gg},${b},${a})`;
      ag.lineWidth = (50 + e * 60) * S;
      ag.beginPath();
      const tt = this.reducedMotion ? 0 : now * 0.00015 * (band + 1);
      for (let x = -20; x <= w + 20; x += 32) {
        const y = h * (0.14 + band * 0.06) + Math.sin(x * 0.0035 + tt + band * 2) * 28 + Math.sin(x * 0.011 - tt * 1.7) * 9;
        x === -20 ? ag.moveTo(x * S, y * S) : ag.lineTo(x * S, y * S);
      }
      ag.stroke();
    });
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.drawImage(this.aCanvas, 0, 0, w, ah / S);
    g.restore();
  }

  _sky(now) {
    const { g, w, h } = this;
    for (const s of this.stars) {
      const a = (this.reducedMotion ? 0.5 : 0.35 + 0.3 * Math.sin(now * 0.0006 * s.v + s.p)) * this.weather.starLight;
      g.fillStyle = `rgba(230,235,255,${Math.min(1, a)})`;
      g.beginPath();
      g.arc(s.x * w, s.y * h, s.s, 0, 6.283);
      g.fill();
    }
    const flies = this.season.particle === 'firefly' || this.weather.fireflyBoost > 0.3 ? this.flies : this.flies.slice(0, 10);
    for (const f of flies) {
      const tt = this.reducedMotion ? 0 : now * 0.0001 * f.v;
      const x = (f.x + Math.sin(tt * 3 + f.p) * 0.03) * w;
      const y = (f.y + Math.cos(tt * 2 + f.p) * 0.03) * h;
      const a = this.reducedMotion ? 0.4 : 0.2 + 0.35 * Math.max(0, Math.sin(now * 0.001 * f.v + f.p));
      this._glow(x, y, 7, `rgba(255,226,140,${a})`);
    }
  }

  _ground() {
    const { g, w } = this;
    const y = this.groundY ?? this.h - 30;
    const grad = g.createLinearGradient(0, y - 10, 0, this.h);
    grad.addColorStop(0, 'rgba(150,190,185,0.10)');
    grad.addColorStop(1, 'rgba(10,20,30,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(this.insets.left / 2 + (w - this.insets.right) / 2, y + 30, w * 0.6, 40, 0, 0, 6.283);
    g.fill();
  }

  _progress(n, t) {
    if (t === Infinity) return 1;
    const tm = this.comp.timing[n.id];
    const p = (t - tm.start) / tm.dur;
    if (p <= 0) return 0;
    return this.reducedMotion ? Math.min(1, p) : 1 - Math.pow(1 - Math.min(1, p), 3);
  }

  _branches(t) {
    const { g, tree, pos } = this;
    const maxD = Math.max(1, tree.maxDepth);
    g.lineCap = 'round';
    for (const n of tree.nodes) {
      const p = this._progress(n, t);
      if (p <= 0) continue;
      const i = n.id * 4;
      const [hue, sat, light] = this.season.branch(n.level / maxD);
      g.strokeStyle = `hsla(${hue},${sat}%,${light}%,0.92)`;
      g.lineWidth = Math.max(0.7, this.scale * 0.08 * Math.pow(0.7, n.level));
      g.beginPath();
      g.moveTo(pos[i], pos[i + 1]);
      g.lineTo(pos[i] + (pos[i + 2] - pos[i]) * p, pos[i + 1] + (pos[i + 3] - pos[i + 1]) * p);
      g.stroke();
    }
  }

  // The current call stack drawn on the tree: root → … → the branch that is singing.
  _focusPath(t) {
    if (this.focusId === null || this.focusId === undefined) return;
    const { g, pos, tree } = this;
    g.save();
    g.lineCap = 'round';
    for (let id = this.focusId; id >= 0; id = tree.nodes[id].parent) {
      const n = tree.nodes[id];
      const p = this._progress(n, t);
      if (p <= 0) continue;
      const i = id * 4;
      const lw = Math.max(1.4, this.scale * 0.03 * Math.pow(0.75, n.level));
      const x2 = pos[i] + (pos[i + 2] - pos[i]) * p;
      const y2 = pos[i + 1] + (pos[i + 3] - pos[i + 1]) * p;
      for (const [width, alpha] of [[lw * 4, 0.12], [lw, 0.8]]) { // soft halo + bright core (no shadowBlur)
        g.strokeStyle = `rgba(255,224,160,${alpha})`;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(pos[i], pos[i + 1]);
        g.lineTo(x2, y2);
        g.stroke();
      }
    }
    g.restore();
  }

  _blossoms(t) {
    const { g, tree, comp, pos } = this;
    for (const n of tree.nodes) {
      const bt = comp.bloom[n.id];
      if (bt === null || (t !== Infinity && t < bt)) continue;
      const age = t === Infinity ? 9 : t - bt;
      const r = Math.min(1, age / 0.8) * Math.max(1.6, this.scale * 0.018);
      g.fillStyle = this.season.bloom(n.id) + '0.88)';
      g.beginPath();
      g.arc(pos[n.id * 4 + 2], pos[n.id * 4 + 3], r, 0, 6.283);
      g.fill();
    }
  }

  _pulses(t, now) {
    const { pos } = this;
    const draw = (id, age, kind) => {
      const a = 1 - age / 2.2;
      const r = 6 + age * (this.reducedMotion ? 4 : 16);
      this._glow(pos[id * 4 + 2], pos[id * 4 + 3], r, kind === 'bell' ? `rgba(255,215,240,${a * 0.9})` : `rgba(255,220,150,${a * 0.85})`);
    };
    if (t !== Infinity) {
      for (const p of this.comp.pulses) {
        const age = t - p.time;
        if (age < 0) break;
        if (age <= 2.2) draw(p.nodeId, age, p.kind);
      }
    }
    this.livePulses = this.livePulses.filter((p) => now - p.at < 2200);
    for (const p of this.livePulses) {
      const age = (now - p.at) / 1000;
      if (age >= 0 && p.nodeId < this.tree.nodes.length) draw(p.nodeId, age, p.kind);
    }
  }

  // Seasonal particles: petals / leaves fall from bloomed tips, snow falls from the sky.
  _particles(t, dt, now) {
    if (this.reducedMotion) return;
    const { g, w } = this;
    const kind = this.season.particle;
    if (kind === 'firefly') return; // summer uses the firefly layer
    const bloomed = t === Infinity || (this.comp.levelInfo.at(-1) && t >= this.comp.levelInfo.at(-1).start);
    const rate = kind === 'snow' ? 7 : bloomed ? 1.6 : 0;
    if (this.particles.length < 80 && this.rand() < rate * dt) {
      if (kind === 'snow') {
        this.particles.push({ x: this.rand() * w, y: -10, vx: 0, vy: 14 + this.rand() * 16, r: 1 + this.rand() * 2.2, rot: 0, vr: 0, ph: this.rand() * 6 });
      } else {
        const leaves = (this.leafList ||= this.tree.nodes.filter((n) => n.leaf));
        const n = leaves[Math.floor(this.rand() * leaves.length)];
        if (n) this.particles.push({ x: this.pos[n.id * 4 + 2], y: this.pos[n.id * 4 + 3], vx: 0, vy: 12 + this.rand() * 14, r: kind === 'leaf' ? 4 : 3, rot: this.rand() * 6, vr: (this.rand() - 0.5) * 2, ph: this.rand() * 6 });
      }
    }
    const [r, gg, b] = this.season.pColor;
    for (const p of this.particles) {
      p.y += p.vy * dt;
      p.x += (Math.sin(now * 0.0012 + p.ph) * 14 + this.gust * 900 + this.weather.windPush) * dt;
      p.rot += p.vr * dt;
      const fade = Math.max(0, Math.min(1, (this.groundY + 6 - p.y) / 40));
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = `rgba(${r},${gg},${b},${0.75 * fade})`;
      g.beginPath();
      if (kind === 'snow') g.arc(0, 0, p.r, 0, 6.283);
      else g.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 6.283);
      g.fill();
      g.restore();
    }
    this.particles = this.particles.filter((p) => p.y < this.groundY + 8);
  }

  _glow(x, y, r, color) {
    const { g } = this;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, 6.283);
    g.fill();
  }
}
