<script lang="ts">
  import { ClipboardPaste, Search, X } from '@lucide/svelte';
  import { onMount, tick, type Component } from 'svelte';
  import LocaleToggle from './components/LocaleToggle.svelte';
  import SkeletonResult from './components/SkeletonResult.svelte';
  import ThemeToggle from './components/ThemeToggle.svelte';
  import { fetchPublicConfig, looksLikeTweetUrl, parseTweet } from './lib/api';
  import { errorKeyFromUnknown } from './lib/errors';
  import { MEME4U_URL } from './lib/handoff';
  import { i18n, t, turnstileLanguage, type MessageKey } from './lib/i18n.svelte';
  import { TurnstileFlow, type TurnstileFailureKind, type TurnstilePhase } from './lib/turnstile-flow';
  import { loadTurnstileScript, type TurnstileApi } from './lib/turnstile';
  import type { ParseResponse } from './lib/types';

  type ResultViewComponent = Component<{ result: ParseResponse }>;

  let inputValue = $state('');
  let result = $state<ParseResponse | null>(null);
  let ResultView = $state<ResultViewComponent | null>(null);
  let loading = $state(false);
  let turnstileStarted = false;
  let resultViewLoadPromise: Promise<void> | null = null;

  function loadResultView() {
    if (ResultView) return Promise.resolve();
    if (!resultViewLoadPromise) {
      resultViewLoadPromise = import('./components/ResultView.svelte')
        .then((mod) => {
          ResultView = mod.default;
        })
        .catch(() => {
          resultViewLoadPromise = null;
        });
    }
    return resultViewLoadPromise;
  }
  let errorKey = $state<MessageKey | null>(null);
  let noticeKey = $state<MessageKey | null>(null);
  let requestSequence = 0;
  let resultAnchor: HTMLElement | undefined;
  let turnstileSiteKey = $state<string | null>(null);
  let turnstileContainer = $state<HTMLElement | undefined>();
  let turnstileApi: TurnstileApi | null = null;
  let turnstileWidgetId: string | undefined;
  let turnstileRenderedLanguage: 'zh-cn' | 'en' | undefined;
  let turnstileRenderGeneration = 0;
  let turnstileThemeObserver: MutationObserver | undefined;
  let verificationPhase = $state<TurnstilePhase>('loading-config');
  let verificationPendingUrl = $state<string | null>(null);
  let verificationFailureKind = $state<TurnstileFailureKind | null>(null);

  let error = $derived(errorKey ? t(errorKey) : '');
  let notice = $derived(noticeKey ? t(noticeKey) : '');
  let hasContent = $derived(Boolean(loading || result || error));
  let heroSeparator = $derived(i18n.locale === 'en' ? ' ' : '');
  let verificationMessage = $derived.by(() => {
    if (verificationPhase === 'error') {
      return verificationFailureKind === 'timeout' ? t('verification.timeout') : t('verification.error');
    }
    if (verificationPhase === 'interactive' && verificationPendingUrl) {
      return t('verification.interactive');
    }
    if (!verificationPendingUrl) return '';
    if (verificationPhase === 'loading-config') return t('verification.loadingConfig');
    if (verificationPhase === 'loading-widget') return t('verification.loadingWidget');
    if (verificationPhase === 'verifying') return t('verification.verifying');
    if (verificationPhase === 'ready') return t('verification.ready');
    return '';
  });

  function syncTurnstileFlowState() {
    verificationPhase = turnstileFlow.phase;
    verificationPendingUrl = turnstileFlow.pendingUrl;
    verificationFailureKind = turnstileFlow.failureKind;
  }

  const turnstileFlow = new TurnstileFlow({
    loadSiteKey: loadTurnstileSiteKey,
    renderWidget: loadAndRenderTurnstileWidget,
    resetWidget: resetTurnstileWidget,
    submitParse: (url, token) => {
      void executeParse(url, token);
    },
    onChange: syncTurnstileFlowState,
  });

  function renderTurnstileWidget() {
    if (!turnstileApi || !turnstileContainer || !turnstileSiteKey) return;
    const hadWidget = turnstileWidgetId !== undefined;
    if (turnstileWidgetId !== undefined) {
      turnstileApi.remove?.(turnstileWidgetId);
      turnstileWidgetId = undefined;
    }
    turnstileContainer.innerHTML = '';
    const renderGeneration = ++turnstileRenderGeneration;
    if (hadWidget) turnstileFlow.handleWidgetRecreated();
    const isCurrentWidget = () => renderGeneration === turnstileRenderGeneration;
    const language = turnstileLanguage();
    turnstileWidgetId = turnstileApi.render(turnstileContainer, {
      sitekey: turnstileSiteKey,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      size: 'flexible',
      appearance: 'interaction-only',
      language,
      callback: (token) => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleToken(token);
      },
      'before-interactive-callback': () => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleBeforeInteractive();
        void tick().then(() => {
          turnstileContainer?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      },
      'after-interactive-callback': () => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleAfterInteractive();
      },
      'expired-callback': () => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleExpired();
      },
      'error-callback': () => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleFailure('error');
      },
      'timeout-callback': () => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleFailure('timeout');
      },
      'unsupported-callback': () => {
        if (!isCurrentWidget()) return;
        turnstileFlow.handleFailure('error');
      },
    });
    turnstileRenderedLanguage = language;
  }

  $effect(() => {
    const language = turnstileLanguage();
    if (turnstileApi && turnstileWidgetId && turnstileRenderedLanguage !== language) {
      renderTurnstileWidget();
    }
  });

  function readTurnstileSiteKeyFromMeta(): string | null {
    const content = document.querySelector<HTMLMetaElement>('meta[name="xgrab-turnstile-site-key"]')?.content.trim();
    return content || null;
  }

  async function loadTurnstileSiteKey(): Promise<string | null> {
    const embeddedSiteKey = readTurnstileSiteKeyFromMeta();
    if (embeddedSiteKey) {
      turnstileSiteKey = embeddedSiteKey;
      return embeddedSiteKey;
    }
    const publicConfig = await fetchPublicConfig();
    turnstileSiteKey = publicConfig.turnstileSiteKey;
    return publicConfig.turnstileSiteKey;
  }

  async function loadAndRenderTurnstileWidget() {
    if (!turnstileSiteKey) throw new Error('missing Turnstile site key');
    await tick();
    turnstileApi = await loadTurnstileScript();
    renderTurnstileWidget();
    if (!turnstileThemeObserver) {
      turnstileThemeObserver = new MutationObserver(() => renderTurnstileWidget());
      turnstileThemeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    }
  }

  function resetTurnstileWidget() {
    if (!turnstileApi || !turnstileWidgetId) return;
    turnstileApi.reset(turnstileWidgetId);
  }

  function initialiseTurnstile() {
    if (turnstileStarted) return;
    turnstileStarted = true;
    void turnstileFlow.start();
  }

  onMount(() => {
    // Defer Turnstile + ResultView warmup until idle so first paint & load stay snappy.
    const schedule =
      typeof requestIdleCallback === 'function'
        ? (cb: () => void) => {
            const id = requestIdleCallback(cb, { timeout: 1500 });
            return () => cancelIdleCallback(id);
          }
        : (cb: () => void) => {
            const id = setTimeout(cb, 800);
            return () => clearTimeout(id);
          };
    const cancelIdle = schedule(() => {
      initialiseTurnstile();
      void loadResultView();
    });
    return () => {
      cancelIdle();
      turnstileThemeObserver?.disconnect();
    };
  });

  async function executeParse(url: string, token?: string) {
    const sequence = ++requestSequence;
    loading = true;
    void loadResultView();
    try {
      const [parsed] = await Promise.all([parseTweet(url, token), loadResultView()]);
      if (sequence !== requestSequence) return;
      result = parsed;
      await tick();
      resultAnchor?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (caught) {
      if (sequence !== requestSequence) return;
      errorKey = errorKeyFromUnknown(caught, 'client.parseFailed');
    } finally {
      if (token) resetTurnstileWidget();
      if (sequence === requestSequence) loading = false;
    }
  }

  function submitParse(rawValue = inputValue) {
    initialiseTurnstile();
    const url = rawValue.trim();
    errorKey = null;
    noticeKey = null;
    result = null;

    if (!url) {
      errorKey = 'client.emptyUrl';
      return;
    }
    if (!looksLikeTweetUrl(url)) {
      errorKey = 'client.invalidUrl';
      return;
    }

    if (turnstileFlow.requestParse(url) === 'error') {
      errorKey = verificationFailureKind === 'timeout' ? 'verification.timeout' : 'verification.error';
    }
  }

  function cancelStalePendingParse() {
    if (verificationPendingUrl && inputValue.trim() !== verificationPendingUrl) {
      turnstileFlow.cancelPending();
    }
  }

  function retryVerification() {
    errorKey = null;
    noticeKey = null;
    turnstileFlow.retry();
  }

  function handlePaste(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!looksLikeTweetUrl(text)) return;
    setTimeout(() => {
      inputValue = text.trim();
      submitParse(inputValue);
    }, 0);
  }

  async function pasteFromClipboard() {
    errorKey = null;
    noticeKey = null;
    if (!navigator.clipboard?.readText) {
      noticeKey = 'clipboard.unsupported';
      return;
    }
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        noticeKey = 'clipboard.empty';
        return;
      }
      inputValue = text;
      if (looksLikeTweetUrl(text)) {
        submitParse(text);
      } else {
        noticeKey = 'clipboard.notTweet';
      }
    } catch {
      noticeKey = 'clipboard.denied';
    }
  }

  function clearInput() {
    requestSequence += 1;
    turnstileFlow.cancelPending();
    inputValue = '';
    result = null;
    loading = false;
    errorKey = null;
    noticeKey = null;
  }
</script>

<div class="flex min-h-dvh flex-col bg-bg text-text">
  <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-lg focus:border focus:border-control focus:bg-card focus:px-3 focus:py-2 focus:text-text">{t('nav.skipToContent')}</a>
  <header class="sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b border-line bg-card px-2 sm:px-4">
    <a href="./" class="flex shrink-0 items-center gap-2 rounded-md no-underline" aria-label={t('nav.home')}>
      <span class="grid h-7 w-7 place-items-center rounded-md bg-strong font-mono text-sm font-bold leading-none text-on-accent">X</span>
      <span class="hidden text-[1.125rem] font-bold tracking-tight text-text min-[380px]:inline sm:text-[1.25rem]">Xgrab</span>
    </a>

    <nav class="tool-switcher ms-1 sm:ms-3" aria-label={t('nav.toolsSwitcher')}>
      <a href="./" class="tool-tab" aria-current="page">Xgrab</a>
      <a href={MEME4U_URL} class="tool-tab">meme4u</a>
    </nav>

    <div class="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
      <LocaleToggle />
      <ThemeToggle />
    </div>
  </header>

  <main id="main" tabindex="-1" class="flex-1 pb-8">
    <section class="mx-auto flex w-full max-w-4xl flex-col items-center px-4 transition-all duration-200 sm:px-5 {hasContent ? 'pt-8 pb-5 sm:pt-10' : 'pt-[8vh] pb-8 sm:pt-[15vh] sm:pb-10'}">
      <div class="mb-6 w-full text-center sm:mb-8">
        <h1 class="mb-3 text-balance font-semibold leading-[1.08] tracking-[-0.035em] {i18n.locale === 'en' ? 'text-[clamp(1.8rem,8vw,2.8rem)]' : 'text-[clamp(2rem,4.8vw,3.2rem)]'}">
          <span class="block sm:inline">{t('hero.titleA')}</span>{heroSeparator}<span class="block sm:inline">{t('hero.titleB')}</span>
        </h1>
        <p class="mx-auto max-w-[48ch] text-[15px] leading-relaxed text-muted">
          <span class="block text-balance">{t('hero.subtitleA')}</span>
          <span class="block text-balance sm:whitespace-nowrap">{t('hero.subtitleB')}</span>
        </p>
      </div>

      <form
        class="mx-auto w-full max-w-3xl"
        onsubmit={(event) => {
          event.preventDefault();
          submitParse();
        }}
      >
        <label for="tweet-url" class="sr-only">{t('form.tweetUrl')}</label>
        <div class="flex w-full flex-col overflow-hidden rounded-xl border border-control bg-card shadow-[var(--shadow-raised)] transition-colors focus-within:border-accent sm:h-14 sm:flex-row sm:items-stretch">
          <input
            bind:value={inputValue}
            onfocus={initialiseTurnstile}
            onpaste={handlePaste}
            oninput={cancelStalePendingParse}
            type="text"
            inputmode="url"
            autocomplete="off"
            spellcheck="false"
            id="tweet-url"
            name="tweet-url"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'tweet-url-error' : undefined}
            placeholder="https://x.com/…/status/…"
            class="min-h-12 w-full min-w-0 flex-1 border-0 bg-transparent px-4 font-mono text-base text-text outline-none placeholder:font-mono sm:min-h-0 sm:text-[13px]"
          />
          <div class="flex min-h-12 border-t border-line sm:h-full sm:min-h-0 sm:border-t-0">
            {#if inputValue}
              <button type="button" onclick={clearInput} aria-label={t('action.clearInput')} class="grid min-h-12 w-12 min-w-11 place-items-center border-l border-line text-muted transition-colors hover:bg-code hover:text-text sm:min-h-0 sm:w-11">
                <X size={16} />
              </button>
            {/if}
            <button type="button" onclick={pasteFromClipboard} aria-label={t('action.pasteLink')} class="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 border-l border-line px-2 text-sm font-medium text-text transition-colors hover:bg-code sm:min-h-0 sm:w-24 sm:flex-none sm:px-0">
              <ClipboardPaste size={15} /> <span>{t('action.paste')}</span>
            </button>
            <button type="submit" disabled={loading} class="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 border-l border-strong bg-strong px-2 text-sm font-semibold text-on-accent transition-[filter,transform] hover:brightness-110 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 sm:min-h-0 sm:w-24 sm:flex-none sm:px-0">
              <Search size={15} /> {loading ? t('action.parsing') : t('action.parse')}
            </button>
          </div>
        </div>
      </form>

      {#if turnstileSiteKey}
        <div class="mt-3 flex w-full max-w-3xl justify-center overflow-x-clip sm:justify-start">
          <div bind:this={turnstileContainer} class="w-full max-w-[300px] overflow-hidden" aria-label={t('turnstile.container')}></div>
        </div>
      {/if}

      <div aria-live="polite" class="mt-3 min-h-6 w-full max-w-3xl text-sm">
        {#if error}
          <p id="tweet-url-error" class="break-words text-danger [overflow-wrap:anywhere]">{error}</p>
        {:else if verificationMessage}
          <p class="break-words {verificationPhase === 'error' ? 'text-danger' : 'text-muted'} [overflow-wrap:anywhere]">{verificationMessage}</p>
        {:else if notice}
          <p class="break-words text-muted [overflow-wrap:anywhere]">{notice}</p>
        {:else if loading}
          <p class="font-mono text-xs text-muted">{t('client.loadingDetails')}</p>
        {/if}
        {#if verificationPhase === 'error'}
          <button type="button" onclick={retryVerification} class="mt-2 inline-flex min-h-9 items-center justify-center rounded-lg border border-control bg-card px-3 text-sm font-medium text-text transition-[background-color,scale] hover:bg-code active:scale-[0.96]">
            {t('verification.reload')}
          </button>
        {/if}
      </div>
    </section>

    <div bind:this={resultAnchor}>
      {#if loading}
        <SkeletonResult />
      {:else if result && ResultView}
        <ResultView {result} />
      {/if}
    </div>
  </main>

  <footer class="border-t border-line">
    <div class="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-[12px] leading-relaxed text-muted sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-5">
      <p class="max-w-2xl break-words">
        {t('footer.disclaimer')}
      </p>
      <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 sm:shrink-0 sm:justify-end sm:text-right">
        <a
          href="mailto:contact@37degsi.com"
          class="break-all font-mono underline decoration-line underline-offset-4 transition-colors hover:text-text"
        >contact@37degsi.com</a>
        <a
          href="https://github.com/entropyleap/Xgrab"
          target="_blank"
          rel="noreferrer"
          class="underline decoration-line underline-offset-4 transition-colors hover:text-text"
        >{t('footer.github')}</a>
      </div>
    </div>
  </footer>
</div>
