export interface TurnstileRenderOptions {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
  'timeout-callback'?: () => void;
  'before-interactive-callback'?: () => void;
  'after-interactive-callback'?: () => void;
  'unsupported-callback'?: () => void;
  theme?: 'light' | 'dark' | 'auto';
  size?: 'normal' | 'compact' | 'flexible';
  appearance?: 'always' | 'execute' | 'interaction-only';
  language?: string;
}

export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove?: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    xgrabTurnstileOnload?: () => void;
  }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=xgrabTurnstileOnload';
const SCRIPT_ID = 'xgrab-turnstile-script';
const SCRIPT_TIMEOUT_MS = 20_000;

let loadPromise: Promise<TurnstileApi> | null = null;

function cleanupFailedScript(): void {
  document.getElementById(SCRIPT_ID)?.remove();
  delete window.xgrabTurnstileOnload;
}

export function loadTurnstileScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<TurnstileApi>((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      cleanupFailedScript();
      loadPromise = null;
      reject(error);
    };

    const timeout = window.setTimeout(() => {
      fail(new Error('Turnstile script load timed out'));
    }, SCRIPT_TIMEOUT_MS);

    window.xgrabTurnstileOnload = () => {
      if (settled) return;
      window.clearTimeout(timeout);
      if (window.turnstile) {
        settled = true;
        resolve(window.turnstile);
      } else {
        fail(new Error('Turnstile script did not initialize'));
      }
    };

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      fail(new Error('Turnstile script failed to load'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}
