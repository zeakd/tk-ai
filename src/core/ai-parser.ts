import type { TaskCandidate } from '../types/index.js';

/**
 * AI-based PRD parser
 * Uses Claude Code CLI to extract tasks from any PRD format
 */

/**
 * System prompt for AI task extraction
 */
const EXTRACT_TASKS_SYSTEM_PROMPT = `You are a PRD analyzer that extracts actionable tasks from product requirement documents.

IMPORTANT: You must respond with ONLY a valid JSON array, no markdown, no explanation.

Extract tasks from the PRD and return them as a JSON array with this exact structure:
[
  {
    "title": "Clear, actionable task title (imperative mood, max 80 chars)",
    "description": "1-2 sentence description of what needs to be done",
    "priority": 1-5 (5 is highest, based on importance in PRD),
    "labels": ["relevant", "tags"],
    "sourceSection": "Section name where this was found",
    "isChecked": false (true if marked as done in PRD)
  }
]

Guidelines:
- Extract concrete, actionable tasks (not general statements)
- Use imperative mood for titles ("Implement", "Create", "Add", not "Implementation of")
- Set priority based on: keywords like "critical", "must have", "optional"
- Add relevant labels based on technical domain (auth, api, frontend, backend, etc.)
- If a task is marked as done/completed in PRD, set isChecked to true
- Group related items but keep tasks atomic and specific

Example output:
[
  {
    "title": "Implement OAuth 2.0 login flow",
    "description": "Create login functionality using OAuth 2.0 with Google and GitHub providers.",
    "priority": 5,
    "labels": ["auth", "backend", "security"],
    "sourceSection": "Authentication",
    "isChecked": false
  }
]`;

/**
 * Extract tasks using AI (Claude Code CLI)
 */
export async function extractTasksWithAI(
  prdContent: string,
  options?: {
    maxTasks?: number;
    useMCP?: boolean;
  }
): Promise<TaskCandidate[]> {
  const { maxTasks = 50, useMCP = true } = options || {};
  
  try {
    // Import dynamically to avoid issues if not installed
    const { execa } = await import('execa');
    
    // Build the user prompt
    const userPrompt = `Extract tasks from this PRD (maximum ${maxTasks} tasks):

${prdContent}

${useMCP ? 'Feel free to use MCP tools to search the codebase for context if needed.' : ''}

Remember: Return ONLY a JSON array, no other text.`;

    // Call Claude Code CLI
    const { stdout } = await execa('claude', ['code'], {
      input: `${EXTRACT_TASKS_SYSTEM_PROMPT}\n\n${userPrompt}`,
      timeout: 30000, // 30 second timeout
    });
    
    // Parse AI response
    const aiTasks = parseAIResponse(stdout);
    
    // Convert to TaskCandidate format
    return aiTasks.map((task, index) => ({
      title: task.title,
      description: task.description,
      priority: task.priority,
      labels: task.labels,
      sourceAnchor: `${slugify(task.sourceSection)}#ai-${index + 1}`,
      body: formatTaskBody(task),
      isChecked: task.isChecked || false,
      lineStart: -1, // AI-generated tasks don't have line numbers
      lineEnd: -1
    }));
    
  } catch (error) {
    console.error('AI extraction failed:', error);
    throw new Error(`Failed to extract tasks: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse AI response and extract JSON
 */
function parseAIResponse(response: string): AITask[] {
  try {
    // Try to extract JSON from the response
    // AI might wrap it in markdown or add explanation
    const jsonMatch = response.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error('No JSON array found in response');
    }
    
    const tasks = JSON.parse(jsonMatch[0]);
    
    // Validate structure
    if (!Array.isArray(tasks)) {
      throw new Error('Response is not an array');
    }
    
    return tasks.map(validateAITask);
    
  } catch (error) {
    console.error('Failed to parse AI response:', error);
    throw error;
  }
}

/**
 * Validate and clean AI task
 */
function validateAITask(task: unknown): AITask {
  const t = task as Record<string, unknown>;
  return {
    title: String(t.title || 'Untitled task').substring(0, 80),
    description: String(t.description || ''),
    priority: Math.min(5, Math.max(1, Number(t.priority) || 3)),
    labels: Array.isArray(t.labels) ? t.labels.map(String) : [],
    sourceSection: String(t.sourceSection || 'General'),
    isChecked: Boolean(t.isChecked)
  };
}

/**
 * Format task body for markdown file
 */
function formatTaskBody(task: AITask): string {
  const lines = [
    `> Source: ${task.sourceSection}`,
    `> ${task.description}`
  ];
  
  if (task.labels.length > 0) {
    lines.push(`> Labels: ${task.labels.join(', ')}`);
  }
  
  return lines.join('\n');
}

/**
 * Convert string to slug
 */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .substring(0, 50);
}

/**
 * AI task structure
 */
interface AITask {
  title: string;
  description: string;
  priority: number;
  labels: string[];
  sourceSection: string;
  isChecked: boolean;
}

/**
 * Extended TaskCandidate with AI-specific fields
 */
export interface AITaskCandidate extends TaskCandidate {
  description?: string;
  priority?: number;
  labels?: string[];
}