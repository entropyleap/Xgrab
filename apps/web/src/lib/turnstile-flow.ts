export type TurnstilePhase =
  | 'loading-config'
  | 'disabled'
  | 'loading-widget'
  | 'verifying'
  | 'interactive'
  | 'ready'
  | 'error';

export type TurnstileFailureKind = 'error' | 'timeout';

export interface TurnstileFlowHooks {
  loadSiteKey: () => Promise<string | null>;
  renderWidget: () => Promise<void>;
  resetWidget: () => void;
  submitParse: (url: string, token?: string) => void;
  onChange?: () => void;
}

export type ParseRequestResult = 'submitted' | 'queued' | 'error';

export class TurnstileFlow {
  phase: TurnstilePhase = 'loading-config';
  pendingUrl: string | null = null;
  failureKind: TurnstileFailureKind | null = null;

  private token: string | null = null;
  private pendingGeneration = 0;
  private startPromise: Promise<void> | null = null;

  constructor(private readonly hooks: TurnstileFlowHooks) {}

  async start(): Promise<void> {
    if (this.startPromise) return this.startPromise;
    const run = this.runStart();
    this.startPromise = run;
    try {
      await run;
    } finally {
      if (this.startPromise === run) this.startPromise = null;
    }
  }

  private async runStart(): Promise<void> {
    this.token = null;
    this.failureKind = null;
    this.setPhase('loading-config');

    let siteKey: string | null;
    try {
      siteKey = await this.hooks.loadSiteKey();
    } catch {
      this.enterFailure('error');
      return;
    }

    if (!siteKey) {
      this.setPhase('disabled');
      this.flushPendingWithoutToken();
      return;
    }

    this.setPhase('loading-widget');
    try {
      await this.hooks.renderWidget();
    } catch {
      this.enterFailure('error');
      return;
    }

    if (this.phase !== 'error') {
      this.setPhase(this.token ? 'ready' : 'verifying');
    }
  }

  requestParse(url: string): ParseRequestResult {
    if (this.phase === 'error') return 'error';

    if (this.phase === 'disabled') {
      this.hooks.submitParse(url);
      return 'submitted';
    }

    if (this.phase === 'ready' && this.token) {
      const token = this.token;
      this.token = null;
      this.hooks.submitParse(url, token);
      this.setPhase('verifying');
      return 'submitted';
    }

    this.pendingUrl = url;
    this.pendingGeneration += 1;
    this.notify();
    return 'queued';
  }

  handleToken(token: string): void {
    if (this.phase === 'disabled' || this.phase === 'error' || this.phase === 'loading-config') return;
    this.token = token;

    const url = this.pendingUrl;
    if (url) {
      this.pendingUrl = null;
      this.pendingGeneration += 1;
      this.token = null;
      this.hooks.submitParse(url, token);
      this.setPhase('verifying');
      return;
    }

    this.setPhase('ready');
  }

  handleBeforeInteractive(): void {
    if (this.phase === 'disabled' || this.phase === 'error' || this.phase === 'loading-config' || this.phase === 'loading-widget') return;
    this.setPhase('interactive');
  }

  handleAfterInteractive(): void {
    if (this.phase === 'disabled' || this.phase === 'error' || this.phase === 'loading-config' || this.phase === 'loading-widget') return;
    this.setPhase(this.token ? 'ready' : 'verifying');
  }

  handleExpired(): void {
    if (this.phase === 'disabled' || this.phase === 'error' || this.phase === 'loading-config' || this.phase === 'loading-widget') return;
    this.token = null;
    this.setPhase('verifying');
    try {
      this.hooks.resetWidget();
    } catch {
      this.enterFailure('error');
    }
  }

  handleWidgetRecreated(): void {
    if (this.phase === 'disabled' || this.phase === 'loading-config' || this.phase === 'loading-widget') return;
    this.token = null;
    this.setPhase('verifying');
  }

  handleFailure(kind: TurnstileFailureKind): void {
    if (this.phase === 'disabled') return;
    this.enterFailure(kind);
  }

  cancelPending(): boolean {
    if (!this.pendingUrl) return false;
    this.pendingUrl = null;
    this.pendingGeneration += 1;
    this.notify();
    return true;
  }

  retry(): boolean {
    if (this.phase !== 'error') return false;
    this.pendingUrl = null;
    this.pendingGeneration += 1;
    void this.start();
    return true;
  }

  private flushPendingWithoutToken(): void {
    const url = this.pendingUrl;
    if (!url) return;
    this.pendingUrl = null;
    this.pendingGeneration += 1;
    this.hooks.submitParse(url);
    this.notify();
  }

  private enterFailure(kind: TurnstileFailureKind): void {
    this.token = null;
    this.pendingUrl = null;
    this.pendingGeneration += 1;
    this.failureKind = kind;
    this.setPhase('error');
  }

  private setPhase(phase: TurnstilePhase): void {
    if (this.phase !== phase) this.phase = phase;
    if (phase !== 'error') this.failureKind = null;
    this.notify();
  }

  private notify(): void {
    this.hooks.onChange?.();
  }
}
