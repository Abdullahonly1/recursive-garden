// Shared parameter schema — imported by BOTH the frontend and the backend,
// so the server validates exactly what the UI can produce.

import { SCALES, KEYS } from './scales.js';

export const PARAM_SCHEMA = {
  // --- Recursion ---
  depth:        { type: 'int',  min: 2,    max: 10,   default: 7 },
  branches:     { type: 'int',  min: 2,    max: 3,    default: 2 },
  spread:       { type: 'num',  min: 8,    max: 60,   default: 26 },
  decay:        { type: 'num',  min: 0.55, max: 0.85, default: 0.72 },
  chaos:        { type: 'num',  min: 0,    max: 1,    default: 0.25 },
  seed:         { type: 'int',  min: 1,    max: 99999, default: 42 },
  // --- Music ---
  scale:        { type: 'enum', values: Object.keys(SCALES), default: 'pentatonicMajor' },
  key:          { type: 'enum', values: KEYS, default: 'D' },
  tempo:        { type: 'int',  min: 40,   max: 90,   default: 56 },
  timbre:       { type: 'enum', values: ['kalimba', 'glass', 'harp'], default: 'kalimba' },
  // --- Atmosphere ---
  season:       { type: 'enum', values: ['spring', 'summer', 'autumn', 'winter'], default: 'spring' },
  ambient:      { type: 'enum', values: ['none', 'rain', 'wind', 'ocean', 'night'], default: 'rain' },
  ambientLevel: { type: 'num',  min: 0,    max: 1,    default: 0.5 },
  reverb:       { type: 'num',  min: 0,    max: 1,    default: 0.6 },
};

// With 3 branches the tree grows 3^depth tips, so depth is capped lower.
export const MAX_DEPTH_FOR_BRANCHES = { 2: 10, 3: 7 };

export const DEFAULT_PARAMS = Object.fromEntries(
  Object.entries(PARAM_SCHEMA).map(([k, s]) => [k, s.default])
);

/** Clamp/clean any user input into a valid parameter object. */
export function sanitizeParams(input = {}) {
  const out = {};
  for (const [key, s] of Object.entries(PARAM_SCHEMA)) {
    let v = input[key];
    if (s.type === 'enum') {
      out[key] = s.values.includes(v) ? v : s.default;
      continue;
    }
    v = Number(v);
    if (!Number.isFinite(v)) v = s.default;
    v = Math.min(s.max, Math.max(s.min, v));
    if (s.type === 'int') v = Math.round(v);
    out[key] = v;
  }
  out.depth = Math.min(out.depth, MAX_DEPTH_FOR_BRANCHES[out.branches]);
  return out;
}
