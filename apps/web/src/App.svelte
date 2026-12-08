<script lang="ts">
  import { ClipboardPaste, Search, X } from '@lucide/svelte';
  import { onMount, tick } from 'svelte';
  import ResultView from './components/ResultView.svelte';
  import SkeletonResult from './components/SkeletonResult.svelte';
  import ThemeToggle from './components/ThemeToggle.svelte';
  import { fetchPublicConfig, looksLikeTweetUrl, parseTweet } from './lib/api';
  import { loadTurnstileScript, type TurnstileApi } from './lib/turnstile';
  import type { ParseResponse } from './lib/types';

  let inputValue = $state('');
  let result = $state<ParseResponse | null>(null);
  let loading = $state(false);
  let error = $state('');
  let notice = $state('');
  let requestSequence = 0;
  let resultAnchor: HTMLElement | undefined;
  let turnstileSiteKey = $state<string | null>(null);
  let turnstileToken = '';
  let turnstileContainer = $state<HTMLElement | undefined>();
  let turnstileApi: TurnstileApi | null = null;
  let turnstileWidgetId: string | undefined;
  let turnstileThemeObserver: MutationObserver | undefined;

  let hasContent = $derived(Boolean(loading || result || error));

  function renderTurnstileWidget() {
    if (!turnstileApi || !turnstileContainer || !turnstileSiteKey) return;
    if (turnstileWidgetId) {
      turnstileApi.remove?.(turnstileWidgetId);
      turnstileWidgetId = undefined;
    }
    turnstileContainer.innerHTML = '';
    turnstileToken = '';
    turnstileWidgetId = turnstileApi.render(turnstileContainer, {
      sitekey: turnstileSiteKey,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      size: 'normal',
      appearance: 'interaction-only',
      callback: (token) => {
        turnstileToken = token;
      },
      'expired-callback': () => {
        turnstileToken = '';
      },
      'error-callback': () => {
        turnstileToken = '';
      },
      'timeout-callback': () => {
        turnstileToken = '';
      },
    });
  }

  async function initialiseTurnstile() {
    try {
      const publicConfig = await fetchPublicConfig();
      if (!publicConfig.turnstileSiteKey) return;
      turnstileSiteKey = publicConfig.turnstileSiteKey;
      await tick();
      turnstileApi = await loadTurnstileScript();
      renderTurnstileWidget();
      turnstileThemeObserver = new MutationObserver(() => renderTurnstileWidget());
      turnstileThemeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    } catch {
      if (turnstileSiteKey) {
        notice = '人机校验加载失败，请检查网络或广告拦截插件后刷新页面。';
      }
    }
  }

  function resetTurnstile() {
    turnstileToken = '';
    if (!turnstileApi || !turnstileWidgetId) return;
    turnstileApi.reset(turnstileWidgetId);
  }

  onMount(() => {
    void initialiseTurnstile();
    return () => turnstileThemeObserver?.disconnect();
  });

  async function submitParse(rawValue = inputValue) {
    const url = rawValue.trim();
    error = '';
    notice = '';
    result = null;

    if (!url) {
      error = '先粘贴一条 X/Twitter 推文链接。';
      return;
    }
    if (!looksLikeTweetUrl(url)) {
      error = '这不是有效的推文链接。链接里应包含 x.com 或 twitter.com，以及 /status/数字。';
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      error = '人机校验还在加载，请稍等片刻再试。';
      return;
    }

    const sequence = ++requestSequence;
    const token = turnstileToken;
    loading = true;
    try {
      const parsed = await parseTweet(url, token || undefined);
      if (sequence !== requestSequence) return;
      result = parsed;
      await tick();
      resultAnchor?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (caught) {
      if (sequence !== requestSequence) return;
      error = caught instanceof Error ? caught.message : '解析失败，请稍后再试。';
    } finally {
      resetTurnstile();
      if (sequence === requestSequence) loading = false;
    }
  }

  function handlePaste(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!looksLikeTweetUrl(text)) return;
    setTimeout(() => {
      inputValue = text.trim();
      void submitParse(inputValue);
    }, 0);
  }

  async function pasteFromClipboard() {
    error = '';
    notice = '';
    if (!navigator.clipboard?.readText) {
      notice = '当前浏览器不允许直接读取剪贴板，请手动粘贴。';
      return;
    }
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        notice = '剪贴板是空的。';
        return;
      }
      inputValue = text;
      if (looksLikeTweetUrl(text)) {
        await submitParse(text);
      } else {
        notice = '剪贴板内容不是有效的推文链接。';
      }
    } catch {
      notice = '浏览器拒绝了剪贴板权限，请手动粘贴。';
    }
  }

  function clearInput() {
    requestSequence += 1;
    inputValue = '';
    result = null;
    loading = false;
    error = '';
    notice = '';
  }
</script>

<div class="flex min-h-dvh flex-col bg-bg text-text">
  <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:border focus:border-line focus:bg-card focus:px-3 focus:py-2 focus:text-text">跳到内容</a>
  <header class="sticky top-0 z-30 h-14 border-b border-line bg-bg/92 backdrop-blur">
    <div class="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-5">
      <a href="./" class="flex items-center gap-2.5 no-underline" aria-label="Xgrab 首页">
        <span class="grid h-7 w-7 place-items-center border border-text bg-card font-mono text-sm font-bold leading-none text-accent-text">X</span>
        <span class="text-[15px] font-semibold tracking-tight">Xgrab</span>
      </a>
      <ThemeToggle />
    </div>
  </header>

  <main id="main" tabindex="-1" class="flex-1 pb-8">
    <section class="mx-auto flex w-full max-w-4xl flex-col items-center px-4 transition-all duration-200 sm:px-5 {hasContent ? 'pt-8 pb-5 sm:pt-10' : 'pt-[8vh] pb-8 sm:pt-[15vh] sm:pb-10'}">
      <div class="mb-6 w-full text-center sm:mb-8">
        <h1 class="mb-3 text-balance text-[clamp(2rem,4.8vw,3.2rem)] font-semibold leading-[1.08] tracking-[-0.035em]">
          <span class="block sm:inline">保存 X 上的图片、</span><span class="block sm:inline">视频和 GIF</span>
        </h1>
        <p class="mx-auto max-w-[48ch] text-[15px] leading-relaxed text-muted">
          <span class="block text-balance">粘贴一条公开推文链接，媒体结果会在下方原地展开。</span>
          <span class="block whitespace-nowrap">下载链接 5 分钟内有效。</span>
        </p>
      </div>

      <form
        class="mx-auto w-full max-w-3xl"
        onsubmit={(event) => {
          event.preventDefault();
          void submitParse();
        }}
      >
        <label for="tweet-url" class="sr-only">X/Twitter 推文链接</label>
        <div class="flex w-full flex-col overflow-hidden border border-line bg-card shadow-none transition-colors focus-within:border-accent sm:h-14 sm:flex-row sm:items-stretch">
          <input
            bind:value={inputValue}
            onpaste={handlePaste}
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
              <button type="button" onclick={clearInput} aria-label="清空输入" class="grid min-h-12 w-12 min-w-11 place-items-center border-l border-line text-muted hover:bg-code hover:text-text sm:min-h-0 sm:w-11">
                <X size={16} />
              </button>
            {/if}
            <button type="button" onclick={pasteFromClipboard} aria-label="粘贴剪贴板链接" class="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 border-l border-line px-2 text-sm text-text hover:bg-code sm:min-h-0 sm:w-24 sm:flex-none sm:px-0">
              <ClipboardPaste size={15} /> <span>粘贴</span>
            </button>
            <button type="submit" disabled={loading} class="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 border-l border-strong bg-strong px-2 text-sm font-medium text-on-accent hover:brightness-110 disabled:cursor-wait disabled:opacity-60 sm:min-h-0 sm:w-24 sm:flex-none sm:px-0">
              <Search size={15} /> {loading ? '解析中' : '解析'}
            </button>
          </div>
        </div>
      </form>

      {#if turnstileSiteKey}
        <div class="mt-3 flex w-full max-w-3xl justify-center overflow-x-clip sm:justify-start">
          <div bind:this={turnstileContainer} class="max-w-full overflow-hidden" aria-label="Cloudflare 人机校验"></div>
        </div>
      {/if}

      <div aria-live="polite" class="mt-3 min-h-6 w-full max-w-3xl text-sm">
        {#if error}
          <p id="tweet-url-error" class="break-words text-danger [overflow-wrap:anywhere]">{error}</p>
        {:else if notice}
          <p class="break-words text-muted [overflow-wrap:anywhere]">{notice}</p>
        {:else if loading}
          <p class="font-mono text-xs text-muted">正在解析推文与媒体变体…</p>
        {/if}
      </div>
    </section>

    <div bind:this={resultAnchor}>
      {#if loading}
        <SkeletonResult />
      {:else if result}
        <ResultView {result} />
      {/if}
    </div>
  </main>

  <footer class="border-t border-line">
    <div class="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-[12px] leading-relaxed text-muted sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-5">
      <p class="max-w-2xl break-words">
        仅限个人备份公开推文内容。请尊重原作者版权，勿未经授权二次分发。本站不存储任何媒体文件，与 X Corp. 无关。
      </p>
      <a
        href="https://github.com/entropyleap/Xgrab"
        target="_blank"
        rel="noreferrer"
        class="shrink-0 underline decoration-line underline-offset-4 transition-colors hover:text-text"
      >开源仓库 / 反馈</a>
    </div>
  </footer>
</div>
