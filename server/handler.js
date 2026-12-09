// The HTTP API as one Web-standard handler: (Request) => Response.
// server/index.js runs it as a plain Node server; api/*.js runs it as Vercel Functions.
//
//   GET  …/health            -> { ok, specVersion, generation }
//   GET  …/spec              -> spec/style.json
//   POST …/check  { svg }    -> { passed, errors, warnings, results }
//   POST …/icons  { keyword} -> generation result (status: ready_for_review | needs_designer)
//
// Routes match on the last path segment, so /icons and /api/icons both work.

export const MAX_BODY = 64 * 1024;

export function createHandler({
  kit,
  complete = null,
  token = '',
  allowedOrigin = '',
  iconsPerMinute = 10,
  iconsPerDay = 0,
  now = () => Date.now(),
}) {
  const origins = String(allowedOrigin || '').split(',').map((s) => s.trim()).filter(Boolean);
  const hits = new Map();
  let day = { key: '', count: 0 };

  const limitedPerMinute = (key) => {
    const t = now();
    const list = (hits.get(key) || []).filter((x) => t - x < 60_000);
    if (hits.size > 5000) hits.clear();
    if (list.length >= iconsPerMinute) {
      hits.set(key, list);
      return true;
    }
    list.push(t);
    hits.set(key, list);
    return false;
  };
  const limitedPerDay = () => {
    if (!iconsPerDay) return false;
    const key = new Date(now()).toISOString().slice(0, 10);
    if (day.key !== key) day = { key, count: 0 };
    if (day.count >= iconsPerDay) return true;
    day.count += 1;
    return false;
  };

  return async function handle(request, { clientIp = '' } = {}) {
    const corsHeaders = {};
    const origin = request.headers.get('origin');
    if (origins.includes('*')) corsHeaders['access-control-allow-origin'] = '*';
    else if (origin && origins.includes(origin)) corsHeaders['access-control-allow-origin'] = origin;
    if (corsHeaders['access-control-allow-origin']) {
      corsHeaders['access-control-allow-headers'] = 'content-type, authorization';
      corsHeaders['access-control-allow-methods'] = 'GET, POST, OPTIONS';
      corsHeaders['access-control-max-age'] = '600';
    }
    corsHeaders.vary = 'Origin';

    const send = (status, body) =>
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...corsHeaders },
      });
    const fail = (status, code, message) => send(status, { error: { code, message } });

    try {
      const route = new URL(request.url).pathname.replace(/\/+$/, '').split('/').pop();
      if (request.method === 'OPTIONS') return send(204);
      if (request.method === 'GET' && route === 'health') {
        return send(200, { ok: true, specVersion: kit.spec.specVersion, generation: !!complete });
      }
      if (token && request.headers.get('authorization') !== `Bearer ${token}`) return fail(401, 'unauthorized', '토큰이 필요해요');
      if (request.method === 'GET' && route === 'spec') return send(200, kit.spec);

      if (request.method === 'POST' && (route === 'check' || route === 'icons')) {
        const body = await readJson(request);
        if (route === 'check') {
          if (typeof body.svg !== 'string') return fail(400, 'bad_request', 'svg 문자열이 필요해요');
          return send(200, kit.check(body.svg));
        }
        if (!complete) return fail(503, 'generation_off', 'ANTHROPIC_API_KEY가 없어 생성이 꺼져 있어요');
        const client = request.headers.get('authorization') || clientIp || 'anon';
        if (limitedPerMinute(client)) return fail(429, 'rate_limited', '잠시 뒤 다시 요청해 주세요');
        if (limitedPerDay()) return fail(429, 'daily_limit', '오늘 생성 한도를 다 썼어요. 내일 다시 시도해 주세요');
        return send(200, await kit.generate(body.keyword, complete));
      }
      return fail(404, 'not_found', '없는 경로예요');
    } catch (e) {
      const status = e.code === 'bad_keyword' || e.code === 'bad_request' ? 400 : e.code === 'too_large' ? 413 : e.code === 'rate_limited' ? 429 : 502;
      if (status === 502 && !['no_svg', 'provider_error', 'auth'].includes(e.code)) console.error(e);
      return fail(status, e.code || 'internal', e.message || '알 수 없는 오류');
    }
  };
}

async function readJson(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY) throw Object.assign(new Error('요청이 너무 커요'), { code: 'too_large' });
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) throw Object.assign(new Error('요청이 너무 커요'), { code: 'too_large' });
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw Object.assign(new Error('JSON 형식이 아니에요'), { code: 'bad_request' });
  }
}
