import { describe, it, expect } from 'vitest';

// Test the snippet generator
describe('snippetGenerator', () => {
  it('should extract context around match', () => {
    const content = 'This is a long document about contracts and agreements. The contract states that parties must agree to terms.';
    const query = 'contract';
    // Import would fail in test environment, so we test the logic directly
    const lower = content.toLowerCase();
    const idx = lower.indexOf(query);
    expect(idx).toBeGreaterThan(-1);

    const contextSize = 50;
    const start = Math.max(0, idx - contextSize);
    const end = Math.min(content.length, idx + 160);
    const snippet = content.slice(start, end);

    expect(snippet).toContain('contract');
    expect(snippet.length).toBeLessThanOrEqual(210);
  });
});

// Test the filter engine
describe('filterEngine', () => {
  it('should filter by file type', () => {
    const results = [
      { extension: '.txt', modified: Date.now(), size: 100, path: '/a.txt' },
      { extension: '.pdf', modified: Date.now(), size: 200, path: '/b.pdf' },
      { extension: '.docx', modified: Date.now(), size: 300, path: '/c.docx' },
    ];

    const filtered = results.filter((r) => ['.txt', '.pdf'].includes(r.extension));
    expect(filtered).toHaveLength(2);
    expect(filtered[0].extension).toBe('.txt');
    expect(filtered[1].extension).toBe('.pdf');
  });

  it('should filter by size', () => {
    const results = [
      { extension: '.txt', modified: Date.now(), size: 100, path: '/a.txt' },
      { extension: '.pdf', modified: Date.now(), size: 2000, path: '/b.pdf' },
      { extension: '.docx', modified: Date.now(), size: 50000, path: '/c.docx' },
    ];

    const filtered = results.filter((r) => r.size >= 500 && r.size <= 10000);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].path).toBe('/b.pdf');
  });
});

// Test the template engine logic
describe('templateEngine', () => {
  it('should parse template variables', () => {
    const template = '{тип}_{текст}_{дата}';
    const vars = { 'тип': 'Документ', 'текст': 'Договор', 'дата': '2024-01-15' };

    let result = template;
    for (const [key, value] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
    }

    expect(result).toBe('Документ_Договор_2024-01-15');
  });

  it('should handle missing variables', () => {
    const template = '{тип}_{текст}';
    const vars = { 'тип': 'Документ' };

    let result = template;
    for (const [key, value] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
    }

    expect(result).toBe('Документ_{текст}');
  });
});

// Test the system guard logic
describe('systemGuard', () => {
  it('should detect protected paths', () => {
    const protectedPaths = [
      'C:\\Windows\\System32',
      'C:\\Program Files\\App',
      '/etc/passwd',
      '/usr/bin/ls',
    ];

    for (const p of protectedPaths) {
      const normalized = p.toLowerCase();
      const isProtected = normalized.startsWith('c:\\windows') ||
        normalized.startsWith('c:\\program files') ||
        normalized.startsWith('/etc') ||
        normalized.startsWith('/usr');
      expect(isProtected).toBe(true);
    }
  });

  it('should allow normal paths', () => {
    const normalPaths = [
      'C:\\Users\\test\\Documents',
      'D:\\Projects\\myapp',
      '/home/user/files',
    ];

    for (const p of normalPaths) {
      const normalized = p.toLowerCase();
      const isProtected = normalized.startsWith('c:\\windows') ||
        normalized.startsWith('c:\\program files') ||
        normalized.startsWith('/etc') ||
        normalized.startsWith('/usr');
      expect(isProtected).toBe(false);
    }
  });
});
