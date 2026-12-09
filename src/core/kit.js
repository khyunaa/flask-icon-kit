// Binds the spec, the reference icons and a parser together.
// Environment-free: src/index.js (Node) and src/browser.js (browser) supply parseXml and serialize.

import { checkSvg } from './check.js';
import { sanitizeSvg } from './sanitize.js';
import { buildPrompt } from './prompt.js';
import { generateIcon } from './generate.js';
import { allElements } from './dom.js';
import { collectColors, luminance } from './color.js';

export function createKit({ spec, refs, parseXml, serialize }) {
  if (!spec || !spec.canvas) throw new Error('spec이 필요해요');
  const env = { parseXml, serialize };
  return {
    spec,
    refs,
    check: (svg) => checkSvg(svg, spec, env),
    sanitize: (svg) => sanitizeSvg(svg, env),
    buildPrompt: (keyword) => buildPrompt({ keyword, spec, refs }),
    generate: (keyword, complete, opts = {}) => generateIcon({ keyword, complete, spec, refs, ...env, ...opts }),
    /** Re-derive the palette from the reference icons (what `flask-icon palette` writes into the spec). */
    derivePalette() {
      const all = new Set();
      for (const svg of Object.values(refs)) {
        const { doc } = parseXml(svg);
        collectColors(allElements(doc.documentElement)).known.forEach((c) => all.add(c));
      }
      return [...all].sort((a, b) => luminance(b) - luminance(a));
    },
  };
}
