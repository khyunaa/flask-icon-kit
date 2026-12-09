// Small DOM helpers that work with both the browser DOM and @xmldom/xmldom.
// The kit never touches a parser directly: callers pass `parseXml` and `serialize`
// (see src/index.js for Node and src/browser.js for browsers).

export const ELEMENT = 1;

export const tagOf = (el) => (el.localName || el.nodeName || '').replace(/^.*:/, '');

export function childElements(el) {
  const out = [];
  for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === ELEMENT) out.push(n);
  return out;
}

export function allElements(root) {
  const out = [];
  const walk = (el) => {
    out.push(el);
    for (const c of childElements(el)) walk(c);
  };
  if (root) walk(root);
  return out;
}

/** Parse an SVG string. Returns { root } or { error }. */
export function parseSvg(text, parseXml) {
  if (typeof text !== 'string' || !text.trim()) return { error: '빈 SVG' };
  let parsed;
  try {
    parsed = parseXml(text);
  } catch (e) {
    return { error: 'SVG를 읽을 수 없음: ' + (e && e.message ? e.message.split('\n')[0] : '파싱 오류') };
  }
  if (parsed.error) return { error: parsed.error };
  const root = parsed.doc && parsed.doc.documentElement;
  if (!root || tagOf(root) !== 'svg') return { error: '최상위 요소가 <svg>가 아님' };
  return { doc: parsed.doc, root };
}
