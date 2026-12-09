// Colour helpers shared by the checker and the palette script.
// Only hex colours, `white` and `black` are understood; anything else is reported as unknown
// so a generated icon cannot slip in `red` or `rgb(...)` past the palette rule.

const NAMED = { white: '#ffffff', black: '#000000' };
const COLOR_ATTRS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'];

/** '#ABC' | '#aabbcc' | 'white' -> '#aabbcc'. Returns 'none' for none/transparent/url(#..)/currentColor, null if unknown. */
export function normColor(value) {
  if (value == null) return 'none';
  const v = String(value).trim().toLowerCase();
  if (!v || v === 'none' || v === 'transparent' || v === 'currentcolor' || v === 'inherit') return 'none';
  if (/^url\(\s*#[^)]+\)$/.test(v)) return 'none';
  if (NAMED[v]) return NAMED[v];
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return '#' + [...v.slice(1)].map((c) => c + c).join('');
  return null;
}

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const luminance = (hex) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function distance(a, b) {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}
export function nearestDistance(color, palette) {
  let best = Infinity;
  for (const p of palette) best = Math.min(best, distance(color, p));
  return best;
}

/** Every colour value an element tree uses, from attributes and inline style. */
export function collectColors(elements) {
  const known = [];
  const unknown = [];
  for (const el of elements) {
    const values = [];
    for (const name of COLOR_ATTRS) {
      const v = el.getAttribute(name);
      if (v != null && v !== '') values.push(v);
    }
    const style = el.getAttribute('style');
    if (style) {
      for (const decl of style.split(';')) {
        const [prop, ...rest] = decl.split(':');
        if (prop && COLOR_ATTRS.includes(prop.trim().toLowerCase())) values.push(rest.join(':'));
      }
    }
    for (const v of values) {
      const c = normColor(v);
      if (c === null) unknown.push(String(v).trim());
      else if (c !== 'none') known.push(c);
    }
  }
  return { known, unknown };
}
