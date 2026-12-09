# Flask 아이콘 키트

Flask 퀵메뉴 아이콘의 스타일 기준을 **코드가 읽을 수 있는 스펙**으로 만들고, 그 스펙으로 아이콘을 **검사**하고 **생성**하는 도구입니다.

> **상태:** Flask 앱에 아직 적용하지 않은 제안 기능의 프로토타입입니다. 앱 연동은 하지 않았고, 연동할 때 필요한 것을 [연동 가이드](docs/integration.md)에 정리했습니다.

- **데모:** https://khyunaa.github.io/flask-icon-kit/demo/ — 키워드를 넣으면 배포된 생성 서버가 아이콘을 그리고, 같은 검사기 코드가 브라우저에서 결과를 검사합니다. 로그인 없이 쓸 수 있어요. 페이지 아래에는 손으로 그린 SVG를 검사하는 디자이너용 섹션이 따로 있어요. (소스: [`demo/`](demo/index.html))
- **생성 API:** `https://flask-icon-kit.vercel.app/api` — Vercel에 배포한 이 저장소의 서버 코드 (`api/`, `server/handler.js`)
- **연동 가이드:** [`docs/integration.md`](docs/integration.md) — API, 승인 흐름, 저장 구조, 보안

![퀵메뉴 미리보기: 고정 4칸과 트렌드 2칸](docs/quickmenu.png)

## 왜 만들었나

홈 퀵메뉴의 트렌드 칸 2개는 학교 화제가 바뀔 때마다 새 아이콘이 필요합니다. 디자이너가 매번 그리면 그리는 동안 칸이 기본 아이콘으로 비어 있게 됩니다.

이 키트에서는 역할을 이렇게 나눕니다.

| 누가 | 무엇을 |
| --- | --- |
| 디자이너 | 레퍼런스 아이콘 6종과 `spec/style.json`의 규칙을 관리하고, 노출 전에 승인 |
| 코드 | 키워드로 아이콘을 그리고, 규칙 6개로 검사하고, 어기면 한 번 다시 그림 |
| Flask 백엔드 | 결과를 저장하고, 승인된 아이콘만 퀵메뉴에 내려 줌 |

## 구성

```
spec/style.json      규칙 한 파일: 캔버스, 배경, 팔레트 27색, 남색 포인트, 도형 수, 금지 요소
refs/                디자이너가 그린 퀵메뉴 아이콘 6종 (스펙과 프롬프트의 기준)
src/core/            검사기 · 정리기 · 프롬프트 · 생성 흐름 (브라우저와 Node 공용, 의존성 없음)
src/index.js         Node 진입점 (@xmldom/xmldom으로 SVG 파싱)
src/browser.js       브라우저 진입점 (브라우저 DOMParser 사용)
src/providers/       모델 연결 (Anthropic). 다른 모델은 함수 하나로 교체
cli/flask-icon.js    check · generate · palette 명령
server/handler.js    API 본체: /health · /spec · /check · /icons (Web 표준 Request → Response)
server/index.js      handler를 Node 서버로 실행 (자체 호스팅)
server/vercel.js     handler를 Vercel 함수로 실행할 때의 설정 (공개 데모용 기본 한도)
api/                 Vercel 함수 진입점 (health, icons)
vercel.json          함수 실행 시간, 포함 파일, / → /demo/ 이동
examples/            같은 규칙으로 미리 생성한 아이콘 6종 (모두 검사 통과)
demo/                브라우저 데모
test/                node:test 25개
```

## 검사 규칙 6개

| 규칙 | 기준 (`spec/style.json`) |
| --- | --- |
| 크기 | `viewBox="0 0 77 77"` |
| 배경 | 첫 요소가 `#F4F7FF` 둥근 사각형 |
| 기존 색만 사용 | 모든 색이 팔레트 27색 중 하나와 거리 26 이내. `red`, `rgb()`처럼 읽을 수 없는 표기도 실패 |
| 남색 포인트 | `#264068`을 한 곳 이상 사용 |
| 글자·이미지 없음 | `text`, `image`, `foreignObject`, `script`, `filter`, `iframe` 금지 |
| 도형 개수 | 도형 3~40개, 9000바이트 이하 |

규칙마다 수준을 `error`(실패), `warn`(경고만), `off`(검사 안 함)로 바꿀 수 있습니다.

> **확인이 필요한 점:** 레퍼런스 중 **취미생활** 아이콘은 남색 포인트가 없어서 이 규칙에 걸립니다. 남색 포인트를 필수(`error`)로 둘지 권장(`warn`)으로 낮출지, 아니면 아이콘을 고칠지는 디자이너가 정할 일이라 지금은 그대로 두었습니다.

## 디자이너가 쓰는 법

1. **규칙 고치기:** `spec/style.json`의 값을 바꾸면 검사기와 생성 프롬프트에 함께 반영됩니다. 바꿨다면 `specVersion`도 올려 주세요.
2. **레퍼런스 바꾸기:** `refs/`의 SVG를 바꾼 뒤 팔레트를 다시 뽑습니다.
   ```bash
   npx flask-icon palette --write
   ```
3. **손으로 그린 아이콘 검사:** Figma에서 SVG로 내보낸 뒤 검사합니다. 데모 페이지에 끌어다 놓아도 됩니다.
   ```bash
   npx flask-icon check ~/Downloads/new-icon.svg
   ```

## 개발자가 쓰는 법

Node 20 이상이 필요합니다.

```bash
git clone https://github.com/khyunaa/flask-icon-kit.git
cd flask-icon-kit
npm install
npm test
```

### 검사 (CLI, CI에 넣기 좋음)

```bash
npx flask-icon check icons/*.svg          # 하나라도 실패하면 exit 1
npx flask-icon check icons/*.svg --json   # 결과를 JSON으로
```

### 라이브러리로

```js
import { loadKit, createAnthropicCompleter } from 'flask-icon-kit';

const kit = await loadKit();
kit.check(svgString);   // { passed, errors, warnings, results: [{ id, label, level, ok, detail }] }
kit.sanitize(svgString); // 스크립트, 이벤트 속성, 외부 링크 제거

const icon = await kit.generate('족보', createAnthropicCompleter({ apiKey: process.env.ANTHROPIC_API_KEY }));
// { keyword, metaphor, svg, status: 'ready_for_review' | 'needs_designer', checks, retried, attempts, durationMs, ... }
```

모델은 `complete(prompt) => Promise<string>` 함수 하나로 연결합니다. 다른 모델을 쓰려면 이 모양의 함수만 넘기면 됩니다.

### 생성 서버

```bash
ANTHROPIC_API_KEY=... ICON_API_TOKEN=... npm start   # :8787
```

| 환경 변수 | 뜻 | 기본값 |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | 없으면 생성이 꺼지고 `/check`만 동작 | 없음 |
| `FLASK_ICON_MODEL` | 사용할 모델 이름 | `claude-sonnet-5-5` |
| `ICON_API_TOKEN` | 설정하면 `Authorization: Bearer` 토큰을 요구 | 없음 |
| `ALLOWED_ORIGIN` | CORS를 허용할 주소, 쉼표로 여러 개 | 없음 |
| `ICONS_PER_MINUTE` | 클라이언트당 분당 생성 횟수 | 10 |
| `ICONS_PER_DAY` | 실행 중인 서버 한 대당 하루 생성 횟수 (0은 제한 없음) | 0 |
| `PORT` | 포트 | 8787 |

API 형식과 응답 예시는 [연동 가이드](docs/integration.md#api)에 있습니다.

### 공개 데모 서버 (Vercel)

데모가 쓰는 생성 서버는 이 저장소를 Vercel에 그대로 연결해 배포한 것입니다. `api/*.js`가 `server/handler.js`를 Vercel 함수로 실행합니다.

- 환경 변수는 `ANTHROPIC_API_KEY` 하나만 넣었습니다. 나머지는 `server/vercel.js`의 기본값을 씁니다: CORS는 `https://khyunaa.github.io`, 방문자 IP당 분당 3회, 서버 한 대당 하루 40회.
- 공개 페이지라 토큰 없이 호출됩니다. 서버 안의 한도는 보조 장치이고, 비용의 실제 상한은 키가 속한 Anthropic 워크스페이스의 **월 지출 한도**(데모용 워크스페이스, US$5)입니다.
- `main`에 푸시하면 Vercel이 다시 배포합니다.

### 데모를 내 컴퓨터에서 열기

```bash
python3 -m http.server 8000   # 저장소 최상위에서
# http://localhost:8000/demo/          검사와 예시
# http://localhost:8000/demo/?api=http://localhost:8787   생성 서버 연결 (서버에 ALLOWED_ORIGIN 설정 필요)
```

## 확인한 것과 하지 않은 것

- **확인한 것:** 테스트 25개가 검사 규칙, 정리기, 다시 그리기 흐름, 서버 인증·CORS·레이트 리밋·하루 한도·입력 검증, CLI 종료 코드를 확인합니다. 테스트에서는 모델 호출을 가짜 모델로 대신했습니다. 배포한 서버로 실제 생성도 해 봤습니다(2026-12-09, 키워드 "시험기간", 11.7초, 규칙 6개 통과).
- **확인하지 않은 것:** 생성 시간과 비용은 몇 번 돌린 값이라 평균으로 볼 수 없습니다. 여러 키워드로 충분히 돌려 통과율과 비용을 재지는 않았습니다. `examples/`의 아이콘은 같은 프롬프트로 Claude 아티팩트에서 미리 생성한 결과입니다.
- **판단하지 못하는 것:** 규칙 6개는 형식만 봅니다. 아이콘이 키워드를 잘 표현하는지, 보기 좋은지는 판단하지 못하므로 디자이너 승인 단계가 꼭 필요합니다.

## 라이선스

코드는 [MIT](LICENSE)입니다. `refs/`와 `examples/`의 아이콘 이미지는 Flask 디자인 자산이며 MIT 라이선스에 포함되지 않습니다.

만든 사람: 김현아
