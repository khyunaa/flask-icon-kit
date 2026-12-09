// Node entry: reads the spec and reference icons from disk and plugs in @xmldom/xmldom.
//
//   import { loadKit, createAnthropicCompleter } from 'flask-icon-kit';
//   const kit = await loadKit();
//   kit.check(svgString);                       // -> { passed, results }
//   await kit.generate('족보', createAnthropicCompleter({ apiKey }));

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { createKit } from './core/kit.js';

export { createKit } from './core/kit.js';
export { checkSvg, RULES } from './core/check.js';
export { sanitizeSvg } from './core/sanitize.js';
export { buildPrompt, parseReply, PROMPT_VERSION } from './core/prompt.js';
export { generateIcon, IconError } from './core/generate.js';
export { createAnthropicCompleter } from './providers/anthropic.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function parseXml(text) {
  let error = null;
  const parser = new DOMParser({
    onError: (level, msg) => {
      if (level !== 'warning' && !error) error = 'SVG를 읽을 수 없음: ' + String(msg).split('\n')[0];
    },
  });
  try {
    const doc = parser.parseFromString(text, 'image/svg+xml');
    return error ? { error } : { doc };
  } catch (e) {
    return { error: error || 'SVG를 읽을 수 없음: ' + String(e.message || e).split('\n')[0] };
  }
}

export const serialize = (node) => new XMLSerializer().serializeToString(node);

/** Load spec/style.json and refs/*.svg (or your own paths) and return a ready kit. */
export async function loadKit({ specPath = path.join(ROOT, 'spec/style.json'), baseDir } = {}) {
  const spec = JSON.parse(await readFile(specPath, 'utf8'));
  const dir = baseDir || path.resolve(path.dirname(specPath), '..');
  const refs = {};
  for (const r of spec.references) refs[r.id] = await readFile(path.join(dir, r.file), 'utf8');
  return createKit({ spec, refs, parseXml, serialize });
}
