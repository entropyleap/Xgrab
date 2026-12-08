import { HttpError } from '../lib/errors.js';

export const TURNSTILE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_DEFAULT_TIMEOUT_MS = 5_000;

interface SiteverifyPayload {
  success?: boolean;
  'error-codes'?: string[];
}

export interface VerifyTurnstileInput {
  secretKey: string;
  token?: string | undefined;
  remoteIp?: string | undefined;
  fetchFn: typeof fetch;
  timeoutMs?: number;
}

export async function verifyTurnstileToken(input: VerifyTurnstileInput): Promise<void> {
  if (!input.token) {
    throw new HttpError(403, 'TURNSTILE_REQUIRED', '请先完成人机校验后再解析。');
  }

  const form = new URLSearchParams();
  form.set('secret', input.secretKey);
  form.set('response', input.token);
  if (input.remoteIp && input.remoteIp !== 'unknown') {
    form.set('remoteip', input.remoteIp);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? TURNSTILE_DEFAULT_TIMEOUT_MS);
  let response: Response;
  try {
    response = await input.fetchFn(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new HttpError(504, 'TURNSTILE_TIMEOUT', '人机校验超时，请稍后再试。');
    }
    throw new HttpError(503, 'TURNSTILE_UNAVAILABLE', '人机校验服务暂时不可用，请稍后再试。');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new HttpError(503, 'TURNSTILE_UNAVAILABLE', '人机校验服务暂时不可用，请稍后再试。');
  }

  let payload: SiteverifyPayload;
  try {
    payload = (await response.json()) as SiteverifyPayload;
  } catch {
    throw new HttpError(503, 'TURNSTILE_UNAVAILABLE', '人机校验服务返回异常，请稍后再试。');
  }

  if (payload.success !== true) {
    throw new HttpError(403, 'TURNSTILE_FAILED', '人机校验未通过，请刷新页面后重试。');
  }
}
