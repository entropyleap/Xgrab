export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function injectTurnstileSiteKey(html: string, siteKey?: string): string {
  if (!siteKey) return html;
  const meta = `<meta name="xgrab-turnstile-site-key" content="${escapeHtmlAttribute(siteKey)}" />`;
  if (html.includes('name="xgrab-turnstile-site-key"')) return html;
  if (html.includes('</head>')) return html.replace('</head>', `  ${meta}\n  </head>`);
  return `${meta}\n${html}`;
}
