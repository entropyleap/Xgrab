import { describe, expect, it } from 'vitest';
import { contentDisposition, safeFilename } from './filename.js';

describe('contentDisposition', () => {
  it('removes header-breaking and path-separator characters from the ASCII fallback filename', () => {
    const header = contentDisposition('bad"name\r\n/x\\y;z.gif');
    const asciiStart = 'attachment; filename="'.length;
    const asciiEnd = header.indexOf('"; filename*=');
    const ascii = header.slice(asciiStart, asciiEnd);

    expect(asciiEnd).toBeGreaterThan(asciiStart);
    expect(ascii).not.toMatch(/["\\/:;\r\n\x00-\x1f\x7f]/);
    expect(header).not.toMatch(/[\r\n\x00-\x1f\x7f]/);
  });

  it('keeps unicode names only in the percent-encoded filename* parameter', () => {
    const header = contentDisposition('图片 😀.gif');
    expect(header).toContain('filename="__ __.gif"');
    expect(header).toContain("filename*=UTF-8''");
    expect(header).toContain(encodeURIComponent('图片 😀.gif'));
  });
});

describe('safeFilename', () => {
  it('does not emit path separators or control characters', () => {
    expect(safeFilename(['../xgrab', 'a/b\\c', 'line\nname'], '.gif')).not.toMatch(/[/\\\r\n]/);
  });
});
