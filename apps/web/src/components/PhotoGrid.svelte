<script lang="ts">
  import { Download } from '@lucide/svelte';
  import { formatDimensions } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import type { ImageMedia } from '../lib/types';
  import Lightbox from './Lightbox.svelte';

  interface Props {
    images: ImageMedia[];
  }

  let { images }: Props = $props();
  let openIndex = $state<number | null>(null);

  function gridClass(count: number): string {
    if (count === 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
    if (count === 3) return 'grid-cols-2 sm:grid-cols-3';
    return 'grid-cols-2 lg:grid-cols-4';
  }
</script>

<div class="grid gap-2 sm:gap-3 {gridClass(images.length)}">
  {#each images as image, index (image.id)}
    <figure class="overflow-hidden border border-line bg-card">
      <button
        type="button"
        onclick={() => (openIndex = index)}
        class="group relative block w-full overflow-hidden bg-code text-left"
        style:aspect-ratio={image.width && image.height ? `${image.width} / ${image.height}` : '4 / 3'}
        aria-label={t('media.previewImage', { index: index + 1 })}
      >
        <img
          src={image.previewUrl}
          alt={image.altText ?? t('media.tweetImage', { index: index + 1 })}
          loading="lazy"
          class="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.015]"
        />
        <span class="absolute top-2 left-2 border border-line bg-card/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-accent-text">
          ORIG
        </span>
      </button>
      <figcaption class="flex flex-col gap-1 border-t border-line px-2.5 py-2 font-mono text-[11px] tabular-nums text-muted sm:h-10 sm:flex-row sm:items-center sm:justify-between sm:gap-0 sm:py-0">
        <span class="min-w-0 break-words">IMG {String(index + 1).padStart(2, '0')} · {formatDimensions(image.width, image.height)}</span>
        <a href={image.downloadUrl} class="inline-flex min-h-11 items-center justify-center gap-1 border border-line px-2 text-accent-text hover:bg-code sm:min-h-0 sm:border-0 sm:px-0 sm:hover:bg-transparent sm:hover:underline" aria-label={t('media.downloadOriginalImage', { index: index + 1 })}>
          <Download size={13} /> {t('media.original')}
        </a>
      </figcaption>
    </figure>
  {/each}
</div>

<Lightbox {images} index={openIndex} close={() => (openIndex = null)} />
