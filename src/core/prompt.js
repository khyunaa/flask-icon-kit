// The generation prompt, built from the spec so the model and the checker read the same rules.

export const PROMPT_VERSION = '1';

export function buildPrompt({ keyword, spec, refs, previous, failures }) {
  const refBlock = spec.prompt.referenceIds
    .filter((id) => refs[id])
    .map((id) => {
      const label = (spec.references.find((r) => r.id === id) || {}).label || id;
      return `<!-- ${label} -->\n${refs[id].trim()}`;
    })
    .join('\n');
  const bg = spec.background;
  const { min, max } = spec.safeArea;

  let p = `You draw ONE new icon that belongs to an existing app icon family (Flask, a Korean campus community app).
STYLE RULES, extracted from the family:
- Output an SVG with width="${spec.canvas.width}" height="${spec.canvas.height}" viewBox="${spec.canvas.viewBox}" fill="none" xmlns="http://www.w3.org/2000/svg".
- The first element must be exactly <rect width="${bg.width}" height="${bg.height}" rx="${bg.rx}" fill="${bg.fill.toUpperCase()}"/>.
- One clear object or small scene, centred, kept inside x and y ${min} to ${max}. Flat filled shapes with rounded corners; no outlines around bodies.
- Use ONLY these colours: ${spec.palette.colors.join(', ')}. Pale blues for big surfaces, mid blues for the key part, white for windows and highlights.
- Give one or two large shapes a vertical linearGradient (lighter on top), gradientUnits="userSpaceOnUse", ids unique.
- Exactly one small dark navy (${spec.accent.color}) detail, like a flag, cursor, arrow, clip, pin or handle. This is the family signature.
- Rounded strokes are fine (stroke-linecap="round", width 2.2 to 4.1).
- No text, letters, numbers, <image>, filters or opacity. At most ${spec.prompt.maxShapes} shapes, under ${spec.prompt.maxKB} KB.
REFERENCE ICONS from the same family:
${refBlock}
TASK: an icon for the campus trend topic "${keyword}". Pick a concrete visual metaphor students would recognise.
Reply with exactly two parts: first a line "METAPHOR: " followed by one short Korean phrase saying what you drew, then the SVG and nothing else.`;

  if (previous) {
    const list = failures.map((f) => `${f.label} (${f.detail})`).join('; ');
    p += `\n\nYour previous SVG broke these rules: ${list}. Fix only what is needed.\nPrevious SVG:\n${previous}`;
  }
  return p;
}

/** Pull the SVG and the one-line metaphor out of a model reply. */
export function parseReply(text) {
  const t = String(text || '');
  const svg = (t.match(/<svg[\s\S]*?<\/svg>/i) || [''])[0];
  const metaphor = ((t.match(/METAPHOR:\s*(.+)/) || [, ''])[1] || '').trim().slice(0, 60);
  return { svg, metaphor };
}
