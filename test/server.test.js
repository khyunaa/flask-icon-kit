import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { loadKit, ROOT } from '../src/index.js';
import { createIconServer } from '../server/index.js';

const kit = await loadKit();
const svg = `<svg width="77" height="77" viewBox="0 0 77 77" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="76.9231" height="76.9231" rx="12.8205" fill="#F4F7FF"/><circle cx="38" cy="38" r="20" fill="#ADC7FF"/><rect x="30" y="30" width="16" height="16" fill="#6695FF"/><path d="M38 18v8" stroke="#264068"/></svg>`;
const complete = async () => `METAPHOR: 테스트\n${svg}`;

async function start(opts) {
  const server = createIconServer({ kit, ...opts });
  await new Promise((r) => server.listen(0, r));
  after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  return (p, init = {}) => fetch(base + p, init);
}
const post = (body, headers = {}) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('health, spec, check and icons work end to end', async () => {
  const call = await start({ complete });
  assert.equal((await (await call('/health')).json()).generation, true);
  assert.equal((await (await call('/spec')).json()).specVersion, kit.spec.specVersion);
  const checked = await (await call('/check', post({ svg }))).json();
  assert.equal(checked.passed, true);
  const res = await call('/icons', post({ keyword: '족보' }));
  assert.equal(res.status, 200);
  const icon = await res.json();
  assert.equal(icon.status, 'ready_for_review');
  assert.equal(icon.keyword, '족보');
});

test('generation is off without a model, and inputs are validated', async () => {
  const call = await start({});
  assert.equal((await call('/icons', post({ keyword: '족보' }))).status, 503);
  assert.equal((await call('/check', post({}))).status, 400);
  assert.equal((await call('/check', post('{oops'))).status, 400);
  assert.equal((await call('/check', post({ svg: 'x'.repeat(70 * 1024) }))).status, 413);
  assert.equal((await call('/nope')).status, 404);
});

test('a token is required when set, and generation is rate limited', async () => {
  const call = await start({ complete, token: 's3cret', iconsPerMinute: 2 });
  assert.equal((await call('/health')).status, 200);
  assert.equal((await call('/icons', post({ keyword: '족보' }))).status, 401);
  const auth = { authorization: 'Bearer s3cret' };
  assert.equal((await call('/icons', post({ keyword: '족보' }, auth))).status, 200);
  assert.equal((await call('/icons', post({ keyword: '족보' }, auth))).status, 200);
  assert.equal((await call('/icons', post({ keyword: '족보' }, auth))).status, 429);
  assert.equal((await call('/icons', post({ keyword: '' }, { authorization: 'Bearer s3cret' }))).status, 429);
});

test('bad keywords return 400', async () => {
  const call = await start({ complete });
  const res = await call('/icons', post({ keyword: '' }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'bad_keyword');
});

test('CLI check exits 0 on the examples and 1 on the hobby reference', async () => {
  const run = promisify(execFile);
  const cli = path.join(ROOT, 'cli/flask-icon.js');
  const ok = await run('node', [cli, 'check', path.join(ROOT, 'examples/jokbo.svg'), path.join(ROOT, 'examples/club.svg')]);
  assert.match(ok.stdout, /2개 중 2개 통과/);
  await assert.rejects(run('node', [cli, 'check', path.join(ROOT, 'refs/hobby.svg')]), (e) => e.code === 1 && /남색 포인트/.test(e.stdout));
  const pal = await run('node', [cli, 'palette']);
  assert.match(pal.stdout, /스펙과 같아요/);
});
