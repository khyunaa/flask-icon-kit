// The six style rules, read from spec/style.json and applied by code.
// Same rules the generator is prompted with, so a designer only edits the spec.

import { allElements, childElements, parseSvg, tagOf } from './dom.js';
import { collectColors, nearestDistance, normColor } from './color.js';

const SHAPES = new Set(['rect', 'path', 'circle', 'ellipse', 'line', 'polygon', 'polyline']);

export const RULES = [
  { id: 'canvas', label: '크기' },
  { id: 'background', label: '배경' },
  { id: 'palette', label: '기존 색만 사용' },
  { id: 'accent', label: '남색 포인트' },
  { id: 'elements', label: '글자·이미지 없음' },
  { id: 'complexity', label: '도형 개수' },
];

const byteLength = (s) => new TextEncoder().encode(s).length;
const sameViewBox = (a, b) => String(a || '').trim().split(/[\s,]+/).map(Number).join(' ') === String(b).trim().split(/[\s,]+/).map(Number).join(' ');

/**
 * Check one SVG string against the spec.
 * @returns {{ passed: boolean, errors: number, warnings: number, results: Array<{id,label,level,ok,detail}> }}
 */
export function checkSvg(svg, spec, { parseXml }) {
  const level = (id) => (spec.rules && spec.rules[id]) || 'error';
  const parsed = parseSvg(svg, parseXml);
  const results = [];
  const add = (id, ok, detail) => {
    const rule = RULES.find((r) => r.id === id);
    if (level(id) === 'off') return;
    results.push({ id, label: rule.label, level: level(id), ok, detail });
  };

  if (parsed.error) {
    for (const r of RULES) add(r.id, false, parsed.error);
    return summarize(results);
  }

  const { root } = parsed;
  const els = allElements(root);

  // 1. canvas
  const vb = root.getAttribute('viewBox');
  add('canvas', sameViewBox(vb, spec.canvas.viewBox), `viewBox ${vb || '없음'} (기준 ${spec.canvas.viewBox})`);

  // 2. background: first element is the tile rect
  const first = childElements(root).find((el) => !['defs', 'title', 'desc'].includes(tagOf(el)));
  const bgOk = !!first && tagOf(first) === spec.background.tag && normColor(first.getAttribute('fill')) === normColor(spec.background.fill);
  const bgName = spec.background.fill.toUpperCase();
  add('background', bgOk, bgOk ? `첫 요소가 ${bgName} 둥근 사각형` : `첫 요소가 ${bgName} ${spec.background.tag}가 아님`);

  // 3. palette
  const { known, unknown } = collectColors(els);
  const used = [...new Set(known)];
  const off = used.filter((c) => nearestDistance(c, spec.palette.colors) > spec.palette.maxDistance);
  const paletteOk = off.length === 0 && unknown.length === 0;
  let pDetail = `사용한 ${used.length}색 모두 기존 색 범위 안`;
  if (unknown.length) pDetail = '읽을 수 없는 색 표기 ' + [...new Set(unknown)].slice(0, 3).join(', ');
  else if (off.length) pDetail = '벗어난 색 ' + off.slice(0, 3).join(', ');
  add('palette', paletteOk, pDetail);

  // 4. accent
  const accent = normColor(spec.accent.color);
  const hasAccent = used.includes(accent);
  add('accent', hasAccent, hasAccent ? `${spec.accent.color} 사용` : `${spec.accent.color}이 없음`);

  // 5. banned elements
  const banned = spec.bannedElements.map((t) => t.toLowerCase());
  const found = [...new Set(els.map(tagOf).filter((t) => banned.includes(t.toLowerCase())))];
  add('elements', found.length === 0, found.length ? found.join(', ') + ' 발견' : 'text · image · filter 없음');

  // 6. complexity
  const n = els.filter((el) => SHAPES.has(tagOf(el))).length;
  const bytes = byteLength(svg);
  const cOk = n >= spec.shapes.min && n <= spec.shapes.max && bytes <= spec.maxBytes;
  add('complexity', cOk, `도형 ${n}개 · ${(bytes / 1024).toFixed(1)}KB (기준 ${spec.shapes.min}~${spec.shapes.max}개, ${(spec.maxBytes / 1024).toFixed(1)}KB 이하)`);

  return summarize(results);
}

function summarize(results) {
  const errors = results.filter((r) => !r.ok && r.level === 'error').length;
  const warnings = results.filter((r) => !r.ok && r.level === 'warn').length;
  return { passed: errors === 0, errors, warnings, results };
}
