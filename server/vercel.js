// Shared setup for the Vercel Functions in api/. The public demo calls these without a token,
// so the defaults here are tight. The hard cost cap is the spend limit on the Anthropic workspace
// that owns ANTHROPIC_API_KEY (see README, "공개 데모 서버").
//
// Env (Vercel project settings):
//   ANTHROPIC_API_KEY   required for generation
//   ALLOWED_ORIGIN      default https://khyunaa.github.io (the GitHub Pages demo)
//   ICONS_PER_MINUTE    default 3, per visitor IP, per running instance
//   ICONS_PER_DAY       default 40, per running instance
//   FLASK_ICON_MODEL    default in src/providers/anthropic.js

import { loadKit, createAnthropicCompleter } from '../src/index.js';
import { createHandler } from './handler.js';

let ready;

function setup() {
  ready ??= (async () => {
    const kit = await loadKit();
    const complete = process.env.ANTHROPIC_API_KEY ? createAnthropicCompleter() : null;
    return createHandler({
      kit,
      complete,
      token: process.env.ICON_API_TOKEN || '',
      allowedOrigin: process.env.ALLOWED_ORIGIN || 'https://khyunaa.github.io',
      iconsPerMinute: Number(process.env.ICONS_PER_MINUTE || 3),
      iconsPerDay: Number(process.env.ICONS_PER_DAY || 40),
    });
  })();
  return ready;
}

export function clientIp(request) {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0] : request.headers.get('x-real-ip') || '').trim();
}

export default {
  async fetch(request) {
    const handle = await setup();
    return handle(request, { clientIp: clientIp(request) });
  },
};
