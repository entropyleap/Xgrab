<script lang="ts">
  import { Download, LoaderCircle, Pause, Play, Sticker } from '@lucide/svelte';
  import { ApiError, errorKeyFromUnknown } from '../lib/errors';
  import { filenameFromContentDisposition, formatDimensions, formatDuration } from '../lib/format';
  import { sendBlobToMeme4u } from '../lib/handoff';
  import { t, type MessageKey } from '../lib/i18n.svelte';
  import type { ApiErrorBody, GifMedia } from '../lib/types';

  interface Props {
    media: GifMedia;
    index: number;
  }

  let { media, index }: Props = $props();
  let busyMode = $state<'download' | 'meme' | null>(null);
  let conversionErrorKey = $state<MessageKey | null>(null);
  let conversionError = $derived(conversionErrorKey ? t(conversionErrorKey) : '');
  let bestVariant = $derived(media.variants[0]);
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let videoElement = $state<HTMLVideoElement>();
  let paused = $state(prefersReducedMotion);

  function togglePreview() {
    if (!videoElement) return;
    if (videoElement.paused) {
      void videoElement.play();
    } else {
      videoElement.pause();
    }
  }

  async function fetchTrueGif(): Promise<{ blob: Blob; filename: string }> {
    const response = await fetch(media.gifDownloadUrl);
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
      throw new ApiError(body.error?.message ?? 'GIF conversion failed', body.error?.code, response.status);
    }
    const blob = await response.blob();
    const filename = filenameFromContentDisposition(response.headers.get('content-disposition'), 'xgrab.gif');
    return { blob, filename };
  }

  async function downloadTrueGif() {
    if (busyMode) return;
    busyMode = 'download';
    conversionErrorKey = null;
    try {
      const { blob, filename } = await fetchTrueGif();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      conversionErrorKey = errorKeyFromUnknown(error, 'apiError.gifFailed');
    } finally {
      busyMode = null;
    }
  }

  async function openGifInMeme4u() {
    if (busyMode) return;
    busyMode = 'meme';
    conversionErrorKey = null;
    try {
      const { blob, filename } = await fetchTrueGif();
      await sendBlobToMeme4u(blob, filename);
    } catch (error) {
      conversionErrorKey = error instanceof ApiError ? errorKeyFromUnknown(error, 'apiError.gifFailed') : 'handoff.failed';
      busyMode = null;
    }
  }
</script>

<article class="overflow-hidden rounded-xl border border-line bg-card">
  <div class="flex h-11 items-center justify-between border-b border-line px-3">
    <div class="font-mono text-[11px] font-semibold tracking-[0.08em] text-accent-text">GIF · LOOP {String(index + 1).padStart(2, '0')}</div>
    <div class="font-mono text-[11px] tabular-nums text-muted">{formatDuration(media.durationMs)}</div>
  </div>

  <div class="relative bg-black">
    <video
      bind:this={videoElement}
      onplay={() => (paused = false)}
      onpause={() => (paused = true)}
      autoplay={!prefersReducedMotion}
      muted
      loop
      playsinline
      preload="metadata"
      poster={media.posterUrl}
      src={bestVariant?.url ?? media.previewUrl}
      class="mx-auto max-h-[58vh] w-full object-contain"
      style:aspect-ratio={media.width && media.height ? `${media.width} / ${media.height}` : undefined}
    ></video>
    <button
      type="button"
      onclick={togglePreview}
      aria-label={paused ? t('gif.playPreview') : t('gif.pausePreview')}
      class="absolute right-2.5 bottom-2.5 grid h-10 w-10 place-items-center rounded-lg border border-white/25 bg-black/62 text-white backdrop-blur-sm transition-transform active:scale-[0.96] sm:h-9 sm:w-9"
    >
      {#if paused}
        <Play size={14} aria-hidden="true" />
      {:else}
        <Pause size={14} aria-hidden="true" />
      {/if}
    </button>
  </div>

  <div class="border-t border-line p-3">
    <div class="mb-3 break-words font-mono text-[11px] tabular-nums text-muted">
      {formatDimensions(media.width ?? bestVariant?.width, media.height ?? bestVariant?.height)} · {t('gif.summary')}
    </div>
    <div class="flex flex-wrap items-stretch gap-2">
      <a href={media.mp4DownloadUrl} class="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-control bg-card px-3 text-sm font-medium text-text transition-[background-color,scale] hover:bg-code active:scale-[0.96] sm:h-9 sm:flex-none">
        <Download size={15} aria-hidden="true" /> {t('gif.downloadMp4')}
      </a>
      <button
        type="button"
        onclick={downloadTrueGif}
        disabled={busyMode !== null}
        class="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-strong bg-strong px-3 text-sm font-semibold text-on-accent transition-[filter,scale] hover:brightness-110 active:scale-[0.96] disabled:cursor-wait disabled:opacity-60 sm:h-9 sm:flex-none"
      >
        {#if busyMode === 'download'}
          <LoaderCircle size={15} class="animate-spin" aria-hidden="true" /> {t('gif.converting')}
        {:else}
          <Download size={15} aria-hidden="true" /> {t('gif.convert')}
        {/if}
      </button>
      <button
        type="button"
        onclick={openGifInMeme4u}
        disabled={busyMode !== null}
        class="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-control bg-code px-3 text-sm font-semibold text-text transition-[background-color,scale] hover:bg-card active:scale-[0.96] disabled:cursor-wait disabled:opacity-60 sm:h-9 sm:flex-none"
      >
        {#if busyMode === 'meme'}
          <LoaderCircle size={15} class="animate-spin" aria-hidden="true" /> {t('gif.preparingMeme')}
        {:else}
          <Sticker size={15} aria-hidden="true" /> {t('gif.makeMeme')}
        {/if}
      </button>
    </div>
    <div aria-live="polite" class="mt-2 min-h-5 text-sm">
      {#if busyMode !== null}
        <span class="text-muted">{t('gif.convertingDetail')}</span>
      {:else if conversionError}
        <span role="alert" class="break-words text-danger [overflow-wrap:anywhere]">{conversionError}</span>
      {/if}
    </div>
  </div>
</article>
