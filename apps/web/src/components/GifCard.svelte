<script lang="ts">
  import { Download, LoaderCircle, Pause, Play } from '@lucide/svelte';
  import { ApiError, errorKeyFromUnknown } from '../lib/errors';
  import { filenameFromContentDisposition, formatDimensions, formatDuration } from '../lib/format';
  import { t, type MessageKey } from '../lib/i18n.svelte';
  import type { ApiErrorBody, GifMedia } from '../lib/types';

  interface Props {
    media: GifMedia;
    index: number;
  }

  let { media, index }: Props = $props();
  let converting = $state(false);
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

  async function downloadTrueGif() {
    if (converting) return;
    converting = true;
    conversionErrorKey = null;
    try {
      const response = await fetch(media.gifDownloadUrl);
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
        throw new ApiError(body.error?.message ?? 'GIF conversion failed', body.error?.code, response.status);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filenameFromContentDisposition(response.headers.get('content-disposition'), 'xgrab.gif');
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      conversionErrorKey = errorKeyFromUnknown(error, 'apiError.gifFailed');
    } finally {
      converting = false;
    }
  }
</script>

<article class="overflow-hidden border border-line bg-card">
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
      class="absolute right-2 bottom-2 grid h-11 w-11 place-items-center border border-white/25 bg-black/62 text-white backdrop-blur-sm sm:h-9 sm:w-9"
    >
      {#if paused}
        <Play size={14} />
      {:else}
        <Pause size={14} />
      {/if}
    </button>
  </div>

  <div class="border-t border-line p-3">
    <div class="mb-3 break-words font-mono text-[11px] tabular-nums text-muted">
      {formatDimensions(media.width ?? bestVariant?.width, media.height ?? bestVariant?.height)} · {t('gif.summary')}
    </div>
    <div class="flex flex-wrap items-stretch gap-2">
      <a href={media.mp4DownloadUrl} class="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border border-line bg-card px-2 text-sm text-text hover:bg-code sm:h-9 sm:flex-none sm:px-3">
        <Download size={15} /> {t('gif.downloadMp4')}
      </a>
      <button
        type="button"
        onclick={downloadTrueGif}
        disabled={converting}
        class="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border border-strong bg-strong px-2 text-sm font-medium text-on-accent hover:brightness-110 disabled:cursor-wait disabled:opacity-60 sm:h-9 sm:flex-none sm:px-3"
      >
        {#if converting}
          <LoaderCircle size={15} class="animate-spin" /> {t('gif.converting')}
        {:else}
          <Download size={15} /> {t('gif.convert')}
        {/if}
      </button>
    </div>
    <div aria-live="polite" class="mt-2 min-h-5 text-sm">
      {#if converting}
        <span class="text-muted">{t('gif.convertingDetail')}</span>
      {:else if conversionError}
        <span class="break-words text-danger [overflow-wrap:anywhere]">{conversionError}</span>
      {/if}
    </div>
  </div>
</article>
