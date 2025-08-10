import type { TaskCandidate, TaskFile, MatchResult } from '../types/index.js';

/**
 * Match new task candidates with existing task files
 * Simple matching by title for AI-generated tasks
 */
export function matchExistingTasks(
  candidates: TaskCandidate[],
  existingFiles: TaskFile[],
  options: {
    updateMode: 'merge' | 'overwrite';
    includeDone: boolean;
  }
): MatchResult {
  const { includeDone } = options;
  const result: MatchResult = {
    matched: [],
    new: [],
    skipped: []
  };

  // Create a map of existing files by title for simple matching
  const existingByTitle = new Map<string, TaskFile>();
  existingFiles.forEach(file => {
    existingByTitle.set(file.title.toLowerCase(), file);
  });

  // Process each candidate
  for (const candidate of candidates) {
    const existing = existingByTitle.get(candidate.title.toLowerCase());
    
    if (existing) {
      // Check if task is done/canceled and should be skipped
      if (!includeDone && (existing.status === 'done' || existing.status === 'canceled')) {
        result.skipped.push(existing);
        continue;
      }

      // Simple content comparison
      const contentChanged = existing.description !== candidate.description || 
                           existing.body !== candidate.body ||
                           existing.priority !== candidate.priority;

      if (contentChanged) {
        // Content changed, mark for update
        result.matched.push({
          candidate,
          existing,
          action: 'update'
        });
      } else {
        // No change, skip
        result.skipped.push(existing);
      }
    } else {
      // New task
      result.new.push(candidate);
    }
  }

  // Find orphaned tasks (exist in files but not in candidates)
  const candidateTitles = new Set(candidates.map(c => c.title.toLowerCase()));
  const orphaned = existingFiles.filter(file => 
    !candidateTitles.has(file.title.toLowerCase())
  );

  // Add orphaned tasks to skipped (they'll be preserved)
  result.skipped.push(...orphaned);

  return result;
}

/**
 * Merge task data based on update mode
 */
export function mergeTaskData(
  candidate: TaskCandidate,
  existing: TaskFile,
  updateMode: 'merge' | 'overwrite'
): TaskFile {
  if (updateMode === 'overwrite') {
    // Overwrite mode: Replace everything except ID and status
    return {
      ...existing,
      title: candidate.title,
      description: candidate.description,
      body: candidate.body,
      priority: candidate.priority,
      deps: candidate.deps,
      testStrategy: candidate.testStrategy
    };
  } else {
    // Merge mode: Preserve status and deps, update content
    return {
      ...existing,
      title: candidate.title,
      description: candidate.description,
      body: candidate.body,
      priority: candidate.priority,
      testStrategy: candidate.testStrategy
      // Keep existing status and deps
    };
  }
}