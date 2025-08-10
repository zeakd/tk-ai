import { promises as fs } from 'node:fs';
import chalk from 'chalk';
import { extractTasksWithAI, type AITaskCandidate } from '../core/ai-parser.js';
import { matchExistingTasks, mergeTaskData } from '../core/matcher.js';
import { readTaskFiles, writeTaskFile, createTaskFile } from '../core/writer.js';
import { getNextId } from '../utils/id-generator.js';
import type { MakeTasksOptions } from '../types/index.js';

/**
 * Execute make-tasks command
 */
export async function makeTasks(
  prdPath: string,
  options: MakeTasksOptions
): Promise<void> {
  const { outDir, dryRun, updateMode, includeDone, numTasks } = options;
  
  console.log(chalk.blue('📖 Reading PRD...'));
  
  // Read PRD content
  const prdContent = await fs.readFile(prdPath, 'utf8');
  
  console.log(chalk.blue('🤖 Extracting tasks with AI...'));
  
  // Extract tasks using AI with progress callback
  const candidates = await extractTasksWithAI(prdContent, {
    numTasks, // Use user-specified number or 0 for auto-determine
    useMCP: true,
    onProgress: (message) => {
      console.log(chalk.gray(`  ${message}`));
    }
  }) as AITaskCandidate[];
  
  console.log(chalk.green(`✓ Found ${candidates.length} tasks in PRD`));
  
  // Read existing task files
  console.log(chalk.blue('📁 Reading existing tasks...'));
  const existingFiles = await readTaskFiles(outDir);
  console.log(chalk.gray(`  Found ${existingFiles.length} existing task files`));
  
  // Match candidates with existing tasks
  const matchResult = matchExistingTasks(
    candidates,
    existingFiles,
    { updateMode, includeDone }
  );
  
  // Report matching results
  console.log(chalk.blue('\n📊 Matching results:'));
  console.log(chalk.gray(`  New tasks: ${matchResult.new.length}`));
  console.log(chalk.gray(`  Updated tasks: ${matchResult.matched.length}`));
  console.log(chalk.gray(`  Skipped tasks: ${matchResult.skipped.length}`));
  
  if (dryRun) {
    console.log(chalk.yellow('\n🔍 Dry run mode - no files will be written'));
    
    // Show what would be created
    if (matchResult.new.length > 0) {
      console.log(chalk.blue('\nWould create:'));
      matchResult.new.forEach(task => {
        console.log(chalk.green(`  + ${task.title}`));
      });
    }
    
    // Show what would be updated
    if (matchResult.matched.length > 0) {
      console.log(chalk.blue('\nWould update:'));
      matchResult.matched.forEach(({ candidate, existing }) => {
        console.log(chalk.yellow(`  ~ ${candidate.title} (id: ${existing.id})`));
      });
    }
    
    return;
  }
  
  // Get next available ID for new tasks
  const allIds = existingFiles.map(f => ({ id: f.id }));
  let nextId = getNextId(allIds);
  
  // Process new tasks
  console.log(chalk.blue('\n✍️  Writing tasks...'));
  let created = 0;
  let updated = 0;
  
  for (const candidate of matchResult.new) {
    const taskFile = createTaskFile({
      ...candidate,
      id: nextId
    });
    
    await writeTaskFile(taskFile, outDir);
    console.log(chalk.green(`  ✓ Created: ${taskFile.id}--${taskFile.title}`));
    created++;
    
    // Increment ID for next task
    nextId = String(parseInt(nextId) + 1);
  }
  
  // Process updated tasks
  for (const { candidate, existing, action } of matchResult.matched) {
    if (action === 'update') {
      const merged = mergeTaskData(candidate, existing, updateMode);
      await writeTaskFile(merged, outDir);
      console.log(chalk.yellow(`  ✓ Updated: ${merged.id}--${merged.title}`));
      updated++;
    }
  }
  
  // Summary
  console.log(chalk.green(`\n✨ Done!`));
  console.log(chalk.gray(`  Created: ${created} tasks`));
  console.log(chalk.gray(`  Updated: ${updated} tasks`));
  console.log(chalk.gray(`  Total: ${existingFiles.length + created} tasks`));
}