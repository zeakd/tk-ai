import { promises as fs } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type { TaskFile, TaskFrontMatter, TaskCandidate, Priority } from '../types/index.js';
import { generateContentHash, generateMetaHash } from '../utils/hash.js';

/**
 * Generate filename for a task
 * Format: {id}--{slug}.md
 */
export function generateFilename(task: { id: string; title: string }): string {
  const slug = task.title
    .toLowerCase()
    .replace(/[^\w\s-]/g, '') // Remove special chars
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .substring(0, 50); // Limit length
  
  return `${task.id}--${slug}.md`;
}

/**
 * Write a task to a markdown file
 */
export async function writeTaskFile(
  task: TaskFile,
  outDir: string
): Promise<void> {
  // Ensure output directory exists
  await fs.mkdir(outDir, { recursive: true });
  
  // Generate filename
  const filename = generateFilename(task);
  const filePath = path.join(outDir, filename);
  
  // Prepare front matter
  const frontMatter: TaskFrontMatter = {
    id: task.id,
    title: task.title,
    status: task.status || 'todo',
    priority: task.priority,
    labels: task.labels,
    description: task.description,
    sourcePrd: task.sourcePrd,
    sourceAnchor: task.sourceAnchor,
    createdAt: task.createdAt,
    contentHash: task.contentHash,
    metaHash: task.metaHash,
    schema: 'v0',
    deps: task.deps,
    assignees: task.assignees,
    due: task.due
  };
  
  // Remove undefined fields
  Object.keys(frontMatter).forEach(key => {
    if (frontMatter[key as keyof TaskFrontMatter] === undefined) {
      delete frontMatter[key as keyof TaskFrontMatter];
    }
  });
  
  // Create markdown content
  const content = matter.stringify(task.body || '', frontMatter);
  
  // Write file
  await fs.writeFile(filePath, content, 'utf8');
}

/**
 * Read existing task files from directory
 */
export async function readTaskFiles(dir: string): Promise<TaskFile[]> {
  try {
    const files = await fs.readdir(dir);
    const taskFiles: TaskFile[] = [];
    
    for (const file of files) {
      if (!file.endsWith('.md')) continue;
      
      const filePath = path.join(dir, file);
      const content = await fs.readFile(filePath, 'utf8');
      const { data, content: body } = matter(content);
      
      // Convert front matter to TaskFile
      const taskFile: TaskFile = {
        id: data.id,
        title: data.title,
        status: data.status || 'todo',
        priority: data.priority,
        labels: data.labels,
        description: data.description,
        sourcePrd: data.sourcePrd,
        sourceAnchor: data.sourceAnchor,
        createdAt: data.createdAt,
        contentHash: data.contentHash,
        metaHash: data.metaHash,
        schema: data.schema || 'v0',
        deps: data.deps,
        assignees: data.assignees,
        due: data.due,
        body,
        filePath
      };
      
      taskFiles.push(taskFile);
    }
    
    return taskFiles;
  } catch (error) {
    // Directory doesn't exist yet
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Create a new task file with generated IDs and hashes
 */
export function createTaskFile(
  candidate: TaskCandidate & { 
    id: string; 
    description?: string;
    priority?: Priority;
    labels?: string[];
  },
  prdPath: string
): TaskFile {
  const now = new Date().toISOString();
  
  const contentHash = generateContentHash({
    title: candidate.title,
    description: candidate.description,
    body: candidate.body
  });
  
  const metaHash = generateMetaHash({
    priority: candidate.priority,
    status: candidate.isChecked ? 'done' : 'todo',
    labels: candidate.labels
  });
  
  return {
    id: candidate.id,
    title: candidate.title,
    status: candidate.isChecked ? 'done' : 'todo',
    priority: candidate.priority,
    labels: candidate.labels,
    description: candidate.description,
    sourcePrd: prdPath,
    sourceAnchor: candidate.sourceAnchor,
    createdAt: now,
    contentHash,
    metaHash,
    schema: 'v0',
    body: candidate.body,
    filePath: '' // Will be set when writing
  };
}