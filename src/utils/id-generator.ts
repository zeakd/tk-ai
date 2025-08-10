import path from 'node:path';

/**
 * Get the next incremental ID based on existing tasks
 * @param existingTasks - Array of objects with id property
 * @returns Next ID as string (e.g., "0", "1", "2", ...)
 */
export function getNextId(existingTasks: Array<{ id: string }>): string {
  if (existingTasks.length === 0) {
    return '0';
  }

  const numericIds = existingTasks
    .map(task => parseInt(task.id, 10))
    .filter(id => !isNaN(id) && id >= 0);

  if (numericIds.length === 0) {
    return '0';
  }

  const maxId = Math.max(...numericIds);
  return String(maxId + 1);
}

/**
 * Extract ID from filename and get next available ID
 * @param files - Array of file paths
 * @returns Next ID as string
 */
export function getNextIdFromFiles(files: string[]): string {
  const tasks = files
    .map(file => {
      const basename = path.basename(file);
      // Match pattern: {id}--{slug}.md
      const match = basename.match(/^(\d+)--/);
      if (match) {
        return { id: match[1] };
      }
      return null;
    })
    .filter((task): task is { id: string } => task !== null);

  return getNextId(tasks);
}

/**
 * Check if a string is a valid incremental ID
 * @param id - ID to validate
 * @returns true if valid
 */
export function isValidId(id: string): boolean {
  const num = parseInt(id, 10);
  return !isNaN(num) && num >= 0 && String(num) === id;
}