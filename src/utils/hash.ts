import { createHash } from 'node:crypto';
import type { TaskStatus } from '../types/index.js';

/**
 * Generate a short hash (8 chars) from input string
 */
export function shortHash(input: string): string {
  return createHash('sha1')
    .update(input, 'utf8')
    .digest('hex')
    .substring(0, 8);
}

/**
 * Generate content hash from task content
 * Combines: title + description + body
 */
export function generateContentHash(task: {
  title?: string;
  description?: string;
  body?: string;
}): string {
  const content = [
    task.title || '',
    task.description || '',
    task.body || ''
  ].join('|');
  
  return shortHash(content);
}

/**
 * Generate meta hash from task metadata
 * Combines: priority + status + labels + deps + assignees + due
 */
export function generateMetaHash(meta: {
  priority?: number;
  status?: TaskStatus;
  labels?: string[];
  deps?: string[];
  assignees?: string[];
  due?: string;
}): string {
  const metaContent = [
    meta.priority?.toString() || '',
    meta.status || '',
    meta.labels?.join(',') || '',
    meta.deps?.join(',') || '',
    meta.assignees?.join(',') || '',
    meta.due || ''
  ].join('|');
  
  return shortHash(metaContent);
}

/**
 * Generate hash for entire file content
 */
export function generateFileHash(content: string): string {
  return shortHash(content);
}

/**
 * Compare two hashes
 */
export function hashesEqual(hash1: string, hash2: string): boolean {
  return hash1 === hash2;
}

/**
 * Generate combined hash from multiple inputs
 */
export function combinedHash(...inputs: string[]): string {
  return shortHash(inputs.join('|'));
}