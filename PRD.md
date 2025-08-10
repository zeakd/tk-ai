좋아. 아래는 **tk-ai**(CLI 라이브러리)로 구현 가능한 수준의 **PRD**야.
원본 레포의 동작/제약(특히 `parse-prd`, Claude Code 연동, 증분의 취약점)을 리서치해 반영했어. 필요에 따라 바로 세부 설계/구현 스켈레톤도 붙일 수 있어.

---

# tk-ai: PRD → Markdown Tasks (HITL·증분·캐시 친화)

## 0) 배경 & 참고

* Task Master는 PRD를 분석해 \*\*`tasks.json`\*\*을 만들고 CLI/MCP로 조작하는 구조. 대표 진입점과 커맨드는 README에 명시돼 있음(예: `parse-prd`, `list`, `next`, `show`, `generate`) ([GitHub][1])
* 최근 릴리스에서 **Claude Code** 사용 시 **코드베이스 자동 분석**을 프롬프트에 포함하도록 개선(=parse/expand/analyze에 반영) ([GitHub][2])
* **Claude Code CLI 프로바이더**는 온전히 CLI로 상호작용하며, **온도 등 세부 파라미터 제어가 불가**하다는 제약이 제안/이슈에서 명시됨(추후 구현 참고) ([GitHub][3])
* 기존 `parse-prd` 플로우는 **한 번에 JSON을 생성**하는 성격이 강하고, `--append/--force` 같은 옵션 취급/안정성이 릴리스에서 지속 개선되고 있음(증분·병합의 어려움이 커뮤니티 이슈·릴리스 노트에서 반복적으로 언급) ([NewReleases][4], [GitHub][5])

> **우리 목표**: SSOT를 **개별 Task Markdown**으로 가져가고, \*\*사람(HITL)\*\*이 직접 파일을 만들거나 수정해도 **규칙/검증/보정**으로 일관성을 유지. AI는 \*\*생성형 파싱이 아니라 보정(corrector)\*\*에 집중.

---

## 1) 스코프 (MVP/포함/제외)

### 목표(MVP)

* `tk-ai make-tasks <prd.md>`: PRD에서 **여러 개의 Task MD** 생성(증분).
* `tk-ai validate-tasks`: 필수/형식 검증(스키마·상태·ID 중복).
* `tk-ai correct-tasks`: 누락 필드 보정(**title/description 생성 포함**), 제안(priority/labels/estimate) — **HITL 승인/Autofill** 지원.
* `tk-ai list-tasks`: 워처 없이 로컬 파일 로딩 + **캐시 사용**.

### 비목표(현 단계 제외)

* 온라인 백엔드/DB/호스티드 서비스 없음.
* 코드베이스 자동 분석, 에디터 확장/보드 UI는 레포 범위를 벗어남(후속).

---

## 2) 용어 & 상태 집합

* **상태**(Task Master 관례 준수): `todo | in_progress | review | done | blocked | canceled`

  * `canceled` 채택(영국식 `cancelled`/`deprecated` 등은 정규화)
  * `done/canceled`는 기본 생성·갱신에서 스킵(옵션으로 포함)

---

## 3) CLI 명령/플래그 (tk-ai)

### 3.1 `make-tasks <prd.md>`

* **역할**: PRD → Task 후보 추출 → 기존 Task MD와 매칭 → **증분 생성/업데이트**
* **플래그**

  * `--out-dir <dir>`: 기본 `tasks/`
  * `--dry-run`: 변경 테이블만 출력
  * `--update-mode merge|overwrite`(기본 `merge`): 기존 front matter 보존 중심
  * `--include-done`: 완료/취소도 갱신 대상으로 포함
* **추출 규칙(결정적)**

  1. 마크다운 체크박스(`- [ ]`/`- [x]`) → **각 1 task**
  2. 체크박스가 없으면 해당 헤더(예: `###`) 하위 **1차 불릿**을 task로
  3. `source_anchor = <heading-slug>#Lstart-Lend` 보존
  4. Task 본문 상단에 **PRD 발췌 3–5줄**를 `> quote`로 유지
* **증분 매칭**

  * `id = tsk_<short-hash(title_norm + source_anchor)>`(불변)
  * **`done`/`canceled`는 기본 Skip**
  * **해시 비교**(아래 5장)로 변경 감지 → `merge/overwrite` 정책 적용

### 3.2 `validate-tasks [--dir tasks] [--json]`

* **역할**: 필수 필드/상태 집합/ID 중복/포맷 검증
* **레벨**: `error`(필수 누락/ID중복/상태불일치) · `warn`(권장값 누락/형식 권장 위반)

### 3.3 `correct-tasks [--dir tasks] [--suggest-only | --autofill]`

* **역할**: 누락/부실 메타를 **AI로 보정**(title/description 생성 포함), labels/priority/estimate **제안**
* **모드**

  * `--suggest-only`: 변경안만 출력(HITL 검토)
  * `--autofill`: 승인 후 실제 파일 반영
* **Claude Code CLI 제약**

  * **온도/길이 등 파라미터 미노출** → 프롬프트에 **형식·톤·길이 규칙을 하드코딩**(JSON/YAML only, 1–2문장 제한 등) ([GitHub][3])

### 3.4 `list-tasks [--filter <query>] [--refresh]`

* **역할**: 캐시 기반 리스트. `--refresh` 시 인덱스 재빌드
* **기본 정렬**: `status != done,canceled` 우선 → `priority desc` → `created_at asc`

---

## 4) 아티팩트 구조

```
/tasks/
  tsk_3f21-login-otp.md
  tsk_a91c-rate-limit.md
.cache/
  tasks.index.json
PRD.md
```

**파일 네이밍**: `tasks/{id}-{slug}.md`
**slug**: `title` → 케밥케이스, stop-words 제거.

---

## 5) Markdown 스키마(Front Matter) & 캐시 전략

> 요구: `updated_at` **생략**, 해시 기반 증분.
> 포인트: 내용 변경(실질)과 메타 변경(표면)을 **분리 감지**.

```yaml
---
id: tsk_3f21
title: Implement login with email + OTP
status: todo
priority: 3           # 1-5 스케일
labels: [auth, api]
source_prd: ./PRD.md
source_anchor: auth#L12-L18
created_at: 2025-08-10T00:00:00Z
# content/meta 해시
content_hash: "sha1(title + description + body)"
meta_hash: "sha1(priority + status + labels + due + deps + assignees)"
# optional
description: "이메일+OTP 로그인 플로우와 토큰 리프레시 연동"
deps: []
assignees: []
due:
schema: v0
---
> (PRD 발췌 3–5줄)
```

### 해시 정책

* **`content_hash`**: **title + description + body**(작업 본질)
* **`meta_hash`**: priority/status/labels/assignees/deps/due 등
* **캐시 인덱스**: `.cache/tasks.index.json`

  * `{ id, path, file_hash, content_hash, meta_hash, status, priority }`
  * `prd_hash`(입력 PRD 파일 해시), `anchor_map`(헤더→라인 범위)

### 증분 알고리즘(요지)

1. PRD 스캔→후보 추출→각 후보에 대해 `id` 산출
2. 기존 파일 존재?

   * O: `content_hash` 비교 → 변경 없으면 Skip
   * X: 새로 생성(단, `done/canceled` 매칭되면 Skip)
3. `merge` 모드: 사람이 채운 메타를 **보존**, PRD에서 변한 **내용**만 반영
4. 캐시 갱신: 파일별 `file_hash`와 해시 쌍 업sert
5. `list-tasks`: 캐시 우선, 파일 변조 감지 시 해당 파일만 재파싱

---

## 6) PRD→Task 추출 규칙(결정적)

```
우선순위:
[1] 체크박스 -[ ] / -[x]  → 각 1 task
[2] 없으면 해당 섹션의 1차 불릿 → 각 1 task
[3] source_anchor = <헤더슬러그>#Lstart-Lend
[4] Task 본문 첫머리 > quote 로 PRD 발췌 3–5줄
```

\*\*체크박스 \[x]\*\*는 **초기 status=done** 후보(단, 사람이 덮어쓸 수 있음).
**긴 불릿**은 문장 분할(마침표 기준)로 2개 이상이면 `-a`, `-b` 식 **세분화 옵션**(후속).

---

## 7) AI 프롬프트 설계(Claude Code CLI 전제)

> 원본 레포는 템플릿화된 system/user 메시지로 **엄격한 JSON 출력**을 유도함. 우리도 동일 전략을 따르되, **corrector에 집중** ([GitHub][1])

### correct-tasks: SYSTEM

* 역할: “태스크 메타데이터 보정기”
* 규칙:

  * **반드시** 지정 스키마의 **JSON 배열**(또는 요청 시 YAML 블록)만 출력
  * **변경 허용 필드**만 수정(title/description/labels/priority/estimate)
  * `id`/`source_*`/`status(done|canceled)`는 **절대 변경 금지**
  * 설명은 **1–2문장**, 톤은 중립/구체

### correct-tasks: USER

* 입력: (a) 누락/부실 태스크 목록(필요 필드 빈 값/마커 표시), (b) 프로젝트 컨텍스트(선택), (c) 상태/우선순위 정의
* 지시:

  * 빈 `title/description` 채우기(간결·명령형)
  * `priority`(1–5) 제안: 키워드 규칙(“auth/security” 상향) + PRD 맥락
  * `labels` 제안: 도메인(“auth”, “frontend”, “infra”)과 레이어(“api”, “ui”)
  * **형식**: `[{ id, title?, description?, priority?, labels? }]`
* 예:

  * “`id: tsk_3f21`의 `description`이 비어있다. 1문장으로 작성해라.”
* 참고: **Claude Code는 파라미터 미지원** → 길이/형식 제약을 **프롬프트 문장**으로 강제 ([GitHub][3])

### validate-tasks: RULES

* 상태 값 집합/철자 교정(`cancelled`→`canceled`)
* 날짜 ISO8601, 배열/문자열 타입 검증
* 중복 `id`/파일명-`id` 불일치 감지

---

## 8) 캐시 플로우(ASCII)

```
PRD.md
  │
  ├─ parse(scan) & extract (checkbox → bullet)
  │
  ├─ match (by id = hash(title+anchor))
  │     ├─ unchanged (content_hash 동일) → skip
  │     └─ changed   → merge/overwrite
  │
  ├─ write tasks/*.md (+ quote excerpt)
  │
  └─ update .cache/tasks.index.json
          {id, path, file_hash, content_hash, meta_hash, status, priority, prd_hash}
```

`list-tasks`: 캐시 우선 → `--refresh` 시 파일재스캔.
사람이 수동 수정해도 **해시/파일해시**로 감지하여 캐시 무효화.

---

## 9) 리스크 & 대응

* **대형 PRD 컨텍스트/성능**: 전량 AI 파싱이 아니라 **결정적 파서** 도입으로 회피. PRD 변경 시 **앵커 기반**으로 최소 영역만 갱신.
* **AI 출력 일탈(JSON 파손)**: **JSON-only** 출력 강제, 실패 시 자동 재요청/부분 적용. (원본 레포도 엄격 JSON 응답을 권장) ([GitHub][1])
* **증분 병합 충돌**: 기본 `merge`로 **사람이 작성한 메타** 우선, 내용만 갱신.
* **완료/취소 태스크 덮어쓰기**: 기본 Skip, 플래그로만 포함.
* **CLI 제약(Claude Code)**: 파라미터 제어 불가 → **템플릿에 형식/길이/톤을 명문화** ([GitHub][3])
* **기존 Task Master 취약점 학습**: parse/append/force/데이터 무결성 이슈가 커뮤니티에 반복 보고됨 → 우리의 설계는 **파일 단위 SSOT + 해시 기반 증분**으로 회피/완화 ([NewReleases][4], [GitHub][6])

---

## 10) 수용 기준(AC)

1. `make-tasks PRD.md` 실행 시 `tasks/*.md` 생성(체크박스 ≥ 1개 케이스)

   * 각 파일 front matter에 `id/title/status/source_prd/source_anchor/created_at/content_hash/meta_hash/schema`가 정확히 채워짐
2. 같은 PRD로 재실행 시, **변화 없는 파일은 미수정**(타임스탬프 변화 없음)
3. PRD 항목 텍스트 변경 후 재실행 시, 해당 task만 업데이트(merge 모드에서 메타 보존)
4. 사람이 파일 편집 후 `validate-tasks` 실행 시, **오류/경고 목록** 제공
5. 사람이 `title/description`을 비우고 `correct-tasks --suggest-only` 실행 시, **AI 제안안**이 JSON으로 출력

   * `--autofill` 실행 시 실제 파일 반영, 이후 `validate-tasks` 통과
6. `list-tasks` 기본 출력에서 `done/canceled` 제외, `--refresh` 시 캐시 재빌드

---

## 11) 데이터 모델(간단)

```ts
type TaskFM = {
  id: string; title: string; status: 'todo'|'in_progress'|'review'|'done'|'blocked'|'canceled';
  priority?: 1|2|3|4|5; labels?: string[]; description?: string;
  source_prd: string; source_anchor: string; created_at: string;
  content_hash: string; meta_hash: string; schema: 'v0';
  deps?: string[]; assignees?: string[]; due?: string;
}
```

---

## 12) 구현 메모(간단, 라이브러리 제안)

* 파서: `remark`/`mdast`로 체크박스/헤더/불릿 추출
* FM 파서: `gray-matter`
* 해시: `crypto`(sha1)
* 슬러그: `slugify`
* 스키마: `zod`
* CLI: `commander` or `yargs`

*(코드는 최소화하고 역할 중심으로 분리: parser ↔ matcher ↔ writer ↔ validator ↔ corrector ↔ cache)*

---

## 13) 오픈 이슈

* 체크박스 없는 섹션의 **문장 분할** 기준(마침표 vs bullet 우선)
* `id` 산출에 **제목 변경**의 영향을 얼마나 줄일지(앵커 가중)
* `canceled` 전환 트리거: PRD에서 항목 삭제 시 자동? 수동만?

---

## 14) 부록: 왜 이 설계인가(원본 대비 차별점)

* 원본은 `parse-prd` **AI 생성형** → 대형 PRD/증분/형식 일탈에 취약(여러 이슈·릴리스에서 개선 시도) ([GitHub][5])
* **tk-ai**는 **결정적 파싱 + AI 보정** 투-스텝:

  * 예측가능성/재현성↑, 사람 손상태와 충돌↓
  * 캐시·해시로 증분 정확도↑
  * Claude Code 제약(파라미터 미노출)을 **프롬프트 설계**로 보완 ([GitHub][3])

---

좋아—바로 쓸 수 있게 **프롬프트 템플릿(SYSTEM/USER + JSON 스키마)**, **테스트용 PRD**, **생성될 Task MD 3개 예시**, 그리고 **correct-tasks 제안 출력 예시**까지 한 번에 정리했어. (CLI: `tk-ai` 기준)

---

# 1) 프롬프트 템플릿 초안

## 1.1 `correct-tasks` (SYSTEM)

```
You are a task metadata corrector.
Your job is to COMPLETE or IMPROVE ONLY the allowed fields of given tasks.
- Output MUST be a single JSON object that matches the provided JSON Schema.
- Do NOT include extra commentary or markdown.
- Preserve the original "id" and NEVER invent new tasks.
- Do NOT modify fields outside the allowed set unless normalization is explicitly requested.
- If you are unsure, use conservative defaults and keep changes minimal.
- Keep "title" imperative and concise (<= 80 chars).
- Keep "description" to 1–2 sentences, concrete and neutral.
- Use priority scale 1..5 (5 = highest).
- Allowed statuses: ["todo","in_progress","review","done","blocked","canceled"].
- NEVER change "done" or "canceled" to any other status.
```

## 1.2 `correct-tasks` (USER)

> 변수는 중괄호로 표시. 실제 실행 시 CLI가 치환.

```
Project context (optional):
{{project_context}}

You will receive a partial list of tasks with missing or weak fields.
Your goals:
1) Fill missing "title"/"description".
2) Suggest "priority" (1..5) and "labels" from domain terms.
3) Optionally normalize "status" spelling to allowed values (e.g., "cancelled" -> "canceled").
4) Do NOT modify "id", "source_prd", "source_anchor". Do NOT touch "done"/"canceled" tasks.

Only return a JSON object that passes the following JSON Schema.

### JSON Schema (for your OUTPUT)
{
  "type": "object",
  "additionalProperties": false,
  "required": ["updates"],
  "properties": {
    "updates": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["id"],
        "properties": {
          "id": { "type": "string" },
          "title": { "type": "string", "minLength": 3 },
          "description": { "type": "string", "minLength": 8 },
          "priority": { "type": "integer", "minimum": 1, "maximum": 5 },
          "labels": {
            "type": "array",
            "items": { "type": "string" },
            "maxItems": 8
          },
          "status": {
            "type": "string",
            "enum": ["todo","in_progress","review","done","blocked","canceled"]
          }
        }
      }
    }
  }
}

### INPUT TASKS (patch targets; unchanged fields omitted)
{{tasks_needing_corrections_json}}
```

> 출력 형태는 **패치(부분 갱신)** 포맷이므로, 각 객체는 `id`와 **수정/추가할 필드만** 포함.

---

# 2) 테스트용 PRD (샘플)

`PRD.md`

```md
# PRD: Auth & API Reliability (MVP)

## Auth
- [ ] Implement login with email + OTP
- [ ] Persist session with refresh token
- [x] Design DB schema for auth (tables: users, sessions, otp_codes)

## API Reliability
- Add rate limiting for /v1/* to protect upstream services
- [ ] Instrument metrics for 5xx and latency (export to Prometheus)
```

---

# 3) `tk-ai make-tasks PRD.md` 결과 예시 (3개)

> 규칙: 체크박스 1순위, 없으면 1차 불릿 추출.
> `id = tsk_<short-hash(title_norm + source_anchor)>`.
> `content_hash = sha1(title + description + body)`, `meta_hash = sha1(priority + status + labels + due + deps + assignees)`
> 아래 해시는 예시 문자열로 표기.

### 3.1 `tasks/tsk_3f21-implement-login-with-email-otp.md`

```md
---
id: tsk_3f21
title: Implement login with email + OTP
status: todo
priority:
labels: [auth]
source_prd: ./PRD.md
source_anchor: auth#L4-L6
created_at: 2025-08-10T00:00:00Z
content_hash: "sha1:ab12…"
meta_hash: "sha1:cd34…"
schema: v0
description:
deps: []
assignees: []
due:
---
> Implement login with email + OTP
> (MFA via OTP; UX should be simple)
```

### 3.2 `tasks/tsk_a91c-persist-session-with-refresh-token.md`

```md
---
id: tsk_a91c
title: Persist session with refresh token
status: todo
priority:
labels: [auth]
source_prd: ./PRD.md
source_anchor: auth#L5-L7
created_at: 2025-08-10T00:00:00Z
content_hash: "sha1:ef56…"
meta_hash: "sha1:9012…"
schema: v0
description:
deps: [tsk_3f21]
assignees: []
due:
---
> Persist session with refresh token
> (Refresh every 30 mins; secure storage)
```

### 3.3 `tasks/tsk_b7de-design-db-schema-for-auth.md`

```md
---
id: tsk_b7de
title: Design DB schema for auth
status: done
priority:
labels: [auth, db]
source_prd: ./PRD.md
source_anchor: auth#L6-L8
created_at: 2025-08-10T00:00:00Z
content_hash: "sha1:89ab…"
meta_hash: "sha1:cdef…"
schema: v0
description: Tables for users, sessions, otp_codes with appropriate indexes.
deps: []
assignees: []
due:
---
> Design DB schema for auth (tables: users, sessions, otp_codes)
```

> 참고: PRD의 “API Reliability / Add rate limiting …”(체크박스 없는 1차 불릿)도 규칙상 task로 추출되지만, 요청하신 “2–3개 예시” 범위를 맞춰 여기서는 3개만 제시.

---

# 4) `tk-ai correct-tasks --suggest-only` 출력 예시

> 입력: 위 3개 중 (3.1, 3.2)은 `description/priority` 누락. (3.3)은 `priority`만 누락.
> SYSTEM/USER 템플릿을 사용해 Claude Code CLI에 투입했다고 가정.

```json
{
  "updates": [
    {
      "id": "tsk_3f21",
      "description": "Build an email-based OTP login flow and integrate verification; ensure a clear, fast UX and secure code handling.",
      "priority": 4,
      "labels": ["auth","login","otp"]
    },
    {
      "id": "tsk_a91c",
      "description": "Implement refresh token issuance, secure persistence, and periodic rotation to maintain authenticated sessions.",
      "priority": 3,
      "labels": ["auth","session","security"]
    },
    {
      "id": "tsk_b7de",
      "priority": 2
    }
  ]
}
```

> `--autofill`로 실행하면 위 제안이 파일에 반영됨.
> 정책상 `done`/`canceled`는 내용 보정 대상에서 제외하거나, 우선순위·라벨처럼 **메타만** 보정하도록 제한할 수 있음(옵션).

---

# 5) 구현 체크리스트(요약)

* make-tasks

  * 체크박스/불릿 추출 → id 생성 → 기존 파일 매칭 → content\_hash 비교(증분) → merge/overwrite 적용
* validate-tasks

  * 필수 필드(id/title/status/source\_prd/source\_anchor/created\_at/schema)·상태 집합·ID 중복·타입·ISO8601 검증
* correct-tasks

  * 누락/부실 필드만 패치 제안 생성(JSON) → HITL 승인 → 파일 반영
  * SYSTEM/USER 프롬프트는 위 템플릿 사용(출력은 JSON 한 덩어리)

---
