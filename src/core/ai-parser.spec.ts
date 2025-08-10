import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractTasksWithAI } from './ai-parser.js';

// Mock execa
vi.mock('execa', () => ({
  execa: vi.fn()
}));

describe('AI Parser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('AI가 자유 형식 PRD에서 태스크 추출', async () => {
    const { execa } = await import('execa');
    const mockExeca = vi.mocked(execa);
    
    // Mock AI response
    mockExeca.mockResolvedValueOnce({
      stdout: JSON.stringify([
        {
          title: "Implement user authentication system",
          description: "Build a complete authentication system with login, signup, and password reset.",
          priority: 5,
          labels: ["auth", "backend", "security"],
          sourceSection: "Authentication Requirements",
          isChecked: false
        },
        {
          title: "Create user dashboard",
          description: "Design and implement a dashboard showing user statistics and recent activities.",
          priority: 3,
          labels: ["frontend", "ui"],
          sourceSection: "User Interface",
          isChecked: false
        }
      ]),
      stderr: '',
      exitCode: 0
    } as any);
    
    const prd = `
# Product Requirements

우리는 사용자가 쉽게 로그인하고 자신의 정보를 관리할 수 있는 
시스템이 필요합니다. 

인증은 매우 중요하므로 보안에 신경써야 합니다.
사용자는 대시보드에서 자신의 활동을 볼 수 있어야 합니다.
`;

    const tasks = await extractTasksWithAI(prd);
    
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
    const { execa } = await import('execa');
    const mockExeca = vi.mocked(execa);
    
    // AI가 설명과 함께 응답하는 경우
    mockExeca.mockResolvedValueOnce({
      stdout: `Here are the extracted tasks:

\`\`\`json
[
  {
    "title": "Setup CI/CD pipeline",
    "description": "Configure GitHub Actions for automated testing and deployment.",
    "priority": 4,
    "labels": ["devops", "ci"],
    "sourceSection": "Infrastructure",
    "isChecked": false
  }
]
\`\`\`

These tasks were extracted from the infrastructure section.`,
      stderr: '',
      exitCode: 0
    } as any);
    
    const prd = "Setup continuous integration";
    const tasks = await extractTasksWithAI(prd);
    
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe("Setup CI/CD pipeline");
  });

  it('AI 실패 시 에러 발생', async () => {
    const { execa } = await import('execa');
    const mockExeca = vi.mocked(execa);
    
    // AI 호출 실패
    mockExeca.mockRejectedValueOnce(new Error('Claude Code CLI not found'));
    
    const prd = `
## Tasks
- [ ] Implement login
- [ ] Add signup flow
`;

    // 에러가 발생해야 함
    await expect(extractTasksWithAI(prd)).rejects.toThrow('Failed to extract tasks');
  });

  it('AI가 priority를 적절히 설정', async () => {
    const { execa } = await import('execa');
    const mockExeca = vi.mocked(execa);
    
    mockExeca.mockResolvedValueOnce({
      stdout: JSON.stringify([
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
      ]),
      stderr: '',
      exitCode: 0
    } as any);
    
    const prd = `
Critical: Fix security vulnerability
Nice to have: Update colors
`;

    const tasks = await extractTasksWithAI(prd);
    
    expect(tasks[0].priority).toBe(5); // Critical
    expect(tasks[1].priority).toBe(1); // Nice to have
  });

  it('AI가 완료된 태스크 인식', async () => {
    const { execa } = await import('execa');
    const mockExeca = vi.mocked(execa);
    
    mockExeca.mockResolvedValueOnce({
      stdout: JSON.stringify([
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
      ]),
      stderr: '',
      exitCode: 0
    } as any);
    
    const prd = `
Completed:
- Project setup (DONE)

Todo:
- Authentication
`;

    const tasks = await extractTasksWithAI(prd);
    
    expect(tasks[0].isChecked).toBe(true);
    expect(tasks[1].isChecked).toBe(false);
  });
});