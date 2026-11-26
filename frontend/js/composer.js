// ─────────────────────────────────────────────────────────────
//  RECURSION → MUSIC MAPPING
//
//  recursion level   → one musical bar (the song grows as the tree grows)
//  level index       → chord of that bar (a gentle 4-chord cycle)
//  branch x-position → pitch (left = low, right = high) + stereo pan
//  depth             → octave lift, softer velocity, later in time
//  base case (leaf)  → glassy bell + a blossom on screen
//  trunk             → warm bass drone; every level also gets a pad chord
//
//  Pure JS (no Web Audio) — produces a timeline of events that the
//  realtime engine AND the offline WAV exporter both play.
// ─────────────────────────────────────────────────────────────

import { SCALES, KEYS, midiToFreq, noteName, degreeToSemitones, chordSemitones } from './scales.js';
import { mulberry32 } from './recursion.js';

const PROGRESSIONS = {
  5: [0, 3, 4, 1], // pentatonic-friendly
  7: [0, 5, 3, 4], // I – vi – IV – V
};

const NOTES_PER_LEVEL = [1, 2, 3, 4, 5, 6, 7, 8]; // caps melody density as branches multiply

export function compose(tree, params) {
  const steps = SCALES[params.scale].steps;
  const prog = PROGRESSIONS[steps.length] || PROGRESSIONS[5];
  const rootMidi = 48 + KEYS.indexOf(params.key); // around C3
  const beat = 60 / params.tempo;
  const bar = beat * 4;
  const intro = beat * 2;
  const rand = mulberry32(params.seed * 7 + 3);

  const { nodes, levels, bounds } = tree;
  const width = Math.max(1e-6, bounds.maxX - bounds.minX);
  const u = (n) => (n.x2 - bounds.minX) / width; // 0 (left) … 1 (right)

  const events = [];
  const pulses = []; // {nodeId, time, kind} — for visual glow
  const timing = new Array(nodes.length);
  const levelInfo = [];

  // 1. Growth timing: each level sweeps left → right during its bar.
  levels.forEach((ids, level) => {
    const start = intro + level * bar;
    const sorted = ids.slice().sort((a, b) => nodes[a].x2 - nodes[b].x2);
    sorted.forEach((id, rank) => {
      let s = start + (rank / sorted.length) * bar * 0.8;
      const p = nodes[id].parent;
      if (p >= 0) s = Math.max(s, timing[p].start + timing[p].dur); // child never before parent
      timing[id] = { start: s, dur: bar * 0.55 };
    });
  });

  // 2. Harmony + melody per level.
  levels.forEach((ids, level) => {
    const start = intro + level * bar;
    const degree = prog[(level + (params.seed % prog.length)) % prog.length];
    const chord = chordSemitones(steps, degree, 3);
    const chordRoot = rootMidi + chord[0];

    events.push({
      type: 'pad',
      time: level === 0 ? 0 : start,
      dur: bar + (level === 0 ? intro : 0) + 0.6,
      freqs: chord.map((s) => midiToFreq(rootMidi + s)),
      vel: 1,
    });
    events.push({ type: 'bass', time: start, dur: bar + 0.4, freq: midiToFreq(chordRoot - 12), vel: 1 });

    const sorted = ids.slice().sort((a, b) => nodes[a].x2 - nodes[b].x2);
    const m = Math.min(sorted.length, NOTES_PER_LEVEL[Math.min(level, NOTES_PER_LEVEL.length - 1)]);
    const octaveLift = Math.min(1, Math.floor(level / 4)) * steps.length;

    for (let k = 0; k < m; k++) {
      const id = sorted[Math.floor(((k + 0.5) * sorted.length) / m)];
      const n = nodes[id];
      let idx;
      if (k === 0) idx = degree + steps.length; // strong beat: chord tone
      else idx = Math.round(u(n) * steps.length * 2) + octaveLift;
      const midi = rootMidi + 12 + degreeToSemitones(steps, idx);
      const time = timing[id].start + (rand() - 0.5) * 0.03;
      events.push({
        type: 'note',
        time,
        freq: midiToFreq(Math.min(midi, rootMidi + 40)),
        vel: Math.max(0.22, Math.min(0.7, 0.62 - level * 0.035 + rand() * 0.08)),
        pan: (u(n) * 2 - 1) * 0.7,
        timbre: params.timbre,
      });
      pulses.push({ nodeId: id, time, kind: 'note' });
    }

    levelInfo.push({ level, start, count: ids.length, chord: noteName(chordRoot).replace(/\d/, '') });
  });

  // 3. Base cases → bells + blossoms during the outro.
  const lastStart = intro + (levels.length - 1) * bar;
  const outroStart = lastStart + bar;
  const outroLen = bar * 2;
  const leaves = nodes.filter((n) => n.leaf).sort((a, b) => a.x2 - b.x2);
  const bloom = new Array(nodes.length).fill(null);
  leaves.forEach((n, i) => {
    bloom[n.id] = Math.max(timing[n.id].start + timing[n.id].dur, outroStart + (i / leaves.length) * outroLen * 0.9);
  });

  const bellCount = Math.min(12, leaves.length);
  const tonic = chordSemitones(steps, 0, 3);
  for (let k = 0; k < bellCount; k++) {
    const n = leaves[Math.floor(((k + 0.5) * leaves.length) / bellCount)];
    const time = bloom[n.id] + rand() * 0.2;
    const semi = tonic[k % tonic.length] + 24 + (k % 2 ? 0 : 12);
    events.push({ type: 'bell', time, freq: midiToFreq(rootMidi + semi), vel: 0.16 + rand() * 0.08, pan: (u(n) * 2 - 1) * 0.8 });
    pulses.push({ nodeId: n.id, time, kind: 'bell' });
  }

  // Final resolution: tonic pad + bass under the blossoms.
  events.push({ type: 'pad', time: outroStart, dur: outroLen, freqs: tonic.map((s) => midiToFreq(rootMidi + s)), vel: 1 });
  events.push({ type: 'bass', time: outroStart, dur: outroLen, freq: midiToFreq(rootMidi - 12), vel: 1 });
  levelInfo.push({ level: 'bloom', start: outroStart, count: leaves.length, chord: params.key });

  const duration = outroStart + outroLen + 4.5; // let reverb tails ring out
  events.sort((a, b) => a.time - b.time);
  pulses.sort((a, b) => a.time - b.time);

  return { events, pulses, timing, bloom, levelInfo, duration, beat, bar };
}

// ─────────────────────────────────────────────────────────────
//  "Touch a branch": every sub-tree is itself a smaller tree
//  (self-similarity), so it gets its own little song.
//  A second recursive walk — depth-first, depth-limited — turns
//  the sub-tree into an arpeggio that climbs and falls with the
//  shape of the branches.
// ─────────────────────────────────────────────────────────────
export function composeSubtree(tree, params, rootId, maxNotes = 24) {
  const steps = SCALES[params.scale].steps;
  const rootMidi = 48 + KEYS.indexOf(params.key);
  const beat = 60 / params.tempo;
  const { nodes, bounds } = tree;
  const width = Math.max(1e-6, bounds.maxX - bounds.minX);

  // recursive size count → pick the deepest limit that fits maxNotes
  const count = (id, k) => (k === 0 ? 1 : 1 + nodes[id].children.reduce((s, c) => s + count(c, k - 1), 0));
  let limit = 0;
  while (count(rootId, limit + 1) <= maxNotes && count(rootId, limit + 1) > count(rootId, limit)) limit++;

  const order = [];
  (function walk(id, k) {            // recursive depth-first walk
    order.push(id);
    if (k === 0) return;
    for (const c of nodes[id].children) walk(c, k - 1);
  })(rootId, limit);

  const step = beat / 4;
  const baseLevel = nodes[rootId].level;
  const events = [];
  const pulses = [];
  order.forEach((id, i) => {
    const n = nodes[id];
    const u = (n.x2 - bounds.minX) / width;
    const rel = n.level - baseLevel;
    const idx = Math.round(u * steps.length * 2) + Math.min(steps.length, rel * 2);
    const midi = Math.min(rootMidi + 12 + degreeToSemitones(steps, idx), rootMidi + 40);
    const time = i * step;
    const isTip = n.leaf || rel === limit;
    events.push(isTip && n.leaf
      ? { type: 'bell', time, freq: midiToFreq(midi + 12), vel: 0.13, pan: (u * 2 - 1) * 0.8 }
      : { type: 'note', time, freq: midiToFreq(midi), vel: Math.max(0.2, 0.5 - rel * 0.06), pan: (u * 2 - 1) * 0.7, timbre: params.timbre });
    pulses.push({ nodeId: id, time, kind: isTip && n.leaf ? 'bell' : 'note' });
  });

  return { events, pulses, duration: order.length * step + 3, calls: order.length, depthShown: limit };
}
