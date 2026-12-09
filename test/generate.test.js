import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadKit, parseReply, createAnthropicCompleter } from '../src/index.js';

const kit = await loadKit();
const icon = (accent = '#264068') =>
  `<svg width="77" height="77" viewBox="0 0 77 77" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="76.9231" height="76.9231" rx="12.8205" fill="#F4F7FF"/><circle cx="38" cy="38" r="20" fill="#ADC7FF"/><rect x="30" y="30" width="16" height="16" fill="#6695FF"/><path d="M38 18v8" stroke="${accent}"/></svg>`;
const reply = (svg, m = '겹친 시험지') => `METAPHOR: ${m}\n${svg}`;

/** A fake model that answers from a list and records the prompts it got. */
function fakeModel(answers) {
  const prompts = [];
  const complete = async (p) => {
    prompts.push(p);
    return answers[Math.min(prompts.length - 1, answers.length - 1)];
  };
  return { complete, prompts };
}

test('a passing first draw is ready for review without a retry', async () => {
  const m = fakeModel([reply(icon())]);
  const r = await kit.generate('족보', m.complete);
  assert.equal(r.status, 'ready_for_review');
  assert.equal(r.retried, false);
  assert.equal(r.attempts, 1);
  assert.equal(r.metaphor, '겹친 시험지');
  assert.equal(m.prompts.length, 1);
});

test('a failing first draw is redrawn once with the failures named', async () => {
  const m = fakeModel([reply(icon('#6695FF')), reply(icon())]);
  const r = await kit.generate('족보', m.complete);
  assert.equal(r.retried, true);
  assert.equal(r.attempts, 2);
  assert.equal(r.passed, true);
  assert.match(m.prompts[1], /broke these rules: 남색 포인트/);
});

test('two failing draws go to the designer, not to the app', async () => {
  const m = fakeModel([reply(icon('#6695FF'))]);
  const r = await kit.generate('족보', m.complete);
  assert.equal(r.status, 'needs_designer');
  assert.equal(r.passed, false);
  assert.equal(m.prompts.length, 2);
});

test('the returned SVG is sanitized', async () => {
  const dirty = icon().replace('</svg>', '<script>alert(1)</script></svg>');
  const r = await kit.generate('족보', fakeModel([reply(dirty)]).complete);
  assert.doesNotMatch(r.svg, /script/);
});

test('bad keywords and empty replies are rejected with codes', async () => {
  const m = fakeModel([reply(icon())]);
  await assert.rejects(kit.generate('   ', m.complete), { code: 'bad_keyword' });
  await assert.rejects(kit.generate('가'.repeat(21), m.complete), { code: 'bad_keyword' });
  await assert.rejects(kit.generate('족보', fakeModel(['죄송해요']).complete), { code: 'no_svg' });
});

test('parseReply finds the SVG and metaphor anywhere in the text', () => {
  const r = parseReply('설명\nMETAPHOR: 식판\n```svg\n<svg viewBox="0 0 77 77"></svg>\n```');
  assert.equal(r.metaphor, '식판');
  assert.equal(r.svg, '<svg viewBox="0 0 77 77"></svg>');
});

test('the Anthropic completer sends a Messages API request and maps errors', async () => {
  let sent;
  const ok = createAnthropicCompleter({
    apiKey: 'k',
    model: 'm',
    fetchImpl: async (url, init) => {
      sent = { url, init };
      return new Response(JSON.stringify({ content: [{ type: 'text', text: 'hi' }] }), { status: 200 });
    },
  });
  assert.equal(await ok('p'), 'hi');
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.init.headers['x-api-key'], 'k');
  assert.deepEqual(JSON.parse(sent.init.body).messages, [{ role: 'user', content: 'p' }]);

  const limited = createAnthropicCompleter({ apiKey: 'k', fetchImpl: async () => new Response('{}', { status: 429 }) });
  await assert.rejects(limited('p'), { code: 'rate_limited' });
  assert.throws(() => createAnthropicCompleter({ apiKey: '' }), { code: 'no_api_key' });
});
