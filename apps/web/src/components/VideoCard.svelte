<script lang="ts">
  import { Download } from '@lucide/svelte';
  import { formatBitrate, formatDimensions, formatDuration } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import type { VideoMedia } from '../lib/types';

  interface Props {
    media: VideoMedia;
    index: number;
  }

  let { media, index }: Props = $props();
  let selectedIndex = $state(0);
  let variant = $derived(media.variants[selectedIndex] ?? media.variants[0]);
</script>

<article class="overflow-hidden rounded-xl border border-line bg-card">
  <div class="flex h-11 items-center justify-between border-b border-line px-3">
    <div class="font-mono text-[11px] font-semibold tracking-[0.08em] text-accent-text">MP4 · VID {String(index + 1).padStart(2, '0')}</div>
    <div class="font-mono text-[11px] tabular-nums text-muted">{formatDuration(media.durationMs)}</div>
  </div>

  <div class="bg-black">
    {#key variant?.url}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video
        controls
        playsinline
        preload="metadata"
        poster={media.posterUrl}
        src={variant?.url}
        class="mx-auto max-h-[68vh] w-full object-contain"
        style:aspect-ratio={media.width && media.height ? `${media.width} / ${media.height}` : undefined}
      ></video>
    {/key}
  </div>

  <div class="border-t border-line p-3">
    <div class="mb-3 flex flex-wrap gap-1.5 sm:gap-1" role="group" aria-label={t('video.selectQuality')}>
      {#each media.variants as item, itemIndex (item.url)}
        <button
          type="button"
          onclick={() => (selectedIndex = itemIndex)}
          aria-pressed={selectedIndex === itemIndex}
          class="min-h-10 flex-1 rounded-lg border px-2.5 py-2 font-mono text-[11px] tabular-nums transition-colors sm:min-h-0 sm:flex-none sm:px-2.5 sm:py-1 {selectedIndex === itemIndex
            ? 'border-accent bg-accent text-on-accent'
            : 'border-line bg-card text-muted hover:bg-code hover:text-text'}"
        >
          {formatDimensions(item.width, item.height)} · {formatBitrate(item.bitrate)}
        </button>
      {/each}
    </div>

    <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div class="break-words font-mono text-[11px] tabular-nums text-muted">
        {formatDimensions(variant?.width, variant?.height)} · {formatBitrate(variant?.bitrate)} · {formatDuration(media.durationMs)}
      </div>
      {#if variant}
        <a href={variant.downloadUrl} class="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-strong bg-strong px-3 text-sm font-semibold text-on-accent transition-[filter,scale] hover:brightness-110 active:scale-[0.96] sm:h-9 sm:w-auto">
          <Download size={15} /> {t('video.downloadQuality')}
        </a>
      {/if}
    </div>
  </div>
</article>
