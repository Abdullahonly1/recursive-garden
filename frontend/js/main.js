// App wiring: controls → recursion → composition → audio + visuals.

import { PARAM_SCHEMA, DEFAULT_PARAMS, MAX_DEPTH_FOR_BRANCHES, sanitizeParams } from './params.js';
import { SCALES, KEYS } from './scales.js';
import { growTree } from './recursion.js';
import { compose, composeSubtree } from './composer.js';
import { Visualizer } from './visualizer.js';
import { AudioEngine } from './audio/engine.js';
import { renderWav } from './audio/exporter.js';
import { api } from './api.js';

const $ = (s) => document.querySelector(s);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── UI definition ─────────────────────────────────────────────
const pct = (v) => `${Math.round(v * 100)}%`;
const TABS = [
  {
    id: 'grow', label: '🌱 Grow',
    intro: 'Shape the recursion. Every change grows a new tree, and a new song.',
    controls: [
      { key: 'depth', label: 'Depth', step: 1, hint: 'How many times branch() calls itself before the base case' },
      { key: 'branches', label: 'Branches per call', step: 1, hint: '2 = binary tree · 3 = ternary (denser, shimmering)' },
      { key: 'spread', label: 'Spread angle', step: 1, fmt: (v) => `${v}°` },
      { key: 'decay', label: 'Length decay', step: 0.01, fmt: pct },
      { key: 'chaos', label: 'Wind', step: 0.01, fmt: pct, hint: 'Randomness in each call, plus how much the tree sways' },
      { key: 'seed', label: 'Seed', kind: 'seed', hint: 'Same seed → same tree → same song' },
    ],
  },
  {
    id: 'sound', label: '🎵 Sound',
    intro: 'Choose the musical language the tree speaks.',
    controls: [
      { key: 'scale', label: 'Scale', options: Object.entries(SCALES).map(([v, s]) => [v, s.label]) },
      { key: 'key', label: 'Key', options: KEYS.map((k) => [k, k]) },
      { key: 'tempo', label: 'Tempo', step: 1, fmt: (v) => `${v} bpm`, hint: 'One bar per recursion level' },
      { key: 'timbre', label: 'Instrument', kind: 'chips', labels: { kalimba: 'Kalimba', glass: 'Glass marimba', harp: 'Soft harp' } },
      { key: 'reverb', label: 'Space', step: 0.01, fmt: pct },
    ],
  },
  {
    id: 'mood', label: '🌙 Mood',
    intro: 'Set the season and the world around your garden.',
    controls: [
      { key: 'season', label: 'Season', kind: 'chips', labels: { spring: '🌸 Spring', summer: '🌿 Summer', autumn: '🍂 Autumn', winter: '❄️ Winter' } },
      { key: 'ambient', label: 'Ambience', kind: 'chips', labels: { none: 'Silence', rain: '🌧 Rain', wind: '🍃 Wind', ocean: '🌊 Ocean', night: '🦗 Night' } },
      { key: 'ambientLevel', label: 'Ambience level', step: 0.01, fmt: pct },
    ],
  },
];
const ALL_CONTROLS = TABS.flatMap((t) => t.controls);

const MOODS = {
  calm:  { params: { season: 'spring', scale: 'pentatonicMajor', key: 'D', tempo: 54, timbre: 'kalimba', ambient: 'rain', ambientLevel: 0.5, reverb: 0.6, depth: 8, branches: 2, spread: 24, decay: 0.73, chaos: 0.3 }, repeat: 'loop', sleep: 0 },
  focus: { params: { season: 'summer', scale: 'dorian', key: 'A', tempo: 62, timbre: 'harp', ambient: 'ocean', ambientLevel: 0.4, reverb: 0.5, depth: 9, branches: 2, spread: 18, decay: 0.77, chaos: 0.2 }, repeat: 'endless', sleep: 0 },
  sleep: { params: { season: 'winter', scale: 'pentatonicMinor', key: 'C', tempo: 42, timbre: 'glass', ambient: 'night', ambientLevel: 0.5, reverb: 0.85, depth: 7, branches: 2, spread: 28, decay: 0.72, chaos: 0.15 }, repeat: 'endless', sleep: 30 },
  dream: { params: { season: 'autumn', scale: 'lydian', key: 'F', tempo: 50, timbre: 'glass', ambient: 'wind', ambientLevel: 0.45, reverb: 0.8, depth: 6, branches: 3, spread: 32, decay: 0.69, chaos: 0.4 }, repeat: 'loop', sleep: 0 },
};

// ── State ─────────────────────────────────────────────────────
let params = { ...DEFAULT_PARAMS };
let tree, comp;
let pendingChanges = false;
let lastCaption = '';
let liveFocus = null;     // {id, until} after touching a branch
let lastStackId;
let sleepEnd = null;
let hintShown = false;
const engine = new AudioEngine();
const viz = new Visualizer($('#garden'), { reducedMotion });
const randomSeed = () => 1 + Math.floor(Math.random() * 99998);

// ── Build tabbed controls ─────────────────────────────────────
function controlHTML(c) {
  const id = `p-${c.key}`;
  if (c.kind === 'chips') {
    return `<fieldset class="chips"><legend>${c.label}</legend><div class="chip-row">${
      Object.entries(c.labels).map(([v, l]) => `<label class="chip"><input type="radio" name="${id}" value="${v}" data-param="${c.key}"><span>${l}</span></label>`).join('')
    }</div></fieldset>`;
  }
  if (c.kind === 'seed') {
    const s = PARAM_SCHEMA.seed;
    return `<div class="control"><div class="control-head"><label for="${id}">${c.label}</label></div>
      <div class="seed-row"><input type="number" id="${id}" data-param="seed" min="${s.min}" max="${s.max}" inputmode="numeric" />
      <button type="button" class="dice" id="btn-dice" aria-label="Random seed (R)" title="Random seed (R)">🎲</button></div>
      <p class="hint">${c.hint}</p></div>`;
  }
  if (c.options) {
    return `<div class="control"><div class="control-head"><label for="${id}">${c.label}</label></div>
      <select id="${id}" data-param="${c.key}">${c.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>`;
  }
  const s = PARAM_SCHEMA[c.key];
  return `<div class="control"><div class="control-head"><label for="${id}">${c.label}</label><output for="${id}" id="${id}-out"></output></div>
    <input type="range" id="${id}" data-param="${c.key}" min="${s.min}" max="${s.max}" step="${c.step}" />
    ${c.hint ? `<p class="hint">${c.hint}</p>` : ''}</div>`;
}

function buildControls() {
  const list = $('#tablist');
  const panels = $('#tabpanels');
  TABS.forEach((tab, i) => {
    const btn = document.createElement('button');
    btn.className = 'tab';
    btn.id = `tab-${tab.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', `panel-${tab.id}`);
    btn.setAttribute('aria-selected', i === 0);
    btn.tabIndex = i === 0 ? 0 : -1;
    btn.textContent = tab.label;
    btn.addEventListener('click', () => selectTab(tab.id));
    list.appendChild(btn);

    const panel = document.createElement('div');
    panel.className = 'tabpanel';
    panel.id = `panel-${tab.id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', btn.id);
    panel.hidden = i !== 0;
    panel.innerHTML = `<p class="tabpanel-intro">${tab.intro}</p>` + tab.controls.map(controlHTML).join('');
    panels.appendChild(panel);
  });

  list.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const ids = TABS.map((t) => t.id);
    const cur = ids.indexOf(document.activeElement.id.replace('tab-', ''));
    const next = ids[(cur + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
    selectTab(next);
    $(`#tab-${next}`).focus();
  });

  panels.addEventListener('input', (e) => {
    const key = e.target.dataset.param;
    if (!key) return;
    const raw = e.target.value;
    if (key === 'seed' && raw === '') return;
    params = sanitizeParams({ ...params, [key]: PARAM_SCHEMA[key].type === 'enum' ? raw : Number(raw) });
    syncControls(key === 'seed');
    if (key !== 'season') scheduleRegrow(); // season is visual-only: applies instantly
    if (key === 'ambient' && engine.state !== 'stopped') toast('The sky changes now — the ambience sound follows on the next play 🌦');
  });
  $('#btn-dice').addEventListener('click', newSeed);
}

function selectTab(id) {
  for (const t of TABS) {
    const on = t.id === id;
    $(`#tab-${t.id}`).setAttribute('aria-selected', on);
    $(`#tab-${t.id}`).tabIndex = on ? 0 : -1;
    $(`#panel-${t.id}`).hidden = !on;
  }
}

function syncControls(skipSeedInput = false) {
  for (const c of ALL_CONTROLS) {
    const v = params[c.key];
    if (c.kind === 'chips') {
      document.querySelectorAll(`input[name="p-${c.key}"]`).forEach((r) => { r.checked = r.value === v; });
      continue;
    }
    const el = $(`#p-${c.key}`);
    if (c.kind === 'seed') { if (!skipSeedInput) el.value = v; continue; }
    if (c.key === 'depth') el.max = MAX_DEPTH_FOR_BRANCHES[params.branches];
    el.value = v;
    if (!c.options) {
      const text = c.fmt ? c.fmt(v) : String(v);
      $(`#p-${c.key}-out`).textContent = text;
      el.setAttribute('aria-valuetext', text);
      el.style.setProperty('--fill', `${((v - el.min) / (el.max - el.min)) * 100}%`);
    }
  }
  document.body.dataset.season = params.season;
  viz.setSeason(params.season, params.chaos);
  viz.setWeather(params.ambient, params.ambientLevel);
  document.body.dataset.weather = params.ambient;
}

// ── Grow + compose ────────────────────────────────────────────
let regrowTimer;
function scheduleRegrow() {
  clearTimeout(regrowTimer);
  regrowTimer = setTimeout(() => {
    if (engine.state === 'stopped') regrow();
    else {
      pendingChanges = true;
      setCaption('Your changes will bloom on the next play.');
    }
  }, 120);
}

function regrow() {
  tree = growTree(params);
  comp = compose(tree, params);
  viz.setScene(tree, comp);
  pendingChanges = false;
  lastStackId = undefined;
  $('#stats').textContent =
    `${tree.calls.toLocaleString()} recursive calls · ${tree.leaves.toLocaleString()} base cases · ` +
    `${comp.events.filter((e) => e.type === 'note').length} notes · ${fmtTime(comp.duration)}`;
  updateTime(0);
}

function newSeed() {
  params.seed = randomSeed();
  syncControls();
  scheduleRegrow();
}

// ── Playback ──────────────────────────────────────────────────
async function play() {
  if (engine.state === 'playing') return pause();
  if (engine.state === 'paused') {
    await engine.resume();
    setPlayingUI(true);
    return;
  }
  if (pendingChanges) regrow();
  await engine.play(comp, params);
  setPlayingUI(true);
  lastCaption = '';
  if (!hintShown) {
    hintShown = true;
    setTimeout(() => toast('Tip: tap any branch to hear its sub-tree sing 🌿'), 2500);
  }
}

async function pause() {
  await engine.pause();
  setPlayingUI(false);
  setCaption('Paused — the garden is resting.');
}

function stop() {
  engine.stop();
  setPlayingUI(false);
  if (pendingChanges) regrow();
  updateTime(0);
  setCaption('Press play and let the garden grow.');
}

function setPlayingUI(on) {
  $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('#play-icon').setAttribute('d', on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
}

const repeatMode = () => document.querySelector('input[name="repeat"]:checked').value;

function onEnded() {
  const mode = repeatMode();
  engine.stop(0.1);
  if (mode === 'once') {
    setPlayingUI(false);
    updateTime(0);
    setCaption('The garden is in full bloom. Play again, or grow a new one.');
    return;
  }
  if (mode === 'endless') {
    params.seed = randomSeed();
    syncControls();
  }
  regrow();
  engine.play(comp, params);
}

// ── Touch a branch → its sub-tree sings ───────────────────────
function touchBranch(id) {
  const sub = composeSubtree(tree, params, id);
  engine.playLive(sub.events, params, comp.beat, sub.duration);
  viz.addLivePulses(sub.pulses, performance.now());
  liveFocus = { id, until: performance.now() + sub.duration * 1000 };
  const n = tree.nodes[id];
  setCaption(n.leaf
    ? `A base case at level ${n.level} — a single bell.`
    : `Branch at level ${n.level}: its sub-tree is a smaller tree — ${sub.calls} calls sing ${sub.depthShown} level${sub.depthShown === 1 ? '' : 's'} deep.`);
}

function bindCanvas() {
  const canvas = $('#garden');
  let lastX = null;
  canvas.addEventListener('pointermove', (e) => {
    if (lastX !== null) viz.addGust(e.clientX - lastX);
    lastX = e.clientX;
    canvas.classList.toggle('hovering', viz.hitTest(e.clientX, e.clientY) !== null);
  });
  canvas.addEventListener('pointerleave', () => { lastX = null; });
  canvas.addEventListener('click', (e) => {
    const id = viz.hitTest(e.clientX, e.clientY);
    if (id !== null) touchBranch(id);
  });
}

// ── Captions + call stack (also read by screen readers) ───────
function setCaption(text) {
  if (text === lastCaption) return;
  lastCaption = text;
  $('#caption').textContent = text;
}

function captionFor(t) {
  let current = null;
  for (const info of comp.levelInfo) if (t >= info.start) current = info;
  if (!current) return 'The soil is warming…';
  if (current.level === 'bloom') return `Base case reached — ${current.count} leaves blossom · resolving home to ${current.chord}`;
  if (current.level === 0) return `The trunk grows · chord on ${current.chord}`;
  return `Recursion level ${current.level} · ${current.count} branches · chord on ${current.chord}`;
}

function currentPulseNode(t) {
  let id = null;
  for (const p of comp.pulses) {
    if (p.time > t) break;
    id = p.nodeId;
  }
  return id;
}

const SIDE = { 2: ['left', 'right'], 3: ['left', 'centre', 'right'] };
function updateStack(id) {
  if (id === lastStackId) return;
  lastStackId = id;
  const list = $('#stack-list');
  if (id === null) {
    list.innerHTML = '<li class="frame muted">Press play, or tap a branch…</li>';
    $('#stack-depth').textContent = '';
    return;
  }
  const chain = [];
  for (let i = id; i >= 0; i = tree.nodes[i].parent) chain.unshift(tree.nodes[i]);
  const frames = chain.map((n, i) => {
    const side = i === 0 ? 'trunk' : SIDE[params.branches][Number(n.path.at(-1))];
    const cls = i === chain.length - 1 ? 'frame top' : 'frame';
    return `<li class="${cls}" style="margin-left:${Math.min(i, 10) * 6}px">branch(L${n.level}, ${side})</li>`;
  });
  const last = chain.at(-1);
  if (last.leaf) frames.push(`<li class="frame base" style="margin-left:${Math.min(chain.length, 10) * 6}px">↩ base case — return 🌸</li>`);
  list.innerHTML = frames.join('');
  $('#stack-depth').textContent = `depth ${last.level}/${tree.maxDepth}`;
}

// ── Time + animation loop ─────────────────────────────────────
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// DOM is only touched when something visible actually changed (keeps frames light).
let lastTimeText = '';
let lastPct = -1;
function updateTime(t) {
  const d = comp ? comp.duration : 0;
  const text = `${fmtTime(t)} / ${fmtTime(d)}`;
  if (text !== lastTimeText) { $('#time').textContent = text; lastTimeText = text; }
  const p = d ? Math.min(100, (t / d) * 100) : 0;
  if (Math.abs(p - lastPct) > 0.15 || p === 0) {
    $('#progress-fill').style.transform = `scaleX(${p / 100})`;
    if (Math.round(p) !== Math.round(lastPct)) $('#progress').setAttribute('aria-valuenow', Math.round(p));
    lastPct = p;
  }
}

function sleepTick(now) {
  if (!sleepEnd) return;
  const left = sleepEnd - now;
  $('#sleep-left').textContent = fmtTime(Math.max(0, left / 1000));
  engine.setFade(Math.max(0, Math.min(1, left / 90000))); // 90 s gentle fade-out
  if (left <= 0) {
    stop();
    sleepEnd = null;
    $('#sleep').value = '0';
    $('#sleep-left').textContent = '';
    engine.setFade(1);
    toast('Sleep well 🌙');
  }
}

let lastEnergy = 0;
let lastFrameAt = 0;
let frameAvg = 16;
let slowSince = 0;
// Adaptive quality: if frames stay slow for 2 s, lighten the visuals so the
// browser always has headroom for audio. Music always wins over pixels.
function adaptQuality(now) {
  if (lastFrameAt) frameAvg = frameAvg * 0.92 + (now - lastFrameAt) * 0.08;
  lastFrameAt = now;
  if (viz.lowPower || document.hidden) return;
  if (frameAvg > 30) {
    slowSince ||= now;
    if (now - slowSince > 2000) viz.lowPower = true;
  } else slowSince = 0;
}

function frame(now) {
  adaptQuality(now);
  // in low-power mode draw every other frame (~30 fps is plenty for a calm scene)
  if (viz.lowPower && viz.frameNo % 2 === 1 && engine.state !== 'stopped') {
    viz.frameNo++;
    if (engine.state === 'playing' && engine.position >= comp.duration) onEnded();
    sleepTick(now);
    requestAnimationFrame(frame);
    return;
  }
  let t = Infinity;
  if (engine.state !== 'stopped') {
    t = engine.position;
    updateTime(t);
    if (engine.state === 'playing') {
      if (!(liveFocus && now < liveFocus.until)) setCaption(captionFor(t));
      if (t >= comp.duration) onEnded();
    }
  }
  let focus = null;
  if (liveFocus && now < liveFocus.until) focus = liveFocus.id;
  else if (engine.state !== 'stopped') focus = currentPulseNode(t);
  viz.focusId = focus;
  updateStack(focus);

  const energy = engine.energy();
  viz.render(t, now, energy);
  const en = Math.min(1, energy * 2.2);
  if (Math.abs(en - lastEnergy) > 0.04) { $('#play').style.setProperty('--energy', en.toFixed(2)); lastEnergy = en; }
  sleepTick(now);
  requestAnimationFrame(frame);
}

// ── Export / share ────────────────────────────────────────────
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const fileBase = () => `recursive-garden-${params.season}-${params.scale}-${params.key.replace('#', 's')}-seed${params.seed}`;

async function exportWav() {
  const btn = $('#btn-wav');
  if (btn.disabled) return;
  btn.disabled = true;
  btn.textContent = '⏳ Rendering…';
  try {
    if (pendingChanges && engine.state === 'stopped') regrow();
    const blob = await renderWav(comp, params);
    download(blob, `${fileBase()}.wav`);
    toast('Your composition is downloading 🎶');
  } catch (err) {
    console.error(err);
    toast('Sorry — export failed in this browser.');
  } finally {
    btn.disabled = false;
    btn.textContent = '⬇ WAV';
  }
}

function exportPng() {
  viz.render(Infinity, performance.now(), 0);
  $('#garden').toBlob((b) => b && download(b, `${fileBase()}.png`));
  toast('Image saved 🖼');
}

function openShare() {
  $('#share-name').value = `${params.season[0].toUpperCase() + params.season.slice(1)} garden ${params.seed}`;
  $('#share-dialog').showModal();
}

async function share() {
  try {
    const saved = await api.save($('#share-name').value, $('#share-author').value, params);
    const url = `${location.origin}${location.pathname}?c=${saved.id}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    history.replaceState(null, '', `?c=${saved.id}`);
    toast('Planted! Share link copied to clipboard 🔗');
  } catch (err) {
    toast(`Could not save: ${err.message}. Is the backend running?`);
  }
}

// ── Gallery ───────────────────────────────────────────────────
function card(item, onPick) {
  const li = document.createElement('li');
  const b = document.createElement('button');
  const p = item.params;
  b.innerHTML = '<strong></strong><small></small>';
  b.querySelector('strong').textContent = item.name;
  b.querySelector('small').textContent = item.description
    || `${item.author ? `by ${item.author} · ` : ''}${p.season} · ${SCALES[p.scale]?.label.split(' (')[0] ?? p.scale} · depth ${p.depth}`;
  b.addEventListener('click', () => onPick(item));
  li.appendChild(b);
  return li;
}

function loadParams(p, name) {
  params = sanitizeParams(p);
  syncControls();
  if (engine.state !== 'stopped') stop();
  regrow();
  if (name) toast(`Loaded “${name}” — press play`);
}

async function openGallery() {
  const dlg = $('#gallery-dialog');
  const pick = (item) => { dlg.close(); loadParams(item.params, item.name); };
  const presetList = $('#preset-list');
  const communityList = $('#community-list');
  presetList.innerHTML = communityList.innerHTML = '<li class="muted">Loading…</li>';
  dlg.showModal();
  try {
    const [presets, community] = await Promise.all([api.presets(), api.list()]);
    presetList.replaceChildren(...presets.items.map((i) => card(i, pick)));
    communityList.replaceChildren(...(community.items.length
      ? community.items.map((i) => card(i, pick))
      : [Object.assign(document.createElement('li'), { className: 'muted', textContent: 'No shared gardens yet — be the first!' })]));
  } catch {
    presetList.innerHTML = communityList.innerHTML = '<li class="muted">The gallery needs the backend server (npm start).</li>';
  }
}

// ── Welcome / moods ───────────────────────────────────────────
function showWelcome() {
  const w = $('#welcome');
  w.classList.remove('leaving');
  w.hidden = false;
  w.querySelector('.mood').focus();
}

function hideWelcome() {
  const w = $('#welcome');
  w.classList.add('leaving');
  setTimeout(() => { w.hidden = true; }, 900);
}

async function chooseMood(name) {
  const m = MOODS[name];
  hideWelcome();
  params = sanitizeParams({ ...params, ...m.params, seed: randomSeed() });
  syncControls();
  document.querySelector(`input[name="repeat"][value="${m.repeat}"]`).checked = true;
  setSleep(m.sleep);
  if (engine.state !== 'stopped') engine.stop(0.3);
  regrow();
  await play();
}

function setSleep(minutes) {
  $('#sleep').value = String(minutes);
  sleepEnd = minutes ? performance.now() + minutes * 60000 : null;
  if (!minutes) { $('#sleep-left').textContent = ''; engine.setFade(1); }
  else toast(`Sleep timer: the garden will fade out in ${minutes} min 🌙`);
}

// ── Toast ─────────────────────────────────────────────────────
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
}

// ── Breathing guide / zen ─────────────────────────────────────
let breatheTimer;
function toggleBreathe() {
  const el = $('#breathe');
  const on = el.hidden;
  el.hidden = !on;
  $('#btn-breathe').setAttribute('aria-pressed', on);
  clearInterval(breatheTimer);
  if (!on) return;
  const label = el.querySelector('.breathe-label');
  const cycle = () => {
    label.textContent = 'breathe in';
    setTimeout(() => (label.textContent = 'breathe out'), 4000);
  };
  cycle();
  breatheTimer = setInterval(cycle, 10000);
}

function toggleZen() {
  const on = document.body.classList.toggle('zen');
  $('#btn-zen').setAttribute('aria-pressed', on);
  if (on) toast('Zen mode — press Z or Esc to return');
  layoutInsets();
}

function layoutInsets() {
  const zen = document.body.classList.contains('zen');
  const w = innerWidth;
  const left = zen || w <= 860 ? 0 : 350;
  const right = zen || w <= 1180 ? 0 : 250;
  const bottom = zen ? 0 : w > 860 ? 120 : 320;
  viz.setInsets(left, bottom, right);
}

// ── Wire everything ───────────────────────────────────────────
function bind() {
  $('#play').addEventListener('click', play);
  $('#stop').addEventListener('click', stop);
  $('#volume').addEventListener('input', (e) => engine.setVolume(Number(e.target.value)));
  $('#sleep').addEventListener('change', (e) => setSleep(Number(e.target.value)));
  $('#btn-wav').addEventListener('click', exportWav);
  $('#btn-png').addEventListener('click', exportPng);
  $('#btn-share').addEventListener('click', openShare);
  $('#share-dialog').addEventListener('close', () => { if ($('#share-dialog').returnValue === 'save') share(); });
  $('#btn-gallery').addEventListener('click', openGallery);
  $('#btn-about').addEventListener('click', () => $('#about-dialog').showModal());
  $('#btn-moods').addEventListener('click', showWelcome);
  $('#btn-breathe').addEventListener('click', toggleBreathe);
  $('#btn-zen').addEventListener('click', toggleZen);
  $('#btn-reset').addEventListener('click', () => loadParams(DEFAULT_PARAMS));
  document.querySelectorAll('.mood').forEach((b) => b.addEventListener('click', () => chooseMood(b.dataset.mood)));
  $('#welcome-explore').addEventListener('click', hideWelcome);
  $('#panel-toggle').addEventListener('click', () => {
    const collapsed = $('#panel').classList.toggle('collapsed');
    $('#panel-toggle').setAttribute('aria-expanded', !collapsed);
  });
  addEventListener('resize', layoutInsets);
  bindCanvas();

  addEventListener('keydown', (e) => {
    if (!$('#welcome').hidden) { if (e.key === 'Escape') hideWelcome(); return; }
    if (e.target.closest('input, select, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const seasons = ['spring', 'summer', 'autumn', 'winter'];
    if (k === ' ') { e.preventDefault(); play(); }
    else if (k === 's') stop();
    else if (k === 'r') newSeed();
    else if (k === 'z' || (k === 'escape' && document.body.classList.contains('zen'))) toggleZen();
    else if (k === 'e') exportWav();
    else if (k >= '1' && k <= '4') { params.season = seasons[Number(k) - 1]; syncControls(); toast(`${params.season[0].toUpperCase()}${params.season.slice(1)} 🍃`); }
  });
}

async function init() {
  buildControls();
  bind();
  if (innerWidth <= 860) {
    $('#panel').classList.add('collapsed');
    $('#panel-toggle').setAttribute('aria-expanded', 'false');
  }
  const id = new URLSearchParams(location.search).get('c');
  if (id) {
    try {
      const saved = await api.get(id);
      params = sanitizeParams(saved.params);
      toast(`Loaded “${saved.name}” — press play`);
    } catch {
      toast('That shared garden could not be found.');
    }
  }
  syncControls();
  layoutInsets();
  regrow();
  if (!id) showWelcome();
  requestAnimationFrame(frame);
}

init();
