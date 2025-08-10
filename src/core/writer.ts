import { promises as fs } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type { TaskFile, TaskFrontMatter, TaskCandidate } from '../types/index.js';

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
    description: task.description,
    status: task.status || 'todo',
    priority: task.priority
  };
  
  // Add optional fields
  if (task.deps && task.deps.length > 0) {
    frontMatter.deps = task.deps;
  }
  if (task.testStrategy) {
    frontMatter.testStrategy = task.testStrategy;
  }
  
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
        description: data.description || '',
        status: data.status || 'todo',
        priority: data.priority || 3,
        deps: data.deps,
        testStrategy: data.testStrategy,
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
 * Create a new task file
 */
export function createTaskFile(
  candidate: TaskCandidate & { id: string }
): TaskFile {
  return {
    id: candidate.id,
    title: candidate.title,
    description: candidate.description,
    status: candidate.isChecked ? 'done' : 'todo',
    priority: candidate.priority,
    deps: candidate.deps,
    testStrategy: candidate.testStrategy,
    body: candidate.body,
    filePath: '' // Will be set when writing
  };
}