#!/usr/bin/env node
import meow from 'meow';
import chalk from 'chalk';
import { makeTasks } from '../commands/make-tasks.js';

const cli = meow(`
  ${chalk.bold('Usage')}
    $ tk-ai <command> [options]

  ${chalk.bold('Commands')}
    make-tasks <prd-file>    Extract tasks from PRD document
    list-tasks               List all tasks with status
    validate-tasks           Validate task files
    correct-tasks            AI-powered task corrections

  ${chalk.bold('Options for make-tasks')}
    --out-dir, -o           Output directory for task files (default: ./tasks)
    --dry-run, -d           Preview changes without writing files
    --update-mode, -u       Update mode: merge or overwrite (default: merge)
    --include-done          Include done/canceled tasks in updates
    --help, -h              Show help
    --version, -v           Show version

  ${chalk.bold('Examples')}
    $ tk-ai make-tasks PRD.md
    $ tk-ai make-tasks PRD.md --out-dir ./my-tasks
    $ tk-ai make-tasks PRD.md --dry-run
    $ tk-ai make-tasks PRD.md --update-mode overwrite
`, {
  importMeta: import.meta,
  flags: {
    outDir: {
      type: 'string',
      shortFlag: 'o',
      default: './tasks'
    },
    dryRun: {
      type: 'boolean',
      shortFlag: 'd',
      default: false
    },
    updateMode: {
      type: 'string',
      shortFlag: 'u',
      default: 'merge',
      choices: ['merge', 'overwrite']
    },
    includeDone: {
      type: 'boolean',
      default: false
    },
    help: {
      type: 'boolean',
      shortFlag: 'h',
      default: false
    },
    version: {
      type: 'boolean',
      shortFlag: 'v',
      default: false
    }
  }
});

async function main() {
  const [command, ...args] = cli.input;

  if (!command) {
    cli.showHelp();
    process.exit(0);
  }

  try {
    switch (command) {
      case 'make-tasks': {
        const prdPath = args[0];
        if (!prdPath) {
          console.error(chalk.red('Error: PRD file path is required'));
          console.error(chalk.gray('Usage: tk-ai make-tasks <prd-file>'));
          process.exit(1);
        }

        await makeTasks(prdPath, {
          outDir: cli.flags.outDir as string,
          dryRun: cli.flags.dryRun,
          updateMode: cli.flags.updateMode as 'merge' | 'overwrite',
          includeDone: cli.flags.includeDone
        });
        break;
      }

      case 'list-tasks': {
        console.log(chalk.yellow('list-tasks command not yet implemented'));
        break;
      }

      case 'validate-tasks': {
        console.log(chalk.yellow('validate-tasks command not yet implemented'));
        break;
      }

      case 'correct-tasks': {
        console.log(chalk.yellow('correct-tasks command not yet implemented'));
        break;
      }

      default:
        console.error(chalk.red(`Unknown command: ${command}`));
        cli.showHelp();
        process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red('Error:'), error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

main().catch(error => {
  console.error(chalk.red('Fatal error:'), error);
  process.exit(1);
});