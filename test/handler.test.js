import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadKit } from '../src/index.js';
import { createHandler } from '../server/handler.js';
import vercel, { clientIp } from '../server/vercel.js';

const kit = await loadKit();
const svg = `<svg width="77" height="77" viewBox="0 0 77 77" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="76.9231" height="76.9231" rx="12.8205" fill="#F4F7FF"/><circle cx="38" cy="38" r="20" fill="#ADC7FF"/><rect x="30" y="30" width="16" height="16" fill="#6695FF"/><path d="M38 18v8" stroke="#264068"/></svg>`;
const complete = async () => `METAPHOR: 테스트\n${svg}`;
const post = (path, body, headers = {}) =>
  new Request('https://icons.example.com' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('routes work under an /api prefix, as on Vercel', async () => {
  const h = createHandler({ kit, complete });
  assert.equal((await (await h(new Request('https://x.dev/api/health'))).json()).generation, true);
  const res = await h(post('/api/icons', { keyword: '족보' }), { clientIp: '1.1.1.1' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'ready_for_review');
});

test('CORS answers only the allowed origins', async () => {
  const h = createHandler({ kit, complete, allowedOrigin: 'https://khyunaa.github.io, https://admin.example.com' });
  const ok = await h(new Request('https://x.dev/api/icons', { method: 'OPTIONS', headers: { origin: 'https://khyunaa.github.io' } }));
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://khyunaa.github.io');
  const other = await h(new Request('https://x.dev/api/health', { headers: { origin: 'https://evil.example' } }));
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('per-visitor and per-day limits', async () => {
  const h = createHandler({ kit, complete, iconsPerMinute: 2, iconsPerDay: 3 });
  const go = (ip) => h(post('/icons', { keyword: '족보' }), { clientIp: ip });
  assert.equal((await go('a')).status, 200);
  assert.equal((await go('a')).status, 200);
  const third = await go('a');
  assert.equal(third.status, 429);
  assert.equal((await third.json()).error.code, 'rate_limited');
  assert.equal((await go('b')).status, 200);
  const day = await go('c');
  assert.equal(day.status, 429);
  assert.equal((await day.json()).error.code, 'daily_limit');
});

test('the Vercel entry reads the visitor IP and reports generation off without a key', async () => {
  assert.equal(clientIp(new Request('https://x.dev', { headers: { 'x-forwarded-for': '9.9.9.9, 10.0.0.1' } })), '9.9.9.9');
  const saved = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const res = await vercel.fetch(new Request('https://x.dev/api/health', { headers: { origin: 'https://khyunaa.github.io' } }));
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.generation, false);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://khyunaa.github.io');
  } finally {
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
  }
});
