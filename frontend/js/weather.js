// ─────────────────────────────────────────────────────────────
//  Living weather: the sky follows the chosen ambience.
//
//  rain  → drifting clouds, slanted rain, splashes on the ground, dimmed stars
//  wind  → fast clouds, flowing wind streaks, the tree sways harder
//  ocean → a moonlit sea below the tree, rolling waves, a shimmering reflection
//  night → a large glowing moon, extra fireflies, the odd shooting star
//  none  → a clear starry sky
//
//  Every layer has a "mix" value that eases toward its target, so switching
//  the ambience cross-fades the weather (about 2 s) instead of cutting.
// ─────────────────────────────────────────────────────────────

const KINDS = ['clear', 'rain', 'wind', 'ocean', 'night'];

function makeCloudSprite(seed) {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 170;
  const g = c.getContext('2d');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const x = 70 + r() * 280;
    const y = 70 + r() * 45;
    const rad = 40 + r() * 55;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(185,198,220,0.55)');
    grad.addColorStop(1, 'rgba(185,198,220,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, rad, 0, 6.283);
    g.fill();
  }
  return c;
}

export class Weather {
  constructor(reducedMotion = false) {
    this.reducedMotion = reducedMotion;
    this.target = { clear: 1, rain: 0, wind: 0, ocean: 0, night: 0 };
    this.mix = { ...this.target };
    this.rand = Math.random;
    this.sprites = [11, 23, 47].map(makeCloudSprite);
    this.clouds = Array.from({ length: 8 }, (_, i) => ({
      x: Math.random() * 1.6 - 0.3, y: 0.03 + Math.random() * 0.3, scale: 0.8 + Math.random() * 1.2,
      speed: 0.4 + Math.random() * 0.8, sprite: i % 3,
    }));
    this.drops = Array.from({ length: 280 }, () => ({ x: Math.random(), y: Math.random(), v: 0.8 + Math.random() * 0.5, len: 12 + Math.random() * 12 }));
    this.splashes = [];
    this.streaks = Array.from({ length: 28 }, () => ({ x: Math.random(), y: 0.12 + Math.random() * 0.7, len: 80 + Math.random() * 160, v: 0.6 + Math.random() * 0.8, ph: Math.random() * 6 }));
    this.shooting = null;
    this.nextShoot = 4000;
  }

  /** @param type ambience name, @param level 0…1 ambience level */
  set(type, level) {
    const strength = 0.4 + level * 0.6;
    for (const k of KINDS) this.target[k] = 0;
    if (type === 'none' || !KINDS.includes(type)) this.target.clear = 1;
    else this.target[type] = strength;
  }

  update(dt) {
    const k = Math.min(1, dt * 1.6);
    for (const key of KINDS) this.mix[key] += (this.target[key] - this.mix[key]) * k;
  }

  /** extra sway for the tree's forward-kinematics */
  get swayBoost() { return this.mix.wind * 0.022 + this.mix.rain * 0.005; }
  /** constant push for falling petals / leaves */
  get windPush() { return this.mix.wind * 90 + this.mix.rain * 15; }
  /** how visible the stars are */
  get starLight() { return Math.max(0.15, 1 - this.mix.rain * 0.85 - this.mix.wind * 0.25) + this.mix.night * 0.3; }
  get fireflyBoost() { return this.mix.night; }

  // ── Layers behind the tree ────────────────────────────────
  back(g, s) {
    const m = this.mix;
    // Sky tint
    const tints = [
      [m.rain, '30,38,54', 0.42],
      [m.wind, '44,54,74', 0.16],
      [m.ocean, '18,62,74', 0.22],
      [m.night, '4,6,22', 0.35],
    ];
    for (const [amt, rgb, max] of tints) {
      if (amt < 0.01) continue;
      g.fillStyle = `rgba(${rgb},${amt * max})`;
      g.fillRect(0, 0, s.w, s.h);
    }
    this._moon(g, s);
    this._clouds(g, s);
  }

  // ── Layers between ground and tree ────────────────────────
  ground(g, s) {
    this._ocean(g, s);
  }

  // ── Layers in front of the tree ───────────────────────────
  front(g, s) {
    if (this.reducedMotion) return;
    this._rain(g, s);
    this._streaks(g, s);
    this._shootingStar(g, s);
  }

  _moon(g, s) {
    const amt = Math.max(this.mix.night, this.mix.ocean * 0.85, this.mix.clear * 0.35);
    if (amt < 0.02) return;
    // top-right corner, clear of the canopy
    const x = s.w - (s.w > 860 ? 110 : 70);
    const y = s.w > 860 ? 150 : 120;
    const r = s.w > 860 ? 30 : 22;
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 5);
    glow.addColorStop(0, `rgba(255,244,214,${0.22 * amt})`);
    glow.addColorStop(1, 'rgba(255,244,214,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(x, y, r * 5, 0, 6.283);
    g.fill();
    const disc = g.createRadialGradient(x - 10, y - 10, 2, x, y, r);
    disc.addColorStop(0, `rgba(255,250,235,${0.95 * amt})`);
    disc.addColorStop(1, `rgba(236,228,205,${0.9 * amt})`);
    g.fillStyle = disc;
    g.beginPath();
    g.arc(x, y, r, 0, 6.283);
    g.fill();
    g.fillStyle = `rgba(200,190,170,${0.25 * amt})`;
    for (const [dx, dy, cr] of [[-9, -6, 7], [10, 8, 5], [6, -12, 3.5], [-4, 13, 4]]) {
      g.beginPath();
      g.arc(x + dx, y + dy, cr, 0, 6.283);
      g.fill();
    }
    this.moonPos = { x, y, amt };
  }

  _clouds(g, s) {
    const amt = Math.max(this.mix.rain, this.mix.wind * 0.75, this.mix.ocean * 0.3, this.mix.clear * 0.12);
    if (amt < 0.02) return;
    const speed = 0.006 + this.mix.wind * 0.05 + this.mix.rain * 0.01;
    g.save();
    for (const c of this.clouds) {
      if (!this.reducedMotion) {
        c.x += speed * c.speed * s.dt + s.gust * 0.02;
        if (c.x > 1.35) { c.x = -0.45; c.y = 0.03 + Math.random() * 0.3; }
        if (c.x < -0.5) c.x = 1.3;
      }
      const sp = this.sprites[c.sprite];
      const w = sp.width * c.scale;
      const h = sp.height * c.scale;
      g.globalAlpha = amt * (0.28 + this.mix.rain * 0.25);
      g.drawImage(sp, c.x * s.w - w / 2, c.y * s.h, w, h);
    }
    g.restore();
  }

  _ocean(g, s) {
    const o = this.mix.ocean;
    if (o < 0.02) return;
    const y0 = s.groundY - 60; // sea horizon; the tree stands on a small island
    const grad = g.createLinearGradient(0, y0, 0, s.h);
    grad.addColorStop(0, `rgba(40,100,120,${0.32 * o})`);
    grad.addColorStop(1, `rgba(8,24,40,${0.55 * o})`);
    g.fillStyle = grad;
    g.fillRect(0, y0, s.w, s.h - y0);
    // horizon glow
    g.fillStyle = `rgba(190,230,235,${0.12 * o})`;
    g.fillRect(0, y0, s.w, 1.5);
    // island under the trunk
    if (s.trunkX !== undefined) {
      const isl = g.createRadialGradient(s.trunkX, s.groundY + 4, 4, s.trunkX, s.groundY + 4, 130);
      isl.addColorStop(0, `rgba(30,48,46,${0.95 * o})`);
      isl.addColorStop(1, 'rgba(30,48,46,0)');
      g.fillStyle = isl;
      g.beginPath();
      g.ellipse(s.trunkX, s.groundY + 4, 130, 22, 0, 0, 6.283);
      g.fill();
    }
    const tt = this.reducedMotion ? 0 : s.now * 0.0006;
    g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      const y = y0 + 8 + i * i * 2.6 + i * 6; // perspective: waves spread out toward the viewer
      g.strokeStyle = `rgba(175,225,235,${(0.1 + i * 0.012) * o})`;
      g.beginPath();
      for (let x = 0; x <= s.w; x += 16) {
        const yy = y + Math.sin(x * 0.012 + tt * (1 + i * 0.3) + i) * (2 + i * 0.8);
        x === 0 ? g.moveTo(x, yy) : g.lineTo(x, yy);
      }
      g.stroke();
    }
    // moon reflection: shimmering dashes on the water
    if (this.moonPos) {
      const { x } = this.moonPos;
      for (let i = 0; i < 12; i++) {
        const y = y0 + 4 + i * 8;
        const wob = Math.sin(tt * 3 + i * 1.7) * (3 + i);
        const len = 14 + i * 3 + Math.sin(tt * 4 + i) * 6;
        g.strokeStyle = `rgba(255,240,205,${(0.35 - i * 0.03) * o})`;
        g.beginPath();
        g.moveTo(x - len / 2 + wob, y);
        g.lineTo(x + len / 2 + wob, y);
        g.stroke();
      }
    }
  }

  _rain(g, s) {
    const r = this.mix.rain;
    if (r < 0.02) return;
    const count = Math.floor(this.drops.length * r * (this.lowPower ? 0.45 : 1));
    const slant = 0.18 + s.gust * 4;
    g.strokeStyle = `rgba(195,212,235,${0.28 + r * 0.12})`;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < count; i++) {
      const d = this.drops[i];
      const speed = 620 * d.v;
      let px = d.x * (s.w + 200) - 100;
      let py = d.y * s.h;
      py += speed * s.dt;
      px += speed * slant * s.dt;
      const floor = s.groundY - 4 + (i % 7) * 4;
      if (py > floor) {
        if (this.splashes.length < 70 && Math.random() < 0.6) this.splashes.push({ x: px, y: floor, age: 0 });
        py = -Math.random() * 120;
        px = Math.random() * (s.w + 200) - 100;
      }
      d.x = (px + 100) / (s.w + 200);
      d.y = py / s.h;
      g.moveTo(px, py);
      g.lineTo(px - d.len * slant, py - d.len);
    }
    g.stroke();
    // splashes: tiny expanding ellipses
    g.lineWidth = 0.8;
    for (const sp of this.splashes) {
      sp.age += s.dt;
      const a = 1 - sp.age / 0.35;
      if (a <= 0) continue;
      g.strokeStyle = `rgba(200,220,240,${a * 0.45 * r})`;
      g.beginPath();
      g.ellipse(sp.x, sp.y, 2 + sp.age * 22, 1 + sp.age * 5, 0, 0, 6.283);
      g.stroke();
    }
    this.splashes = this.splashes.filter((sp) => sp.age < 0.35);
  }

  _streaks(g, s) {
    const wnd = this.mix.wind;
    if (wnd < 0.02) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineWidth = 1.6;
    const tt = s.now * 0.001;
    const streaks = this.lowPower ? this.streaks.slice(0, 12) : this.streaks;
    for (const st of streaks) {
      st.x += (st.v * (0.25 + wnd * 0.5) + s.gust * 2) * s.dt;
      if (st.x > 1.3) { st.x = -0.3; st.y = 0.12 + Math.random() * 0.7; }
      const x0 = st.x * s.w;
      const y0 = st.y * s.h;
      g.strokeStyle = `rgba(220,235,240,${0.18 * wnd})`;
      g.beginPath();
      for (let k = 0; k <= 10; k++) {
        const x = x0 + (st.len * k) / 10;
        const y = y0 + Math.sin(tt * 1.5 + st.ph + k * 0.45) * 7;
        k === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
  }

  _shootingStar(g, s) {
    const n = this.mix.night;
    if (n < 0.3) return;
    if (!this.shooting && s.now > this.nextShoot) {
      this.shooting = { x: s.w * (0.3 + Math.random() * 0.5), y: s.h * (0.05 + Math.random() * 0.15), age: 0 };
      this.nextShoot = s.now + 9000 + Math.random() * 12000;
    }
    const sh = this.shooting;
    if (!sh) return;
    sh.age += s.dt;
    const life = 1.1;
    if (sh.age > life) { this.shooting = null; return; }
    const p = sh.age / life;
    const hx = sh.x - p * 260;
    const hy = sh.y + p * 110;
    const grad = g.createLinearGradient(hx, hy, hx + 90, hy - 38);
    grad.addColorStop(0, `rgba(255,250,235,${(1 - p) * 0.9 * n})`);
    grad.addColorStop(1, 'rgba(255,250,235,0)');
    g.strokeStyle = grad;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(hx + 90, hy - 38);
    g.stroke();
  }
}
