import { describe, expect, it } from 'vitest';
import { escapeHtmlAttribute, injectTurnstileSiteKey } from './html.js';

describe('injectTurnstileSiteKey', () => {
  it('escapes HTML attribute metacharacters in the public site key', () => {
    const html = injectTurnstileSiteKey('<html><head></head><body></body></html>', 'public"&<>\'');
    expect(html).toContain('content="public&quot;&amp;&lt;&gt;&#39;"');
    expect(html).not.toContain('content="public"&<>\'"');
  });

  it('leaves HTML unchanged when Turnstile is disabled', () => {
    const html = '<html><head></head><body></body></html>';
    expect(injectTurnstileSiteKey(html)).toBe(html);
  });
});

describe('escapeHtmlAttribute', () => {
  it('escapes ampersands before other entities', () => {
    expect(escapeHtmlAttribute('&"\'')).toBe('&amp;&quot;&#39;');
  });
});
