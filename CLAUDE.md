# CLAUDE.md - tk-ai 개발 가이드

이 문서는 Claude Code가 tk-ai 프로젝트를 이해하고 개발하는 데 필요한 아키텍처, 규칙, 구현 세부사항을 담고 있습니다.

## 프로젝트 구조

```
tk-ai/
├── src/
│   ├── cli/           # CLI 엔트리포인트
│   │   └── index.ts   # Meow CLI 설정
│   ├── commands/      # 명령어 구현
│   │   ├── make-tasks.ts
│   │   ├── validate-tasks.ts
│   │   ├── correct-tasks.ts
│   │   └── list-tasks.ts
│   ├── core/          # 핵심 로직
│   │   ├── parser.ts      # PRD 파싱 (결정적)
│   │   ├── matcher.ts     # 기존 태스크 매칭
│   │   ├── writer.ts      # 태스크 파일 작성
│   │   ├── validator.ts   # 스키마 검증
│   │   └── corrector.ts   # AI 보정
│   ├── utils/         # 유틸리티
│   │   ├── id-generator.ts # Incremental ID 생성
│   │   ├── hash.ts        # SHA1 해싱
│   │   ├── cache.ts       # 캐시 관리
│   │   └── ai-client.ts   # Claude Code CLI 인터페이스 (MCP 활용)
│   └── types/         # TypeScript 타입
│       └── index.ts
├── tasks/             # 생성된 태스크 파일 (런타임 생성)
├── .cache/            # 캐시 디렉토리 (런타임 생성)
├── PRD.md            # 샘플 PRD
├── package.json
└── tsconfig.json
```

## 핵심 설계 원칙

### 1. 결정적 파싱 우선
- AI는 **생성자가 아닌 보정자** 역할
- 체크박스와 불릿 포인트는 **규칙 기반**으로 추출
- 재실행 시 동일한 입력 → 동일한 출력 보장

### 2. 증분 업데이트 (해시 기반)
```typescript
interface TaskHash {
  contentHash: string;  // sha1(title + description + body)
  metaHash: string;     // sha1(priority + status + labels + deps + assignees + due)
}
```
- 변경 감지는 해시 비교로
- `done`/`canceled` 태스크는 기본적으로 업데이트 제외

### 3. HITL (Human-in-the-loop)
- AI 제안은 항상 `--suggest-only` 먼저
- 사람이 검토 후 `--autofill` 승인
- 병합 모드는 사람의 편집 내용 우선

## 라이브러리 사용 가이드

### 최신 버전 확인
모든 라이브러리는 사용 전 최신 버전을 확인하고 사용:
```bash
npm view [package] version  # 최신 버전 확인
npm outdated                 # 업데이트 가능한 패키지 확인
```

### MCP (Model Context Protocol) 활용
AI 보정 시 MCP 도구를 활용하여 코드베이스 컨텍스트 활용:
```typescript
// src/utils/ai-client.ts
// Claude Code CLI를 통해 MCP 도구 자동 활용
const AI_PROMPT_WITH_MCP = `
You are a task metadata corrector using MCP tools.
Use available MCP tools to:
- Search for related files in the codebase
- Check existing task patterns
- Validate technical terms and dependencies

Output MUST be JSON matching the schema.
`;
```

## 구현 가이드

### ID 생성 (Incremental)
```typescript
// src/utils/id-generator.ts
export function getNextId(existingTasks: Task[]): string {
  if (existingTasks.length === 0) return '0';
  const ids = existingTasks.map(t => parseInt(t.id)).filter(n => !isNaN(n));
  const maxId = Math.max(...ids, -1);
  return String(maxId + 1);
}
```

### 파일명 규칙
- 소스 파일: kebab-case (예: `id-generator.ts`, `make-tasks.ts`)
- 태스크 파일: `{id}--{slug}.md` (예: `0--login-with-otp.md`, `1--rate-limiting.md`)

### make-tasks 명령어

**추출 방식 (AI 우선):**
1. **AI 추출 (기본)**: Claude Code CLI로 PRD 전체를 분석하여 태스크 추출
2. **규칙 기반 (폴백)**: AI 실패 시 체크박스, 불릿, 번호 목록 등 파싱
3. ID는 incremental (0, 1, 2...)로 생성

```typescript
// src/core/ai-parser.ts
export async function extractTasksWithAI(prdContent: string): Promise<TaskCandidate[]> {
  // 1. Claude Code CLI 호출
  // 2. PRD 전체를 AI에게 전달
  // 3. JSON 형식으로 태스크 추출
  // 4. 실패 시 규칙 기반 파서로 폴백
  // 5. sourceAnchor와 ID 생성
}
```

**매칭 알고리즘:**
```typescript
// src/core/matcher.ts
export function matchExistingTasks(
  candidates: TaskCandidate[],
  existingFiles: TaskFile[]
): MatchResult {
  // 1. sourceAnchor로 매칭 (ID가 변경될 수 있으므로)
  // 2. contentHash 비교
  // 3. 변경 없으면 skip
  // 4. merge/overwrite 모드 적용
}
```

### validate-tasks 명령어

**검증 레벨:**
- `error`: 필수 필드 누락, ID 중복, 잘못된 상태 값
- `warn`: 권장 필드 누락, 형식 권장사항 위반

```typescript
// src/core/validator.ts
const TaskSchema = z.object({
  id: z.string().regex(/^\d+$/),  // 숫자 문자열
  title: z.string().min(3).max(80),
  status: z.enum(['todo', 'in_progress', 'review', 'done', 'blocked', 'canceled']),
  priority: z.number().min(1).max(5).optional(),
  sourcePrd: z.string(),
  sourceAnchor: z.string(),
  createdAt: z.string().datetime(),
  contentHash: z.string(),
  metaHash: z.string(),
  // ...
});
```

### correct-tasks 명령어

**MCP 활용 Claude Code CLI 통합:**
```typescript
// src/utils/ai-client.ts
export async function requestCorrection(tasks: TaskWithIssues[]): Promise<CorrectionSuggestions> {
  const systemPrompt = CORRECTION_SYSTEM_PROMPT_WITH_MCP;
  const userPrompt = formatUserPrompt(tasks);
  
  // Claude Code CLI는 MCP 도구를 자동으로 제공
  // 파일 검색, 코드베이스 분석 등 활용
  const response = await callClaudeCLI(systemPrompt, userPrompt);
  
  // JSON 파싱 및 검증
  return parseCorrectionResponse(response);
}
```

**프롬프트 템플릿:**
```typescript
const CORRECTION_SYSTEM_PROMPT_WITH_MCP = `
You are a task metadata corrector.
Use MCP tools to search the codebase for context before correcting.
Output MUST be a single JSON object matching the schema.
- Keep "title" imperative and concise (<= 80 chars)
- Keep "description" to 1-2 sentences
- Priority scale 1..5 (5 = highest)
- NEVER modify "done" or "canceled" status
`;
```

### list-tasks 명령어

**캐시 전략:**
```typescript
// src/utils/cache.ts
interface CacheIndex {
  version: string;
  prdHash: string;
  tasks: Array<{
    id: string;
    path: string;
    fileHash: string;
    contentHash: string;
    metaHash: string;
    status: string;
    priority: number;
  }>;
}
```

캐시 무효화 조건:
- 파일 수정 시간 변경
- fileHash 불일치
- PRD 파일 변경

## 데이터 모델 (camelCase)

```typescript
interface TaskFrontMatter {
  id: string;                    // "0", "1", "2", ...
  title: string;
  status: 'todo' | 'in_progress' | 'review' | 'done' | 'blocked' | 'canceled';
  priority?: 1 | 2 | 3 | 4 | 5;
  labels?: string[];
  description?: string;
  sourcePrd: string;             // camelCase
  sourceAnchor: string;          // camelCase
  createdAt: string;             // camelCase (ISO8601)
  contentHash: string;           // camelCase
  metaHash: string;              // camelCase
  schema: 'v0';
  deps?: string[];
  assignees?: string[];
  due?: string;
}
```

## AI 보정 가이드라인

### 허용된 수정 필드
- `title`: 명령형, 80자 이하
- `description`: 1-2문장, 구체적
- `priority`: 1-5 (5가 최고)
- `labels`: 도메인 용어 사용
- `status`: 철자 정규화만 (`cancelled` → `canceled`)

### 수정 금지 필드
- `id`: 절대 변경 불가
- `sourcePrd`, `sourceAnchor`: 원본 위치 보존
- `createdAt`: 생성 시간 보존
- `done`/`canceled` 상태: 내용 변경 금지

## 테스트 전략

### 단위 테스트
```typescript
// tests/unit/parser.test.ts
describe('PRD Parser', () => {
  it('체크박스를 태스크로 추출', () => {});
  it('불릿을 태스크로 추출 (체크박스 없을 때)', () => {});
  it('sourceAnchor 올바르게 생성', () => {});
});

// tests/unit/id-generator.test.ts
describe('ID Generator', () => {
  it('첫 번째 ID는 "0"을 반환', () => {});
  it('기존 ID가 있으면 다음 번호 반환', () => {});
});

// tests/unit/writer.test.ts
describe('Task Writer', () => {
  it('파일명은 id--slug 형식', () => {});
});
```

### 통합 테스트
```typescript
// tests/integration/make-tasks.test.ts
describe('make-tasks 명령어', () => {
  it('새 태스크 생성', () => {});
  it('기존 태스크 증분 업데이트', () => {});
  it('done/canceled 태스크 건너뛰기', () => {});
});
```

### E2E 테스트
```bash
# 실제 PRD로 전체 워크플로우 테스트
npm run test:e2e
```

## 성능 고려사항

### 대용량 PRD 처리
- 스트리밍 파서 사용 고려
- 앵커 기반 부분 업데이트
- 병렬 처리 (파일 I/O)

### 캐시 최적화
- 메모리 캐시 + 파일 캐시 2단계
- LRU 정책으로 메모리 관리
- 증분 인덱스 업데이트

## 보안 고려사항

### 입력 검증
- PRD 파일 크기 제한 (10MB)
- 경로 트래버설 방지
- 마크다운 인젝션 방지

### AI 응답 검증
- JSON 스키마 엄격 검증
- 예상치 못한 필드 제거
- 재시도 횟수 제한 (3회)

## 에러 처리

### 우아한 실패
```typescript
try {
  await makeTasks(prdPath, options);
} catch (error) {
  if (error instanceof ParseError) {
    console.error('PRD 파싱 실패:', error.message);
    // 부분 결과라도 저장
  } else if (error instanceof AIError) {
    console.error('AI 보정 실패:', error.message);
    // 보정 없이 진행
  }
}
```

### 복구 전략
- 캐시 손상 시 자동 재구축
- AI 실패 시 수동 모드 전환
- 부분 성공 결과 보존

## CLI 프레임워크 (Meow)

```typescript
// src/cli/index.ts
import meow from 'meow';

const cli = meow(`
  Usage
    $ tk-ai <command> [options]

  Commands
    make-tasks <prd.md>     Create/update tasks from PRD
    validate-tasks          Validate task files
    correct-tasks           Correct tasks with AI (uses MCP)
    list-tasks              List all tasks

  Options
    --dry-run               Preview changes without writing
    --out-dir <dir>         Output directory (default: tasks/)
    --update-mode <mode>    merge or overwrite (default: merge)
    --suggest-only          Show AI suggestions only
    --autofill              Apply AI corrections
    --refresh               Rebuild cache

  Examples
    $ tk-ai make-tasks PRD.md
    $ tk-ai correct-tasks --suggest-only --use-mcp
`, {
  importMeta: import.meta,
  flags: {
    dryRun: { type: 'boolean' },
    outDir: { type: 'string', default: 'tasks' },
    updateMode: { type: 'string', default: 'merge' },
    suggestOnly: { type: 'boolean' },
    autofill: { type: 'boolean' },
    refresh: { type: 'boolean' }
  }
});
```

## 개발 명령어

```bash
# 개발 서버
npm run dev

# 타입 체크
npm run typecheck

# 린트
npm run lint

# 테스트
npm test

# 빌드
npm run build

# 로컬 설치 테스트
npm link
tk-ai make-tasks PRD.md
```

## 디버깅 팁

### 상세 로그
```bash
DEBUG=tk-ai:* tk-ai make-tasks PRD.md
```

### 캐시 검사
```bash
cat .cache/tasks.index.json | jq .
```

### AI 응답 디버깅
```bash
tk-ai correct-tasks --debug --suggest-only
```

## 기여 가이드라인

1. 기능 브랜치 생성: `feature/기능명`
2. 커밋 메시지: `type(scope): 설명`
3. PR 전 테스트 통과 확인
4. 문서 업데이트 포함

## 참고 자료

- [Meow CLI](https://github.com/sindresorhus/meow)
- [Claude Code CLI 문서](https://docs.anthropic.com/claude-code)
- [MDast 문서](https://github.com/syntax-tree/mdast)
- [Zod 스키마 검증](https://zod.dev)
- [MCP (Model Context Protocol)](https://github.com/anthropics/mcp)