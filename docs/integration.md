# Flask 연동 가이드

트렌드 퀵메뉴에 이 키트를 붙일 때 개발자가 알아야 할 것을 정리했습니다. 아직 앱에 적용한 적은 없고, 이 문서는 제안입니다.

## 어디에 붙나

```
트렌드 후보 선정 ──▶ POST /icons ──▶ 결과 저장 ──▶ 어드민 승인 ──▶ 퀵메뉴 API ──▶ 앱
 (운영 규칙)        (이 서버)       (Flask DB)    (디자이너)     (approved만)
```

1. 트렌드 후보 파이프라인이 키워드를 정합니다. 이 키트는 키워드를 고르지 않습니다.
2. Flask 백엔드가 키워드로 이 서버의 `POST /icons`를 호출합니다.
3. 결과를 `trend_icons`에 저장합니다. 상태는 `ready_for_review` 또는 `needs_designer`입니다.
4. 디자이너가 어드민에서 확인하고 승인하거나 반려합니다. 필요하면 SVG를 직접 고쳐 올립니다.
5. 퀵메뉴 API는 **승인된 아이콘만** 내려 줍니다. 승인된 아이콘이 없으면 기본 아이콘을 씁니다.

검사를 통과했다고 바로 앱에 노출하지는 않습니다. 규칙 6개는 형식만 보고, 아이콘이 키워드를 잘 표현하는지는 판단하지 못하기 때문입니다.

## API

API 본체는 `server/handler.js` 하나이고, Node 서버(`server/index.js`)나 Vercel 함수(`api/`)로 띄웁니다. 경로는 마지막 부분으로 찾기 때문에 `/icons`와 `/api/icons` 둘 다 됩니다. Flask에 붙일 때는 서버 사이 호출을 전제로 `ICON_API_TOKEN`을 설정하세요. 그러면 모든 요청(`/health` 제외)에 `Authorization: Bearer <토큰>`이 필요합니다. 공개 데모 서버(`https://flask-icon-kit.vercel.app/api`)는 브라우저에서 바로 부르기 때문에 토큰 없이 열려 있고, IP당·하루 한도와 워크스페이스 지출 한도로 막아 둡니다.

### `POST /icons`

```http
POST /icons
Content-Type: application/json
Authorization: Bearer <ICON_API_TOKEN>

{ "keyword": "족보" }
```

```json
{
  "keyword": "족보",
  "metaphor": "겹쳐 쌓인 시험지 + 정답 체크 배지 + 클립",
  "svg": "<svg width=\"77\" height=\"77\" viewBox=\"0 0 77 77\" ...>...</svg>",
  "passed": true,
  "status": "ready_for_review",
  "checks": [
    { "id": "canvas", "label": "크기", "level": "error", "ok": true, "detail": "viewBox 0 0 77 77 (기준 0 0 77 77)" }
  ],
  "retried": false,
  "attempts": 1,
  "durationMs": 0,
  "promptVersion": "1",
  "specVersion": "1.0.0"
}
```

`checks`는 실제로는 규칙 6개가 모두 들어 있습니다. `durationMs`는 서버가 잰 실제 생성 시간입니다.

- `svg`는 이미 정리(sanitize)된 상태입니다.
- 첫 결과가 규칙을 어기면 어긴 규칙을 알려 주고 **한 번만** 다시 그립니다. 그래도 어기면 `status: "needs_designer"`입니다.
- 키워드는 앞뒤 공백을 지우고 20자 이하여야 합니다 (`spec.keyword.maxLength`).

### `POST /check`

```json
{ "svg": "<svg ...>...</svg>" }
```

```json
{ "passed": false, "errors": 1, "warnings": 0, "results": [ ... ] }
```

디자이너가 손으로 고친 SVG를 올릴 때, 그리고 저장하기 직전에 한 번 더 호출하는 용도입니다.

### `GET /spec`, `GET /health`

- `/spec`: 지금 쓰는 `spec/style.json`. 어드민에서 팔레트와 규칙을 보여줄 때 씁니다.
- `/health`: `{ ok, specVersion, generation }`. `generation`이 `false`면 API 키가 없어 생성이 꺼진 상태입니다.

### 오류

모든 오류는 `{ "error": { "code", "message" } }` 형식입니다.

| HTTP | code | 언제 |
| --- | --- | --- |
| 400 | `bad_keyword`, `bad_request` | 키워드가 비었거나 너무 김, JSON이 아님, `svg`가 없음 |
| 401 | `unauthorized` | 토큰이 없거나 틀림 |
| 404 | `not_found` | 없는 경로 |
| 413 | `too_large` | 요청 본문이 64KB를 넘음 |
| 429 | `rate_limited`, `daily_limit` | 이 서버의 분당·하루 한도, 또는 모델 쪽 한도 |
| 502 | `no_svg`, `provider_error`, `auth` | 모델이 SVG를 주지 않음, 모델 호출 실패, API 키 오류 |
| 503 | `generation_off` | `ANTHROPIC_API_KEY`가 없음 |

## 저장 구조 (권장)

이 서버는 아무것도 저장하지 않습니다. Flask DB에 아래처럼 두는 걸 권합니다.

| 필드 | 설명 |
| --- | --- |
| `id` | |
| `keyword` | 트렌드 키워드 |
| `svg` | 정리된 SVG |
| `metaphor` | 무엇을 그렸는지 (어드민 표시용) |
| `checks` | 검사 결과 JSON |
| `status` | `ready_for_review` · `needs_designer` · `approved` · `rejected` · `live` · `retired` |
| `spec_version`, `prompt_version` | 어떤 기준으로 만들었는지. 스펙이 바뀌면 다시 검사할 대상을 찾는 데 씀 |
| `created_at`, `approved_by`, `approved_at` | |

```
ready_for_review ─┐
                  ├─▶ approved ─▶ live ─▶ retired
needs_designer ───┘      │
        │                └─(반려)─▶ rejected
        └─(디자이너가 고쳐 올림 → /check 통과)─▶ approved
```

## 어드민 승인 화면에 필요한 것

- 아이콘을 크게 보여주고, **실제 퀵메뉴에 놓인 모습**을 함께 보여주기 (데모의 퀵메뉴 미리보기 참고)
- 검사 결과 6개와 실패 이유
- 다시 생성, 승인, 반려 버튼
- SVG 직접 올리기. 올린 파일은 `/check`를 통과해야 승인 가능

## 앱에서 그리기

- 앱이 SVG를 바로 그릴 수 있으면 저장된 `svg`를 그대로 씁니다.
- 그릴 수 없으면 승인할 때 서버에서 PNG(@2x, @3x)로 변환해 두는 방법이 있습니다.
- 어떤 경우든 트렌드 아이콘을 불러오지 못하면 기본 아이콘으로 대체합니다.

## 보안

- **API 키는 이 서버에만** 둡니다. 앱이나 어드민 프론트에 넣지 않습니다.
- `ICON_API_TOKEN`을 설정하고, Flask 백엔드만 이 서버를 호출하게 합니다.
- 어드민 프론트에서 직접 부를 때만 `ALLOWED_ORIGIN`을 설정합니다.
- 모델이 만든 SVG는 사용자 입력처럼 다룹니다. 서버가 이미 정리해서 주지만, 디자이너가 올린 SVG도 저장 전에 `kit.sanitize()`를 거치게 합니다.

## 운영

- 레이트 리밋은 서버 메모리 기준입니다. 서버를 여러 대 띄우면 공용 저장소 기반 리밋이 필요합니다.
- `spec/style.json`을 바꾸면 `specVersion`을 올립니다. 그러면 이전 기준으로 만든 아이콘을 찾아 다시 검사할 수 있습니다.
- 생성 시간과 비용은 아직 재지 않았습니다. 붙이기 전에 몇십 회 생성해서 `durationMs`와 모델 사용량을 확인해 주세요.

## 다른 모델로 바꾸기

```js
const complete = async (prompt) => {
  const text = await myModel.generate(prompt); // 어떤 모델이든 텍스트만 돌려주면 됨
  return text;
};
await kit.generate('족보', complete);
```

응답에는 `METAPHOR: ...` 한 줄과 `<svg>...</svg>`가 있어야 합니다 (`src/core/prompt.js`의 `parseReply`).
