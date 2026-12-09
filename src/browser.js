// Browser entry: same kit, using the browser's own DOMParser and XMLSerializer.
//
//   import { loadBrowserKit } from './src/browser.js';
//   const kit = await loadBrowserKit('./');   // folder that holds spec/ and refs/
//   kit.check(svgString);

import { createKit } from './core/kit.js';

export { RULES } from './core/check.js';

export function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) return { error: 'SVG를 읽을 수 없음: ' + (err.textContent || '').trim().split('\n')[0] };
  return { doc };
}

export const serialize = (node) => new XMLSerializer().serializeToString(node);

export function createBrowserKit(spec, refs) {
  return createKit({ spec, refs, parseXml, serialize });
}

export async function loadBrowserKit(base = './') {
  const root = new URL(base, location.href);
  const spec = await (await fetch(new URL('spec/style.json', root))).json();
  const refs = {};
  await Promise.all(
    spec.references.map(async (r) => {
      refs[r.id] = await (await fetch(new URL(r.file, root))).text();
    }),
  );
  return createBrowserKit(spec, refs);
}
