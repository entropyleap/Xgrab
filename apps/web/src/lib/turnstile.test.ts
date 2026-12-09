import { afterEach, describe, expect, it, vi } from 'vitest';

interface FakeScriptElement {
  id: string;
  src: string;
  async: boolean;
  defer: boolean;
  onerror: (() => void) | null;
  removed: boolean;
  remove: () => void;
}

function installFakeDom() {
  const scripts: FakeScriptElement[] = [];
  const fakeWindow: Record<string, unknown> = {
    turnstile: undefined,
    xgrabTurnstileOnload: undefined,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  };
  const fakeDocument = {
    createElement(tagName: string) {
      if (tagName !== 'script') throw new Error(`unexpected element ${tagName}`);
      const script: FakeScriptElement = {
        id: '',
        src: '',
        async: false,
        defer: false,
        onerror: null,
        removed: false,
        remove() {
          this.removed = true;
        },
      };
      return script;
    },
    head: {
      appendChild(script: FakeScriptElement) {
        scripts.push(script);
      },
    },
    getElementById(id: string) {
      return scripts.find((script) => script.id === id && !script.removed) ?? null;
    },
  };

  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('document', fakeDocument);
  return { fakeWindow, scripts };
}

async function importTurnstileLoader() {
  vi.resetModules();
  return import('./turnstile');
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadTurnstileScript retry recovery', () => {
  it('cleans up a failed script and allows a real retry to load again', async () => {
    const { fakeWindow, scripts } = installFakeDom();
    const { loadTurnstileScript } = await importTurnstileLoader();

    const firstLoad = loadTurnstileScript();
    const firstFailure = expect(firstLoad).rejects.toThrow('Turnstile script failed to load');
    expect(scripts).toHaveLength(1);
    scripts[0]?.onerror?.();
    await firstFailure;

    expect(scripts[0]?.removed).toBe(true);
    expect(fakeWindow.xgrabTurnstileOnload).toBeUndefined();

    const retryLoad = loadTurnstileScript();
    expect(scripts).toHaveLength(2);
    const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };
    fakeWindow.turnstile = api;
    (fakeWindow.xgrabTurnstileOnload as (() => void) | undefined)?.();

    await expect(retryLoad).resolves.toBe(api);
  });

  it('times out after 20 seconds, removes the stale script, and permits retry', async () => {
    vi.useFakeTimers();
    const { fakeWindow, scripts } = installFakeDom();
    const { loadTurnstileScript } = await importTurnstileLoader();

    const firstLoad = loadTurnstileScript();
    const firstFailure = expect(firstLoad).rejects.toThrow('Turnstile script load timed out');
    await vi.advanceTimersByTimeAsync(19_999);
    expect(scripts[0]?.removed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await firstFailure;

    expect(scripts[0]?.removed).toBe(true);
    expect(fakeWindow.xgrabTurnstileOnload).toBeUndefined();

    loadTurnstileScript().catch(() => undefined);
    expect(scripts).toHaveLength(2);
  });
});
