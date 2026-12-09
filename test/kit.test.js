import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { loadKit, ROOT } from '../src/index.js';

const kit = await loadKit();
const read = (p) => readFile(path.join(ROOT, p), 'utf8');
const failed = (r) => r.results.filter((x) => !x.ok).map((x) => x.id);

const base = (inner, attrs = 'viewBox="0 0 77 77"') =>
  `<svg width="77" height="77" ${attrs} fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="76.9231" height="76.9231" rx="12.8205" fill="#F4F7FF"/>${inner}</svg>`;
const good = base('<circle cx="38" cy="38" r="20" fill="#ADC7FF"/><rect x="30" y="30" width="16" height="16" fill="#6695FF"/><path d="M38 18v8" stroke="#264068"/>');

test('reference icons pass every rule except the documented hobby accent gap', async () => {
  for (const r of kit.spec.references) {
    const report = kit.check(await read(r.file));
    assert.deepEqual(failed(report), r.id === 'hobby' ? ['accent'] : [], r.id);
  }
});

test('example icons all pass', async () => {
  const files = (await readdir(path.join(ROOT, 'examples'))).filter((f) => f.endsWith('.svg'));
  assert.equal(files.length, 6);
  for (const f of files) assert.equal(kit.check(await read('examples/' + f)).passed, true, f);
});

test('the spec palette matches the references', () => {
  assert.deepEqual(kit.derivePalette(), kit.spec.palette.colors);
});

test('a well-formed family icon passes', () => {
  assert.deepEqual(failed(kit.check(good)), []);
});

test('each rule catches its own violation', () => {
  assert.deepEqual(failed(kit.check(good.replace('0 0 77 77', '0 0 24 24'))), ['canvas']);
  assert.deepEqual(failed(kit.check(good.replace('#F4F7FF', '#FFFFFF'))), ['background']);
  assert.deepEqual(failed(kit.check(good.replace('#ADC7FF', '#FF6B00'))), ['palette']);
  assert.deepEqual(failed(kit.check(good.replace('#ADC7FF', 'red'))), ['palette']);
  assert.deepEqual(failed(kit.check(good.replace('#264068', '#6695FF'))), ['accent']);
  assert.deepEqual(failed(kit.check(good.replace('</svg>', '<text>A</text></svg>'))), ['elements']);
  assert.deepEqual(failed(kit.check(base('<path d="M0 0" stroke="#264068"/>'))), ['complexity']);
});

test('a broken SVG fails every rule with a reason', () => {
  const r = kit.check('<svg><g>');
  assert.equal(r.passed, false);
  assert.equal(r.results.length, 6);
  assert.match(r.results[0].detail, /읽을 수 없음/);
});

test('rule levels come from the spec: warn does not fail, off is skipped', async () => {
  const { createKit, parseXml, serialize } = await import('../src/index.js');
  const spec = structuredClone(kit.spec);
  spec.rules.accent = 'warn';
  spec.rules.elements = 'off';
  const k2 = createKit({ spec, refs: kit.refs, parseXml, serialize });
  const r = k2.check(await read('refs/hobby.svg'));
  assert.equal(r.passed, true);
  assert.equal(r.warnings, 1);
  assert.equal(r.results.length, 5);
});

test('sanitize removes scripts, handlers and outside links but keeps the drawing', () => {
  const dirty = good.replace('</svg>', '<script>alert(1)</script><a href="https://evil.example"><path d="M1 1" fill="#264068" onclick="x()"/></a><image href="https://evil.example/a.png"/><rect fill="url(https://evil.example/x)" width="1" height="1"/></svg>');
  const clean = kit.sanitize(dirty);
  assert.doesNotMatch(clean, /script|onclick|evil|<image/);
  assert.match(clean, /<circle/);
  assert.match(kit.sanitize(good), /fill="#264068"|stroke="#264068"/);
  assert.equal(kit.sanitize('<svg><g>'), null);
});

test('the prompt carries the spec values and the reference icons', () => {
  const p = kit.buildPrompt('족보');
  assert.match(p, /"족보"/);
  assert.match(p, /viewBox="0 0 77 77"/);
  assert.match(p, /#264068/);
  for (const c of kit.spec.palette.colors) assert.ok(p.includes(c), c);
  assert.match(p, /<!-- 취업-진로 -->/);
});
