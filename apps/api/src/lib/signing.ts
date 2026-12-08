import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_TTL_SECONDS = 5 * 60;
export type SignedAction = 'download' | 'gif';

export interface SignedPayload {
  action: SignedAction;
  url: string;
  expiresAtSeconds: number;
  filename?: string;
}

function canonicalPayload(payload: SignedPayload): string {
  return JSON.stringify([
    'xgrab-v1',
    payload.action,
    payload.url,
    payload.expiresAtSeconds,
    payload.filename ?? '',
  ]);
}

export function signPayload(payload: SignedPayload, secret: string): string {
  return createHmac('sha256', secret).update(canonicalPayload(payload)).digest('hex');
}

export function verifySignature(payload: SignedPayload, signature: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = signPayload(payload, secret);
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const actualBuffer = Buffer.from(signature, 'utf8');
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

export function isExpired(expiresAtSeconds: number, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  return !Number.isFinite(expiresAtSeconds) || expiresAtSeconds <= nowSeconds;
}

export function buildSignedPath(input: {
  action: SignedAction;
  url: string;
  filename?: string;
  secret: string;
  nowSeconds?: number;
}): string {
  const expiresAtSeconds = (input.nowSeconds ?? Math.floor(Date.now() / 1000)) + SIGNATURE_TTL_SECONDS;
  const payload: SignedPayload = {
    action: input.action,
    url: input.url,
    expiresAtSeconds,
    filename: input.filename,
  };
  const sig = signPayload(payload, input.secret);
  const params = new URLSearchParams({
    url: input.url,
    exp: String(expiresAtSeconds),
    sig,
  });
  if (input.filename) params.set('filename', input.filename);
  return `api/${input.action}?${params.toString()}`;
}
