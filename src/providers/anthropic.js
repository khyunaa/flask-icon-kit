// A `complete(prompt)` function backed by the Anthropic Messages API.
// Server-side only: never ship the API key to a browser or the app.
// Swap in any other provider by writing a function with the same shape.

import { IconError } from '../core/generate.js';

export function createAnthropicCompleter({
  apiKey = process.env.ANTHROPIC_API_KEY,
  model = process.env.FLASK_ICON_MODEL || 'claude-sonnet-5-5',
  maxTokens = 4096,
  baseURL = 'https://api.anthropic.com',
  fetchImpl = globalThis.fetch,
  timeoutMs = 60_000,
} = {}) {
  if (!apiKey) throw new IconError('no_api_key', 'ANTHROPIC_API_KEY가 없어요');

  return async function complete(prompt) {
    const res = await fetchImpl(`${baseURL}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 429) throw new IconError('rate_limited', '모델 호출 한도에 걸렸어요');
    if (res.status === 401 || res.status === 403) throw new IconError('auth', 'API 키를 확인해 주세요');
    if (!res.ok) throw new IconError('provider_error', `모델 호출 실패 (${res.status})`);
    const data = await res.json();
    return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  };
}
