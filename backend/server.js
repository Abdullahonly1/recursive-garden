// Recursive Garden — backend
// Zero-dependency Node.js server: serves the frontend and a small JSON API
// for saving, sharing and browsing compositions.

import http from 'node:http';
import { handleApi } from './src/router.js';
import { serveStatic } from './src/static.js';
import { sendJson, setCors } from './src/http.js';

const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      setCors(res);
      return await handleApi(req, res, url);
    }
    return await serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, err.status || 500, { error: err.expose ? err.message : 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`\n  🌿 Recursive Garden is growing at  http://localhost:${PORT}\n`);
});
