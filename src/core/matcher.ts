import type { TaskCandidate, TaskFile, MatchResult } from '../types/index.js';
import { generateContentHash } from '../utils/hash.js';

/**
 * Match new task candidates with existing task files
 * Uses sourceAnchor and content hash for matching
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

  // Create a map of existing files by sourceAnchor for efficient lookup
  const existingByAnchor = new Map<string, TaskFile>();
  existingFiles.forEach(file => {
    if (file.sourceAnchor) {
      existingByAnchor.set(file.sourceAnchor, file);
    }
  });

  // Process each candidate
  for (const candidate of candidates) {
    const existing = existingByAnchor.get(candidate.sourceAnchor);
    
    if (existing) {
      // Check if task is done/canceled and should be skipped
      if (!includeDone && (existing.status === 'done' || existing.status === 'canceled')) {
        result.skipped.push(existing);
        continue;
      }

      // Calculate content hash for comparison
      const candidateHash = generateContentHash({
        title: candidate.title,
        description: undefined,
        body: candidate.body
      });

      const existingHash = existing.contentHash;

      // Check if content has changed
      if (candidateHash === existingHash) {
        // No change, skip
        result.skipped.push(existing);
      } else {
        // Content changed, mark for update
        result.matched.push({
          candidate,
          existing,
          action: 'update'
        });
      }
    } else {
      // New task
      result.new.push(candidate);
    }
  }

  // Find orphaned tasks (exist in files but not in PRD anymore)
  const candidateAnchors = new Set(candidates.map(c => c.sourceAnchor));
  const orphaned = existingFiles.filter(file => 
    file.sourceAnchor && !candidateAnchors.has(file.sourceAnchor)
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
    // Overwrite mode: Replace everything except ID and createdAt
    return {
      id: existing.id,
      title: candidate.title,
      status: existing.status, // Preserve status
      sourcePrd: existing.sourcePrd,
      sourceAnchor: candidate.sourceAnchor,
      body: candidate.body,
      createdAt: existing.createdAt,
      filePath: existing.filePath,
      contentHash: generateContentHash({
        title: candidate.title,
        description: undefined,
        body: candidate.body
      }),
      metaHash: existing.metaHash, // Will be recalculated if needed
      schema: 'v0'
    } as TaskFile;
  } else {
    // Merge mode: Preserve human edits, update only content
    return {
      ...existing, // Keep all existing metadata
      title: candidate.title, // Update title
      body: candidate.body, // Update body
      sourceAnchor: candidate.sourceAnchor, // Update anchor
      contentHash: generateContentHash({
        title: candidate.title,
        description: existing.description,
        body: candidate.body
      })
    };
  }
}