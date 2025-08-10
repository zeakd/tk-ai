import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractTasksWithAI } from './ai-parser.js';
import { EventEmitter } from 'node:events';

// Mock execa
vi.mock('execa', () => ({
  $: vi.fn()
}));

// Helper to create mock child process
interface MockChildProcess extends EventEmitter {
  stdout: EventEmitter;
  stderr: EventEmitter;
  kill: ReturnType<typeof vi.fn>;
  [Symbol.asyncIterator](): AsyncIterator<string>;
}

function createMockChildProcess() {
  const mockProcess = new EventEmitter() as MockChildProcess;
  mockProcess.stdout = new EventEmitter();
  mockProcess.stderr = new EventEmitter();
  mockProcess.kill = vi.fn();
  return mockProcess;
}

describe('AI Parser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('AI가 자유 형식 PRD에서 태스크 추출', async () => {
    const { $ } = await import('execa');
    const mock$ = vi.mocked($);
    const mockProcess = createMockChildProcess();
    mock$.mockReturnValueOnce(mockProcess as AsyncIterable<string>);
    
    // Start the async extraction
    const prd = `
# Product Requirements

우리는 사용자가 쉽게 로그인하고 자신의 정보를 관리할 수 있는 
시스템이 필요합니다. 

인증은 매우 중요하므로 보안에 신경써야 합니다.
사용자는 대시보드에서 자신의 활동을 볼 수 있어야 합니다.
`;

    const extractPromise = extractTasksWithAI(prd);
    
    // Simulate streaming response
    setTimeout(() => {
      // Simulate streaming JSON messages
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'text',
        text: '['
      }) + '\n');
      
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'text',
        text: JSON.stringify({
          title: "Implement user authentication system",
          description: "Build a complete authentication system with login, signup, and password reset.",
          priority: 5,
          labels: ["auth", "backend", "security"],
          sourceSection: "Authentication Requirements",
          isChecked: false
        })
      }) + '\n');
      
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'text',
        text: ','
      }) + '\n');
      
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'text',
        text: JSON.stringify({
          title: "Create user dashboard",
          description: "Design and implement a dashboard showing user statistics and recent activities.",
          priority: 3,
          labels: ["frontend", "ui"],
          sourceSection: "User Interface",
          isChecked: false
        })
      }) + '\n');
      
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'text',
        text: ']'
      }) + '\n');
      
      // Emit close event
      mockProcess.emit('close', 0);
    }, 10);
    
    const tasks = await extractPromise;
    
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({
      title: "Implement user authentication system",
      priority: 5,
      labels: ["auth", "backend", "security"]
    });
    expect(tasks[1]).toMatchObject({
      title: "Create user dashboard",
      priority: 3,
      labels: ["frontend", "ui"]
    });
  });

  it('AI 응답에 마크다운이 포함되어도 JSON 추출', async () => {
    const { $ } = await import('execa');
    const mock$ = vi.mocked($);
    const mockProcess = createMockChildProcess();
    mock$.mockReturnValueOnce(mockProcess as AsyncIterable<string>);
    
    const prd = "Setup continuous integration";
    const extractPromise = extractTasksWithAI(prd);
    
    setTimeout(() => {
      // Send result with markdown wrapped JSON
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'result',
        result: `Here are the tasks:\n\`\`\`json\n[\n  {\n    "title": "Setup CI/CD pipeline",\n    "description": "Configure GitHub Actions for automated testing and deployment.",\n    "priority": 4,\n    "labels": ["devops", "ci"],\n    "sourceSection": "Infrastructure",\n    "isChecked": false\n  }\n]\n\`\`\`\n`
      }) + '\n');
      
      mockProcess.emit('close', 0);
    }, 10);
    
    const tasks = await extractPromise;
    
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe("Setup CI/CD pipeline");
  });

  it('AI 실패 시 에러 발생', async () => {
    const { $ } = await import('execa');
    const mock$ = vi.mocked($);
    const mockProcess = createMockChildProcess();
    mock$.mockReturnValueOnce(mockProcess as AsyncIterable<string>);
    
    const prd = `
## Tasks
- [ ] Implement login
- [ ] Add signup flow
`;

    const extractPromise = extractTasksWithAI(prd);
    
    setTimeout(() => {
      // Simulate error
      mockProcess.emit('error', new Error('Claude Code CLI not found'));
    }, 10);
    
    // 에러가 발생해야 함
    await expect(extractPromise).rejects.toThrow('Failed to spawn Claude Code CLI');
  });

  it('AI가 priority를 적절히 설정', async () => {
    const { $ } = await import('execa');
    const mock$ = vi.mocked($);
    const mockProcess = createMockChildProcess();
    mock$.mockReturnValueOnce(mockProcess as AsyncIterable<string>);
    
    const prd = `
Critical: Fix security vulnerability
Nice to have: Update colors
`;

    const extractPromise = extractTasksWithAI(prd);
    
    setTimeout(() => {
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'result',
        result: JSON.stringify([
          {
            title: "Fix critical security vulnerability",
            description: "Patch XSS vulnerability in user input.",
            priority: 5,
            labels: ["security", "critical"],
            sourceSection: "Security",
            isChecked: false
          },
          {
            title: "Update color scheme",
            description: "Change button colors to match brand.",
            priority: 1,
            labels: ["ui", "cosmetic"],
            sourceSection: "UI Polish",
            isChecked: false
          }
        ])
      }) + '\n');
      
      mockProcess.emit('close', 0);
    }, 10);
    
    const tasks = await extractPromise;
    
    expect(tasks[0].priority).toBe(5); // Critical
    expect(tasks[1].priority).toBe(1); // Nice to have
  });

  it('AI가 완료된 태스크 인식', async () => {
    const { $ } = await import('execa');
    const mock$ = vi.mocked($);
    const mockProcess = createMockChildProcess();
    mock$.mockReturnValueOnce(mockProcess as AsyncIterable<string>);
    
    const prd = `
Completed:
- Project setup (DONE)

Todo:
- Authentication
`;

    const extractPromise = extractTasksWithAI(prd);
    
    setTimeout(() => {
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'result',
        result: JSON.stringify([
          {
            title: "Setup project structure",
            description: "Initialize project with TypeScript and ESLint.",
            priority: 5,
            labels: ["setup"],
            sourceSection: "Completed",
            isChecked: true
          },
          {
            title: "Implement authentication",
            description: "Add user login functionality.",
            priority: 4,
            labels: ["auth"],
            sourceSection: "Todo",
            isChecked: false
          }
        ])
      }) + '\n');
      
      mockProcess.emit('close', 0);
    }, 10);
    
    const tasks = await extractPromise;
    
    expect(tasks[0].isChecked).toBe(true);
    expect(tasks[1].isChecked).toBe(false);
  });

  it('스트리밍 진행 콜백 호출', async () => {
    const { $ } = await import('execa');
    const mock$ = vi.mocked($);
    const mockProcess = createMockChildProcess();
    mock$.mockReturnValueOnce(mockProcess as AsyncIterable<string>);
    
    const onProgress = vi.fn();
    const prd = "Create a simple task";
    
    const extractPromise = extractTasksWithAI(prd, { onProgress });
    
    setTimeout(() => {
      // Start streaming
      mockProcess.stdout.emit('data', JSON.stringify({
        type: 'text',
        text: '[{"title": "Simple task", "description": "A task", "priority": 3, "labels": [], "sourceSection": "Main", "isChecked": false}]'
      }) + '\n');
      
      mockProcess.emit('close', 0);
    }, 10);
    
    await extractPromise;
    
    expect(onProgress).toHaveBeenCalledWith('🤖 AI is analyzing PRD...');
  });
});