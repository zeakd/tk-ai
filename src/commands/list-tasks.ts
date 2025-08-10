import chalk from 'chalk';
import { readTaskFiles } from '../core/writer.js';
import type { ListTasksOptions, TaskStatus } from '../types/index.js';

/**
 * Status color mapping
 */
const STATUS_COLORS: Record<TaskStatus, (str: string) => string> = {
  'todo': chalk.gray,
  'in-progress': chalk.blue,
  'review': chalk.yellow,
  'done': chalk.green,
  'blocked': chalk.red,
  'canceled': chalk.dim
};

/**
 * Priority indicators
 */
const PRIORITY_INDICATORS = {
  1: '🟢',  // Low
  2: '🟡',  // Medium-Low  
  3: '🟠',  // Medium
  4: '🔴',  // High
  5: '🔥'   // Critical
};

/**
 * Execute list-tasks command
 */
export async function listTasks(
  dir: string,
  options: ListTasksOptions
): Promise<void> {
  const { filter } = options;
  
  console.log(chalk.blue('📁 Reading task files...'));
  
  // Read all task files
  const taskFiles = await readTaskFiles(dir);
  
  if (taskFiles.length === 0) {
    console.log(chalk.yellow('No task files found. Run "tk-ai make-tasks <prd-file>" first.'));
    return;
  }
  
  // Filter tasks if filter is provided
  let filteredTasks = taskFiles;
  if (filter) {
    const filterLower = filter.toLowerCase();
    filteredTasks = taskFiles.filter(task => {
      // Filter by status
      if (task.status === filter) return true;
      
      // Filter by title/description content
      if (task.title.toLowerCase().includes(filterLower)) return true;
      if (task.description.toLowerCase().includes(filterLower)) return true;
      
      return false;
    });
  }
  
  // Sort tasks by ID (numeric)
  filteredTasks.sort((a, b) => parseInt(a.id) - parseInt(b.id));
  
  // Group by status for better overview
  const tasksByStatus = filteredTasks.reduce((groups, task) => {
    const status = task.status;
    if (!groups[status]) groups[status] = [];
    groups[status].push(task);
    return groups;
  }, {} as Record<TaskStatus, typeof filteredTasks>);
  
  // Display header
  console.log(chalk.bold(`\n📋 Tasks Overview (${filteredTasks.length}/${taskFiles.length} tasks)`));
  if (filter) {
    console.log(chalk.gray(`   Filtered by: ${filter}`));
  }
  
  // Display summary by status
  console.log(chalk.blue('\n📊 Status Summary:'));
  const statusOrder: TaskStatus[] = ['todo', 'in-progress', 'review', 'blocked', 'done', 'canceled'];
  
  statusOrder.forEach(status => {
    const count = tasksByStatus[status]?.length || 0;
    if (count > 0) {
      const colorFn = STATUS_COLORS[status];
      console.log(chalk.gray(`   ${colorFn(status.padEnd(12))}: ${count} tasks`));
    }
  });
  
  // Display detailed task list
  console.log(chalk.blue('\n📝 Task Details:'));
  
  statusOrder.forEach(status => {
    const tasks = tasksByStatus[status];
    if (!tasks || tasks.length === 0) return;
    
    const colorFn = STATUS_COLORS[status];
    console.log(chalk.bold(`\n${colorFn(`■ ${status.toUpperCase()}`)} (${tasks.length})`));
    
    tasks.forEach(task => {
      const priority = PRIORITY_INDICATORS[task.priority] || '⚪';
      const deps = task.deps && task.deps.length > 0 
        ? chalk.dim(` [deps: ${task.deps.join(', ')}]`)
        : '';
      
      console.log(chalk.gray(`   ${task.id.padStart(3)} ${priority} ${task.title}${deps}`));
      
      if (task.description) {
        console.log(chalk.dim(`       ${task.description}`));
      }
      
      if (task.testStrategy && status !== 'done' && status !== 'canceled') {
        console.log(chalk.dim(`       🧪 ${task.testStrategy}`));
      }
    });
  });
  
  // Show dependency information if any tasks have dependencies
  const tasksWithDeps = filteredTasks.filter(task => task.deps && task.deps.length > 0);
  if (tasksWithDeps.length > 0) {
    console.log(chalk.blue('\n🔗 Dependencies:'));
    tasksWithDeps.forEach(task => {
      const colorFn = STATUS_COLORS[task.status];
      console.log(chalk.gray(`   ${task.id}: ${colorFn(task.title)}`));
      task.deps?.forEach(dep => {
        const depTask = taskFiles.find(t => t.id === dep);
        if (depTask) {
          const depColorFn = STATUS_COLORS[depTask.status];
          console.log(chalk.dim(`     → ${dep}: ${depColorFn(depTask.title)}`));
        } else {
          console.log(chalk.dim(`     → ${dep}: ${chalk.red('(not found)')}`));
        }
      });
    });
  }
  
  // Show completion progress
  const doneCount = tasksByStatus['done']?.length || 0;
  const canceledCount = tasksByStatus['canceled']?.length || 0;
  const totalCount = filteredTasks.length;
  const completionRate = totalCount > 0 ? ((doneCount + canceledCount) / totalCount * 100).toFixed(1) : '0.0';
  
  console.log(chalk.blue('\n📈 Progress:'));
  console.log(chalk.gray(`   Completion: ${completionRate}% (${doneCount + canceledCount}/${totalCount})`));
  console.log(chalk.gray(`   Done: ${doneCount}, Canceled: ${canceledCount}, Active: ${totalCount - doneCount - canceledCount}`));
}

/**
 * Get task statistics
 */
export interface TaskStats {
  total: number;
  byStatus: Record<TaskStatus, number>;
  completionRate: number;
  tasksWithDeps: number;
}

export function getTaskStats(taskFiles: Array<{ status: TaskStatus; deps?: string[] }>): TaskStats {
  const byStatus: Record<TaskStatus, number> = {
    'todo': 0,
    'in-progress': 0,
    'review': 0,
    'done': 0,
    'blocked': 0,
    'canceled': 0
  };
  
  let tasksWithDeps = 0;
  
  taskFiles.forEach(task => {
    byStatus[task.status] = (byStatus[task.status] || 0) + 1;
    if (task.deps && task.deps.length > 0) {
      tasksWithDeps++;
    }
  });
  
  const total = taskFiles.length;
  const completed = byStatus['done'] + byStatus['canceled'];
  const completionRate = total > 0 ? (completed / total * 100) : 0;
  
  return {
    total,
    byStatus,
    completionRate,
    tasksWithDeps
  };
}