import { describe, it, expect } from 'vitest';
import { generateContentHash, generateMetaHash, generateFileHash, shortHash } from './hash.js';

describe('Hash Utils', () => {
  describe('generateContentHash', () => {
    it('contentHash는 title + description + body 조합', () => {
      const task = {
        title: 'Login implementation',
        description: 'OAuth login',
        body: '> Implement OAuth login flow'
      };
      
      const hash1 = generateContentHash(task);
      const hash2 = generateContentHash(task);
      
      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[a-f0-9]{8}$/);
    });
    
    it('동일한 내용은 동일한 해시 생성', () => {
      const task1 = {
        title: 'Test',
        description: 'Desc',
        body: 'Body'
      };
      
      const task2 = {
        title: 'Test',
        description: 'Desc',
        body: 'Body'
      };
      
      expect(generateContentHash(task1)).toBe(generateContentHash(task2));
    });
    
    it('다른 내용은 다른 해시 생성', () => {
      const task1 = {
        title: 'Test1',
        description: 'Desc',
        body: 'Body'
      };
      
      const task2 = {
        title: 'Test2',
        description: 'Desc',
        body: 'Body'
      };
      
      expect(generateContentHash(task1)).not.toBe(generateContentHash(task2));
    });
    
    it('누락된 필드는 빈 문자열로 처리', () => {
      const task = {
        title: 'Test'
      };
      
      const hash = generateContentHash(task);
      expect(hash).toMatch(/^[a-f0-9]{8}$/);
    });
  });
  
  describe('generateMetaHash', () => {
    it('metaHash는 메타데이터 조합', () => {
      const meta = {
        priority: 3,
        status: 'todo' as const,
        labels: ['auth', 'api']
      };
      
      const hash = generateMetaHash(meta);
      expect(hash).toMatch(/^[a-f0-9]{8}$/);
    });
    
    it('동일한 메타데이터는 동일한 해시', () => {
      const meta1 = {
        priority: 3,
        status: 'todo' as const,
        labels: ['auth', 'api'],
        deps: ['1', '2']
      };
      
      const meta2 = {
        priority: 3,
        status: 'todo' as const,
        labels: ['auth', 'api'],
        deps: ['1', '2']
      };
      
      expect(generateMetaHash(meta1)).toBe(generateMetaHash(meta2));
    });
    
    it('배열 순서가 달라도 다른 해시', () => {
      const meta1 = {
        labels: ['auth', 'api']
      };
      
      const meta2 = {
        labels: ['api', 'auth']
      };
      
      expect(generateMetaHash(meta1)).not.toBe(generateMetaHash(meta2));
    });
    
    it('undefined 필드는 무시', () => {
      const meta1 = {
        priority: 3,
        status: 'todo' as const
      };
      
      const meta2 = {
        priority: 3,
        status: 'todo' as const,
        labels: undefined,
        deps: undefined
      };
      
      expect(generateMetaHash(meta1)).toBe(generateMetaHash(meta2));
    });
  });
  
  describe('generateFileHash', () => {
    it('파일 내용 전체에 대한 해시 생성', () => {
      const content = `---
id: "0"
title: Test Task
---

Task body content`;
      
      const hash = generateFileHash(content);
      expect(hash).toMatch(/^[a-f0-9]{8}$/);
    });
    
    it('동일한 내용은 동일한 해시', () => {
      const content = 'Same content';
      
      const hash1 = generateFileHash(content);
      const hash2 = generateFileHash(content);
      
      expect(hash1).toBe(hash2);
    });
    
    it('공백 차이도 다른 해시 생성', () => {
      const content1 = 'Content with space';
      const content2 = 'Content  with  space';
      
      expect(generateFileHash(content1)).not.toBe(generateFileHash(content2));
    });
  });
  
  describe('shortHash', () => {
    it('입력 문자열을 8자 해시로 변환', () => {
      const input = 'Some long string that needs hashing';
      const hash = shortHash(input);
      
      expect(hash).toHaveLength(8);
      expect(hash).toMatch(/^[a-f0-9]{8}$/);
    });
    
    it('빈 문자열도 해시 생성', () => {
      const hash = shortHash('');
      
      expect(hash).toHaveLength(8);
      expect(hash).toMatch(/^[a-f0-9]{8}$/);
    });
    
    it('특수문자 포함 문자열도 처리', () => {
      const input = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`';
      const hash = shortHash(input);
      
      expect(hash).toHaveLength(8);
      expect(hash).toMatch(/^[a-f0-9]{8}$/);
    });
  });
});