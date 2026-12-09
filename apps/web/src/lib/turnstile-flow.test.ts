import { describe, expect, it, vi } from 'vitest';
import { TurnstileFlow, type TurnstileFlowHooks } from './turnstile-flow';

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createHooks(overrides: Partial<TurnstileFlowHooks> = {}) {
  const submitParse = vi.fn();
  const resetWidget = vi.fn();
  const hooks: TurnstileFlowHooks = {
    loadSiteKey: vi.fn(async () => 'site-key'),
    renderWidget: vi.fn(async () => undefined),
    resetWidget,
    submitParse,
    ...overrides,
  };
  return { hooks, submitParse, resetWidget };
}

describe('TurnstileFlow', () => {
  it('does not race parse before config is ready, then continues automatically after token', async () => {
    const config = deferred<string | null>();
    const render = deferred<void>();
    const { hooks, submitParse } = createHooks({
      loadSiteKey: () => config.promise,
      renderWidget: () => render.promise,
    });
    const flow = new TurnstileFlow(hooks);
    const url = 'https://x.com/example/status/123';

    const started = flow.start();
    expect(flow.requestParse(url)).toBe('queued');
    expect(submitParse).not.toHaveBeenCalled();

    config.resolve('site-key');
    await Promise.resolve();
    expect(flow.phase).toBe('loading-widget');
    expect(submitParse).not.toHaveBeenCalled();

    render.resolve();
    await started;
    expect(flow.phase).toBe('verifying');
    expect(submitParse).not.toHaveBeenCalled();

    flow.handleToken('turnstile-token');
    expect(submitParse).toHaveBeenCalledTimes(1);
    expect(submitParse).toHaveBeenCalledWith(url, 'turnstile-token');
    expect(flow.pendingUrl).toBeNull();
  });

  it('submits a queued parse without token when config disables Turnstile', async () => {
    const config = deferred<string | null>();
    const { hooks, submitParse } = createHooks({ loadSiteKey: () => config.promise });
    const flow = new TurnstileFlow(hooks);
    const url = 'https://x.com/example/status/123';

    const started = flow.start();
    expect(flow.requestParse(url)).toBe('queued');
    config.resolve(null);
    await started;

    expect(flow.phase).toBe('disabled');
    expect(submitParse).toHaveBeenCalledTimes(1);
    expect(submitParse).toHaveBeenCalledWith(url);
  });

  it('cancels a queued parse when the user clears the input', async () => {
    const config = deferred<string | null>();
    const render = deferred<void>();
    const { hooks, submitParse } = createHooks({
      loadSiteKey: () => config.promise,
      renderWidget: () => render.promise,
    });
    const flow = new TurnstileFlow(hooks);

    const started = flow.start();
    flow.requestParse('https://x.com/example/status/123');
    expect(flow.cancelPending()).toBe(true);

    config.resolve('site-key');
    await Promise.resolve();
    render.resolve();
    await started;
    flow.handleToken('turnstile-token');

    expect(submitParse).not.toHaveBeenCalled();
    expect(flow.phase).toBe('ready');
  });

  it('clears the pending parse on timeout and does not resurrect it after retry', async () => {
    const { hooks, submitParse } = createHooks();
    const flow = new TurnstileFlow(hooks);
    const url = 'https://x.com/example/status/123';

    await flow.start();
    expect(flow.requestParse(url)).toBe('queued');
    flow.handleFailure('timeout');

    expect(flow.phase).toBe('error');
    expect(flow.failureKind).toBe('timeout');
    expect(flow.pendingUrl).toBeNull();

    expect(flow.retry()).toBe(true);
    await vi.waitFor(() => {
      expect(flow.phase).toBe('verifying');
    });
    flow.handleToken('new-token');
    expect(flow.phase).toBe('ready');
    expect(submitParse).not.toHaveBeenCalled();
  });

  it('silently resets the widget when a token expires', async () => {
    const { hooks, resetWidget } = createHooks();
    const flow = new TurnstileFlow(hooks);

    await flow.start();
    flow.handleToken('turnstile-token');
    expect(flow.phase).toBe('ready');

    flow.handleExpired();
    expect(resetWidget).toHaveBeenCalledTimes(1);
    expect(flow.phase).toBe('verifying');
  });

  it('tracks interactive verification lifecycle without losing the queued parse', async () => {
    const { hooks, submitParse } = createHooks();
    const flow = new TurnstileFlow(hooks);
    const url = 'https://x.com/example/status/123';

    await flow.start();
    flow.requestParse(url);
    flow.handleBeforeInteractive();
    expect(flow.phase).toBe('interactive');
    expect(flow.pendingUrl).toBe(url);

    flow.handleAfterInteractive();
    expect(flow.phase).toBe('verifying');
    flow.handleToken('turnstile-token');
    expect(submitParse).toHaveBeenCalledWith(url, 'turnstile-token');
  });

  it('invalidates a cached token when the widget is recreated', async () => {
    const { hooks, submitParse } = createHooks();
    const flow = new TurnstileFlow(hooks);
    const url = 'https://x.com/example/status/123';

    await flow.start();
    flow.handleToken('old-token');
    expect(flow.phase).toBe('ready');

    flow.handleWidgetRecreated();
    expect(flow.phase).toBe('verifying');
    expect(flow.requestParse(url)).toBe('queued');
    expect(submitParse).not.toHaveBeenCalled();

    flow.handleToken('new-token');
    expect(submitParse).toHaveBeenCalledWith(url, 'new-token');
  });

  it('keeps a queued parse alive across widget recreation', async () => {
    const { hooks, submitParse } = createHooks();
    const flow = new TurnstileFlow(hooks);
    const url = 'https://x.com/example/status/123';

    await flow.start();
    flow.requestParse(url);
    flow.handleWidgetRecreated();

    expect(flow.phase).toBe('verifying');
    expect(flow.pendingUrl).toBe(url);
    flow.handleToken('recreated-widget-token');
    expect(submitParse).toHaveBeenCalledWith(url, 'recreated-widget-token');
  });
});
