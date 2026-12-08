import { apiPath } from './paths';
import type { ApiErrorBody, ParseResponse, PublicConfig } from './types';

export function looksLikeTweetUrl(input: string): boolean {
  const value = input.trim();
  if (/^\d{1,40}$/.test(value)) return true;
  return /^(https?:\/\/)?(www\.|mobile\.)?(x\.com|twitter\.com)\/.+\/status(es)?\/\d{1,40}/i.test(value);
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  const response = await fetch(apiPath('config'));
  if (!response.ok) {
    throw new Error('无法读取站点配置');
  }
  return (await response.json()) as PublicConfig;
}

export async function parseTweet(url: string, turnstileToken?: string): Promise<ParseResponse> {
  const response = await fetch(apiPath('parse'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(turnstileToken ? { url, turnstileToken } : { url }),
  });
  const body = (await response.json().catch(() => ({}))) as ParseResponse & ApiErrorBody;
  if (!response.ok) {
    throw new Error(body.error?.message ?? '解析失败，请稍后再试');
  }
  return body;
}
