// ─────────────────────────────────────────────────────────────
//  THE RECURSIVE ALGORITHM — a seeded fractal tree.
//
//  branch(level) draws one limb, then calls itself `branches`
//  times for the child limbs, each shorter by `decay` and turned
//  by `spread` (+ seeded randomness from `chaos`).
//  Base case: level === depth  →  the limb becomes a leaf (tip).
//
//  Pure JS (no DOM) so the backend can reuse it for stats.
// ─────────────────────────────────────────────────────────────

/** Small deterministic PRNG so the same seed always grows the same tree (and song). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_NODES = 4000; // safety net

/**
 * @returns {{nodes: object[], levels: number[][], bounds: object, calls: number, leaves: number, maxDepth: number}}
 */
export function growTree(params) {
  const { depth, branches, spread, decay, chaos, seed } = params;
  const rand = mulberry32(seed);
  const spreadRad = (spread * Math.PI) / 180;
  const nodes = [];
  const levels = [];
  let calls = 0;

  function branch(x, y, angle, length, level, parent, path) {
    calls++;
    const x2 = x + Math.cos(angle) * length;
    const y2 = y + Math.sin(angle) * length;
    const node = { id: nodes.length, parent, level, path, x1: x, y1: y, x2, y2, angle, length, leaf: false, children: [] };
    nodes.push(node);
    if (parent >= 0) nodes[parent].children.push(node.id);
    (levels[level] ||= []).push(node.id);

    // ── Base case ──
    if (level >= depth || nodes.length >= MAX_NODES) {
      node.leaf = true;
      return;
    }

    // ── Recursive case ──
    for (let i = 0; i < branches; i++) {
      const t = branches === 1 ? 0 : (i / (branches - 1)) * 2 - 1; // -1 … 1
      const jitter = (rand() - 0.5) * chaos * spreadRad * 1.2;
      const centre = branches === 3 && i === 1;
      const childLen = length * decay * (centre ? 0.88 : 1) * (1 + (rand() - 0.5) * chaos * 0.35);
      branch(x2, y2, angle + t * spreadRad + jitter, childLen, level + 1, node.id, path + i);
    }
  }

  // Trunk: starts at the origin, points straight up (negative y), length 1.
  branch(0, 0, -Math.PI / 2, 1, 0, -1, '');

  const bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  for (const n of nodes) {
    bounds.minX = Math.min(bounds.minX, n.x1, n.x2);
    bounds.maxX = Math.max(bounds.maxX, n.x1, n.x2);
    bounds.minY = Math.min(bounds.minY, n.y1, n.y2);
    bounds.maxY = Math.max(bounds.maxY, n.y1, n.y2);
  }

  return {
    nodes,
    levels,
    bounds,
    calls,
    leaves: nodes.filter((n) => n.leaf).length,
    maxDepth: levels.length - 1,
  };
}
