import { describe, expect, it } from 'vitest';
import { resolveAppPath, stripLeadingSlashes } from './paths';

describe('app path resolution', () => {
  it('resolves API paths at the local root mount', () => {
    expect(resolveAppPath('api/parse', 'http://localhost:5174/')).toBe('/api/parse');
  });

  it('resolves API paths below the production subpath mount', () => {
    expect(resolveAppPath('api/parse', 'https://tools.example.com/xgrab/')).toBe('/xgrab/api/parse');
  });

  it('preserves query strings for signed download and GIF paths', () => {
    expect(resolveAppPath('api/download?exp=1&sig=abc', 'https://tools.example.com/xgrab/')).toBe('/xgrab/api/download?exp=1&sig=abc');
    expect(resolveAppPath('api/gif?exp=1&sig=abc', 'http://localhost:5174/')).toBe('/api/gif?exp=1&sig=abc');
  });

  it('normalizes leading slashes before resolving as relative paths', () => {
    expect(stripLeadingSlashes('/api/parse')).toBe('api/parse');
    expect(resolveAppPath('/api/parse', 'https://tools.example.com/xgrab/')).toBe('/xgrab/api/parse');
  });
});
