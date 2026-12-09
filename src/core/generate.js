// keyword -> draw -> check -> (redraw once with the failures) -> sanitize.
// The model is injected as `complete(prompt) => Promise<string>`, so any provider works.

import { checkSvg } from './check.js';
import { sanitizeSvg } from './sanitize.js';
import { buildPrompt, parseReply, PROMPT_VERSION } from './prompt.js';

export class IconError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function normalizeKeyword(keyword, spec) {
  const kw = String(keyword ?? '').trim();
  if (!kw) throw new IconError('bad_keyword', '키워드가 비어 있어요');
  const max = (spec.keyword && spec.keyword.maxLength) || 20;
  if ([...kw].length > max) throw new IconError('bad_keyword', `키워드는 ${max}자 이하여야 해요`);
  return kw;
}

/**
 * @param {object} o
 * @param {string} o.keyword
 * @param {(prompt: string) => Promise<string>} o.complete
 * @returns {Promise<{keyword, metaphor, svg, passed, status, checks, retried, attempts, durationMs, promptVersion, specVersion}>}
 *   status is 'ready_for_review' when every error-level rule passed, otherwise 'needs_designer'.
 *   Neither status means the icon is live: a designer still approves it (see docs/integration.md).
 */
export async function generateIcon({ keyword, complete, spec, refs, parseXml, serialize, now = () => Date.now() }) {
  const kw = normalizeKeyword(keyword, spec);
  const t0 = now();

  const draw = async (previous, failures) => {
    const reply = await complete(buildPrompt({ keyword: kw, spec, refs, previous, failures }));
    const out = parseReply(reply);
    if (!out.svg) throw new IconError('no_svg', '모델 응답에서 SVG를 찾지 못했어요');
    return out;
  };

  let attempt = await draw();
  let report = checkSvg(attempt.svg, spec, { parseXml });
  let attempts = 1;
  const retried = !report.passed;
  if (retried) {
    const failures = report.results.filter((r) => !r.ok && r.level === 'error');
    attempt = await draw(attempt.svg, failures);
    report = checkSvg(attempt.svg, spec, { parseXml });
    attempts = 2;
  }

  const clean = sanitizeSvg(attempt.svg, { parseXml, serialize });
  if (!clean) throw new IconError('no_svg', 'SVG를 정리하지 못했어요');

  return {
    keyword: kw,
    metaphor: attempt.metaphor,
    svg: clean,
    passed: report.passed,
    status: report.passed ? 'ready_for_review' : 'needs_designer',
    checks: report.results,
    retried,
    attempts,
    durationMs: Math.round(now() - t0),
    promptVersion: PROMPT_VERSION,
    specVersion: spec.specVersion,
  };
}
