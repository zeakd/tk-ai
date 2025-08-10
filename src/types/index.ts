// Task status enum
export type TaskStatus = 'todo' | 'in-progress' | 'review' | 'done' | 'blocked' | 'canceled';

// Priority scale
export type Priority = 1 | 2 | 3 | 4 | 5;

// Task Front Matter (camelCase)
export interface TaskFrontMatter {
  id: string;                    // "0", "1", "2", ...
  title: string;
  status: TaskStatus;
  priority?: Priority;
  labels?: string[];
  description?: string;
  sourcePrd: string;
  sourceAnchor: string;          // heading#L시작-L끝
  createdAt: string;             // ISO8601
  contentHash: string;
  metaHash: string;
  schema: 'v0';
  deps?: string[];
  assignees?: string[];
  due?: string;
}

// Task file with content
export interface TaskFile extends TaskFrontMatter {
  body: string;                  // Markdown body content
  filePath: string;              // File path
}

// Task candidate from PRD parsing
export interface TaskCandidate {
  title: string;
  sourceAnchor: string;
  body: string;                  // PRD excerpt
  isChecked?: boolean;           // For checkbox items
  lineStart: number;
  lineEnd: number;
}

// Matching result
export interface MatchResult {
  matched: Array<{
    candidate: TaskCandidate;
    existing: TaskFile;
    action: 'update' | 'skip';
  }>;
  new: TaskCandidate[];
  skipped: TaskFile[];
}

// Validation result
export interface ValidationIssue {
  level: 'error' | 'warn';
  field: string;
  message: string;
  taskId?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

// AI correction types
export interface TaskWithIssues {
  task: Partial<TaskFrontMatter>;
  issues: ValidationIssue[];
}

export interface CorrectionSuggestion {
  id: string;
  title?: string;
  description?: string;
  priority?: Priority;
  labels?: string[];
  status?: TaskStatus;
}

export interface CorrectionResult {
  updates: CorrectionSuggestion[];
}

// Cache types
export interface CacheEntry {
  id: string;
  path: string;
  fileHash: string;
  contentHash: string;
  metaHash: string;
  status: TaskStatus;
  priority?: number;
}

export interface CacheIndex {
  version: string;
  prdHash: string;
  tasks: CacheEntry[];
  lastUpdated: string;
}

// CLI options
export interface MakeTasksOptions {
  outDir: string;
  dryRun: boolean;
  updateMode: 'merge' | 'overwrite';
  includeDone: boolean;
}

export interface ValidateTasksOptions {
  dir: string;
  json: boolean;
}

export interface CorrectTasksOptions {
  dir: string;
  suggestOnly: boolean;
  autofill: boolean;
  useMcp: boolean;
}

export interface ListTasksOptions {
  filter?: string;
  refresh: boolean;
}