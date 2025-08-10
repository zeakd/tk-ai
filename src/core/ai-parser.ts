import type { TaskCandidate, Priority } from '../types/index.js';
import { $ } from 'execa';

/**
 * AI-based PRD parser using Claude Code CLI
 * Uses streaming with async iteration (execa best practice)
 */

/**
 * Build the prompt for task extraction
 */
function buildPrompt(prdContent: string, numTasks: number): string {
  const taskInstruction = numTasks > 0 
    ? `Extract approximately ${numTasks} tasks from PRD` 
    : `Extract an appropriate number of tasks (typically 10-20 for most PRDs) based on complexity`;
    
  return `CRITICAL: You are in JSON-only mode. DO NOT use tools like TodoWrite, Task, or any others. Respond with PURE JSON only.

${taskInstruction}. Output MUST be valid JSON array starting with [ and ending with ].

PRD:
${prdContent}

JSON FORMAT (copy exactly):
[{"title":"Task title","description":"Brief desc","body":"Implementation details","priority":3,"testStrategy":"Testing approach","isChecked":false,"deps":[]}]

RULES:
- JSON array only, no markdown, no explanations
- Use PRD language (Korean→Korean, English→English)  
- Focus on core functionality first, then nice-to-have features
- Create atomic tasks with single responsibilities
- Logical ordering with proper dependencies
- Implementation details in body
- Test strategy required
- Priority: 1-5 (5=critical core features, 1=nice-to-have)

START JSON RESPONSE:`;
}

/**
 * Extract tasks using AI (Claude Code CLI with streaming)
 */
export async function extractTasksWithAI(
  prdContent: string,
  options?: {
    numTasks?: number;
    useMCP?: boolean;
    onProgress?: (message: string) => void;
  }
): Promise<TaskCandidate[]> {
  const { numTasks = 0, onProgress } = options || {};
  
  try {
    const prompt = buildPrompt(prdContent, numTasks);
    
    // Log the command for manual testing
    const escapedPrompt = prompt.replace(/"/g, '\\"').replace(/\n/g, '\\n');
    const manualCommand = `claude -p "${escapedPrompt}" --verbose --output-format=stream-json --allowedTools ""`;
    
    console.log('\n=== Manual Command (copy to test) ===');
    console.log(manualCommand);
    console.log('=====================================\n');

    // Use execa $ with proper options - disable all tools to prevent tool usage
    const childProcess = $({
      timeout: 300000, // 5 minutes timeout for complex PRD analysis
      lines: true, // Process output line by line
      buffer: false // Don't buffer, stream instead
    })`claude -p ${prompt} --verbose --output-format=stream-json --allowedTools ""`;
    

    // console.log('childProcess:', childProcess);
    
    let buffer = '';
    let result = '';
    let hasStarted = false;
    
    // Use async iteration on stdout (execa best practice)
    for await (const line of childProcess) {
      console.log('line:', line);
      // Each line is automatically a string
      buffer += line + '\n';
      
      // Process complete JSON lines
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      
      for (const jsonLine of lines) {
        if (!jsonLine.trim()) continue;
        
        try {
          const message = JSON.parse(jsonLine);
          
          // Handle different message types
          if (message.type === 'text' && message.text) {
            if (!hasStarted) {
              hasStarted = true;
              onProgress?.('🤖 AI is analyzing PRD...');
            }
            result += message.text;
          } else if (message.type === 'result') {
            // Final result message
            if (message.result) {
              result = message.result;
            }
          } else if (message.type === 'error') {
            throw new Error(`Claude Code error: ${message.error || 'Unknown error'}`);
          }
        } catch {
          // Only log if it's not a JSON parsing error
          if (jsonLine.includes('error') || jsonLine.includes('Error')) {
            console.error('Stream error:', jsonLine);
          }
        }
      }
    }
    
    // Parse the accumulated result
    const aiTasks = parseAIResponse(result);
    
    // Convert to TaskCandidate format
    return aiTasks.map((task) => ({
      title: task.title,
      description: task.description,
      body: task.body,
      priority: task.priority as Priority,
      testStrategy: task.testStrategy,
      isChecked: task.isChecked || false,
      deps: task.deps
    }));
    
  } catch (error) {
    // Check if it's a timeout error
    if (error instanceof Error && error.message.includes('timed out')) {
      throw new Error('Claude Code CLI timed out after 5 minutes');
    }
    throw new Error(`Failed to extract tasks: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse AI response and extract JSON
 */
function parseAIResponse(response: string): AITask[] {
  try {
    // Try to parse the response as JSON directly
    let tasks: unknown[];
    
    try {
      // Direct JSON parse
      tasks = JSON.parse(response);
    } catch {
      // Try to remove markdown code blocks first
      let cleanedResponse = response;
      
      // Remove ```json and ``` markers
      if (response.includes('```json')) {
        cleanedResponse = response.replace(/```json\s*/g, '').replace(/```/g, '');
      } else if (response.includes('```')) {
        cleanedResponse = response.replace(/```\s*/g, '');
      }
      
      // Try to extract JSON array from the cleaned text
      const jsonMatch = cleanedResponse.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        throw new Error('No JSON array found in response');
      }
      tasks = JSON.parse(jsonMatch[0]);
    }
    
    // Validate structure
    if (!Array.isArray(tasks)) {
      throw new Error('Response is not an array');
    }
    
    return tasks.map(validateAITask);
    
  } catch (error) {
    console.error('Failed to parse AI response:', error);
    console.error('Raw response:', response.substring(0, 500));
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
    body: String(t.body || ''),
    priority: Math.min(5, Math.max(1, Number(t.priority) || 3)),
    testStrategy: t.testStrategy ? String(t.testStrategy) : undefined,
    isChecked: Boolean(t.isChecked),
    deps: Array.isArray(t.deps) ? t.deps.map(String) : undefined
  };
}


/**
 * AI task structure
 */
interface AITask {
  title: string;
  description: string;
  body: string;
  priority: number;
  testStrategy?: string;
  isChecked: boolean;
  deps?: string[];
}

/**
 * AI tasks are just TaskCandidates
 */
export type AITaskCandidate = TaskCandidate;