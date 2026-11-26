import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sendJson, readJson, HttpError } from './http.js';
import { JsonStore } from './store.js';

// The SAME modules the browser runs — one source of truth for validation & stats.
import { sanitizeParams } from '../../frontend/js/params.js';
import { growTree } from '../../frontend/js/recursion.js';
import { compose } from '../../frontend/js/composer.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(here, '../data');
const store = new JsonStore(path.join(DATA_DIR, 'compositions.json'));

const clean = (s, max) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, max);

function summarize(params) {
  const tree = growTree(params);
  const comp = compose(tree, params);
  return { calls: tree.calls, leaves: tree.leaves, notes: comp.events.filter((e) => e.type === 'note').length, duration: Math.round(comp.duration) };
}

const routes = [
  ['GET', /^\/api\/health$/, async () => ({ ok: true, time: new Date().toISOString() })],

  ['GET', /^\/api\/presets$/, async () => {
    const presets = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'presets.json'), 'utf8'));
    return { items: presets.map((p) => ({ ...p, params: sanitizeParams(p.params) })) };
  }],

  ['GET', /^\/api\/compositions$/, async () => ({ items: await store.list(30) })],

  ['POST', /^\/api\/compositions$/, async (req) => {
    const body = await readJson(req);
    if (!body.params || typeof body.params !== 'object') throw new HttpError(400, '`params` object is required');
    const params = sanitizeParams(body.params);
    const name = clean(body.name, 40) || `Garden ${params.seed}`;
    const author = clean(body.author, 30);
    const item = await store.create({ name, author, params, stats: summarize(params) });
    return [201, item];
  }],

  ['GET', /^\/api\/compositions\/([a-f0-9]{10})$/, async (_req, [id]) => {
    const item = await store.get(id);
    if (!item) throw new HttpError(404, 'Composition not found');
    return item;
  }],

  ['POST', /^\/api\/compositions\/([a-f0-9]{10})\/like$/, async (_req, [id]) => {
    const item = await store.like(id);
    if (!item) throw new HttpError(404, 'Composition not found');
    return { id: item.id, likes: item.likes };
  }],
];

export async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  for (const [method, pattern, handler] of routes) {
    const m = url.pathname.match(pattern);
    if (!m) continue;
    if (req.method !== method) continue;
    const result = await handler(req, m.slice(1));
    const [status, data] = Array.isArray(result) ? result : [200, result];
    return sendJson(res, status, data);
  }
  throw new HttpError(404, 'Not found');
}
