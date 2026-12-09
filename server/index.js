// Run the API as a plain Node server (self-hosting, local testing). Vercel uses api/*.js instead.
// No database: storing icons and the approval step belong to the Flask backend (docs/integration.md).
//
// Env: PORT (8787), ANTHROPIC_API_KEY, FLASK_ICON_MODEL, ICON_API_TOKEN (Bearer token, recommended),
//      ALLOWED_ORIGIN (CORS, comma-separated), ICONS_PER_MINUTE (10, per client), ICONS_PER_DAY (0 = no cap)

import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadKit, createAnthropicCompleter } from '../src/index.js';
import { createHandler, MAX_BODY } from './handler.js';

export { createHandler } from './handler.js';

/** Wrap the Web-standard handler in node:http. */
export function createIconServer(options) {
  const handle = createHandler(options);
  return http.createServer(async (req, res) => {
    try {
      const chunks = [];
      let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size <= MAX_BODY + 1) chunks.push(c);
      }
      if (size > MAX_BODY) {
        res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: { code: 'too_large', message: '요청이 너무 커요' } }));
      }
      const hasBody = !['GET', 'HEAD'].includes(req.method);
      const request = new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
        method: req.method,
        headers: Object.entries(req.headers).filter(([k]) => k !== 'content-length').map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v]),
        body: hasBody ? Buffer.concat(chunks) : undefined,
      });
      const response = await handle(request, { clientIp: req.socket.remoteAddress || '' });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      console.error(e);
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: { code: 'internal', message: '서버 오류' } }));
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kit = await loadKit();
  const complete = process.env.ANTHROPIC_API_KEY ? createAnthropicCompleter() : null;
  const port = Number(process.env.PORT || 8787);
  createIconServer({
    kit,
    complete,
    token: process.env.ICON_API_TOKEN || '',
    allowedOrigin: process.env.ALLOWED_ORIGIN || '',
    iconsPerMinute: Number(process.env.ICONS_PER_MINUTE || 10),
    iconsPerDay: Number(process.env.ICONS_PER_DAY || 0),
  }).listen(port, () => {
    console.log(`flask-icon server :${port} · 생성 ${complete ? '켜짐' : '꺼짐 (ANTHROPIC_API_KEY 없음)'} · 토큰 ${process.env.ICON_API_TOKEN ? '필요' : '없음'}`);
  });
}
