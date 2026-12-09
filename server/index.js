// A small HTTP service that Flask's backend or admin calls. No framework, no database:
// storing icons and the approval step belong to the Flask backend (docs/integration.md).
//
//   GET  /health            -> { ok, specVersion, generation }
//   GET  /spec              -> spec/style.json
//   POST /check  { svg }    -> { passed, errors, warnings, results }
//   POST /icons  { keyword} -> generation result (status: ready_for_review | needs_designer)
//
// Env: PORT (8787), ANTHROPIC_API_KEY, FLASK_ICON_MODEL, ICON_API_TOKEN (Bearer token, recommended),
//      ALLOWED_ORIGIN (CORS, e.g. https://admin.example.com), ICONS_PER_MINUTE (10, per client)

import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadKit, createAnthropicCompleter } from '../src/index.js';

const MAX_BODY = 64 * 1024;

export function createIconServer({ kit, complete = null, token = '', allowedOrigin = '', iconsPerMinute = 10, now = () => Date.now() }) {
  const hits = new Map();

  const limited = (key) => {
    const t = now();
    const list = (hits.get(key) || []).filter((x) => t - x < 60_000);
    if (list.length >= iconsPerMinute) {
      hits.set(key, list);
      return true;
    }
    list.push(t);
    hits.set(key, list);
    return false;
  };

  return http.createServer(async (req, res) => {
    const send = (status, body) => {
      const headers = { 'content-type': 'application/json; charset=utf-8' };
      if (allowedOrigin) {
        headers['access-control-allow-origin'] = allowedOrigin;
        headers['access-control-allow-headers'] = 'content-type, authorization';
        headers['access-control-allow-methods'] = 'GET, POST, OPTIONS';
        headers.vary = 'Origin';
      }
      res.writeHead(status, headers);
      res.end(body === undefined ? '' : JSON.stringify(body));
    };
    const fail = (status, code, message) => send(status, { error: { code, message } });

    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'OPTIONS') return send(204);
      if (req.method === 'GET' && url.pathname === '/health') {
        return send(200, { ok: true, specVersion: kit.spec.specVersion, generation: !!complete });
      }
      if (token && req.headers.authorization !== `Bearer ${token}`) return fail(401, 'unauthorized', '토큰이 필요해요');
      if (req.method === 'GET' && url.pathname === '/spec') return send(200, kit.spec);

      if (req.method === 'POST' && (url.pathname === '/check' || url.pathname === '/icons')) {
        const body = await readJson(req);
        if (url.pathname === '/check') {
          if (typeof body.svg !== 'string') return fail(400, 'bad_request', 'svg 문자열이 필요해요');
          return send(200, kit.check(body.svg));
        }
        if (!complete) return fail(503, 'generation_off', 'ANTHROPIC_API_KEY가 없어 생성이 꺼져 있어요');
        const client = req.headers.authorization || req.socket.remoteAddress || 'anon';
        if (limited(client)) return fail(429, 'rate_limited', '잠시 뒤 다시 요청해 주세요');
        return send(200, await kit.generate(body.keyword, complete));
      }
      return fail(404, 'not_found', '없는 경로예요');
    } catch (e) {
      const status = e.code === 'bad_keyword' || e.code === 'bad_request' ? 400 : e.code === 'too_large' ? 413 : e.code === 'rate_limited' ? 429 : 502;
      if (status === 502 && !['no_svg', 'provider_error', 'auth'].includes(e.code)) console.error(e);
      return fail(status, e.code || 'internal', e.message || '알 수 없는 오류');
    }
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size <= MAX_BODY) chunks.push(c);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return reject(Object.assign(new Error('요청이 너무 커요'), { code: 'too_large' }));
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('JSON 형식이 아니에요'), { code: 'bad_request' }));
      }
    });
    req.on('error', reject);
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
  }).listen(port, () => {
    console.log(`flask-icon server :${port} · 생성 ${complete ? '켜짐' : '꺼짐 (ANTHROPIC_API_KEY 없음)'} · 토큰 ${process.env.ICON_API_TOKEN ? '필요' : '없음'}`);
  });
}
