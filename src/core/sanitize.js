// Strip anything that could run code or load outside content before an SVG
// is stored or shown in the app. Run it on every generated icon, even one that passed the checks.

import { allElements, parseSvg, tagOf } from './dom.js';

const DROP = new Set(['script', 'foreignobject', 'image', 'iframe', 'object', 'embed', 'audio', 'video']);

/** Returns the cleaned SVG string, or null if it cannot be parsed. */
export function sanitizeSvg(svg, { parseXml, serialize }) {
  const parsed = parseSvg(svg, parseXml);
  if (parsed.error) return null;
  const { root } = parsed;
  for (const el of allElements(root)) {
    if (el !== root && DROP.has(tagOf(el).toLowerCase())) {
      el.parentNode.removeChild(el);
      continue;
    }
    for (let i = el.attributes.length - 1; i >= 0; i--) {
      const attr = el.attributes.item(i);
      const name = attr.name.toLowerCase();
      const value = String(attr.value).trim().toLowerCase();
      const isHref = name === 'href' || name.endsWith(':href');
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      else if (isHref && !value.startsWith('#')) el.removeAttribute(attr.name);
      else if (/javascript:|url\(\s*['"]?(?!#)/.test(value)) el.removeAttribute(attr.name);
    }
  }
  return serialize(root);
}
