import { describe, it, expect } from 'vitest';
import { getNextId, getNextIdFromFiles } from './id-generator.js';

describe('ID Generator', () => {
  describe('getNextId', () => {
    it('첫 번째 ID는 "0"을 반환', () => {
      expect(getNextId([])).toBe('0');
    });

    it('기존 ID가 있으면 다음 번호 반환', () => {
      const existing = [
        { id: '0' },
        { id: '1' },
        { id: '2' }
      ];
      expect(getNextId(existing)).toBe('3');
    });

    it('순서가 섞여있어도 최대값 다음 반환', () => {
      const existing = [
        { id: '5' },
        { id: '1' },
        { id: '3' }
      ];
      expect(getNextId(existing)).toBe('6');
    });

    it('비어있는 ID가 있어도 최대값 다음 반환', () => {
      const existing = [
        { id: '0' },
        { id: '2' },
        { id: '5' }
      ];
      expect(getNextId(existing)).toBe('6');
    });

    it('숫자가 아닌 ID는 무시', () => {
      const existing = [
        { id: '0' },
        { id: 'abc' },
        { id: '2' },
        { id: 'tsk_1234' }
      ];
      expect(getNextId(existing)).toBe('3');
    });

    it('음수 ID는 무시', () => {
      const existing = [
        { id: '-1' },
        { id: '0' },
        { id: '1' }
      ];
      expect(getNextId(existing)).toBe('2');
    });

    it('큰 숫자도 처리', () => {
      const existing = [
        { id: '999' },
        { id: '1000' }
      ];
      expect(getNextId(existing)).toBe('1001');
    });
  });

  describe('getNextIdFromFiles', () => {
    it('파일 경로에서 ID 추출하여 다음 ID 반환', () => {
      const files = [
        'tasks/0--login.md',
        'tasks/1--logout.md',
        'tasks/2--signup.md'
      ];
      expect(getNextIdFromFiles(files)).toBe('3');
    });

    it('파일명 형식이 다른 경우 무시', () => {
      const files = [
        'tasks/0--login.md',
        'tasks/invalid-file.md',
        'tasks/1--logout.md',
        'tasks/test.txt'
      ];
      expect(getNextIdFromFiles(files)).toBe('2');
    });

    it('빈 파일 목록에서는 "0" 반환', () => {
      expect(getNextIdFromFiles([])).toBe('0');
    });

    it('파일명에 더블 대시가 없으면 무시', () => {
      const files = [
        'tasks/0-login.md',
        'tasks/1_logout.md',
        'tasks/2--signup.md'
      ];
      expect(getNextIdFromFiles(files)).toBe('3');
    });

    it('경로가 포함된 파일명도 올바르게 처리', () => {
      const files = [
        '/absolute/path/tasks/0--login.md',
        '../relative/tasks/1--logout.md',
        './tasks/2--signup.md'
      ];
      expect(getNextIdFromFiles(files)).toBe('3');
    });
  });
});