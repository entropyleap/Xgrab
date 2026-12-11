<script lang="ts">
  import { Download, LoaderCircle, Sticker } from '@lucide/svelte';
  import { filenameFromContentDisposition, formatDimensions } from '../lib/format';
  import { sendBlobToMeme4u } from '../lib/handoff';
  import { t, type MessageKey } from '../lib/i18n.svelte';
  import type { ImageMedia } from '../lib/types';
  import Lightbox from './Lightbox.svelte';

  interface Props {
    images: ImageMedia[];
  }

  let { images }: Props = $props();
  let openIndex = $state<number | null>(null);
  let sendingId = $state<string | null>(null);
  let handoffErrorKey = $state<MessageKey | null>(null);

  function gridClass(count: number): string {
    if (count === 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
    if (count === 3) return 'grid-cols-2 sm:grid-cols-3';
    return 'grid-cols-2 lg:grid-cols-4';
  }

  async function openInMeme4u(image: ImageMedia, index: number) {
    if (sendingId) return;
    sendingId = image.id;
    handoffErrorKey = null;
    try {
      const response = await fetch(image.downloadUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const name = filenameFromContentDisposition(
        response.headers.get('content-disposition'),
        `xgrab-${index + 1}.jpg`,
      );
      await sendBlobToMeme4u(blob, name);
    } catch {
      handoffErrorKey = 'handoff.failed';
      sendingId = null;
    }
  }
</script>

<div class="grid gap-2.5 sm:gap-3 {gridClass(images.length)}">
  {#each images as image, index (image.id)}
    <figure class="overflow-hidden rounded-xl border border-line bg-card">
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
        <span class="absolute top-2 left-2 rounded-md border border-line bg-card/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-accent-text">
          ORIG
        </span>
      </button>
      <figcaption class="flex flex-col gap-2 border-t border-line px-3 py-2.5 text-xs text-muted">
        <div class="min-w-0 break-words font-mono text-[11px] tabular-nums">
          IMG {String(index + 1).padStart(2, '0')} · {formatDimensions(image.width, image.height)}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <a
            href={image.downloadUrl}
            class="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-control bg-card px-2.5 font-medium text-text transition-[background-color,scale] hover:bg-code active:scale-[0.96]"
            aria-label={t('media.downloadOriginalImage', { index: index + 1 })}
          >
            <Download size={13} aria-hidden="true" /> {t('media.original')}
          </a>
          <button
            type="button"
            disabled={sendingId !== null}
            onclick={() => openInMeme4u(image, index)}
            aria-label={t('media.makeMemeAria', { index: index + 1 })}
            class="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-strong px-2.5 font-semibold text-on-accent transition-[filter,scale] hover:brightness-110 active:scale-[0.96] disabled:cursor-wait disabled:opacity-60"
          >
            {#if sendingId === image.id}
              <LoaderCircle size={13} class="animate-spin" aria-hidden="true" /> {t('media.openingMeme')}
            {:else}
              <Sticker size={13} aria-hidden="true" /> {t('media.makeMeme')}
            {/if}
          </button>
        </div>
      </figcaption>
    </figure>
  {/each}
</div>

{#if handoffErrorKey}
  <p role="alert" class="mt-2 break-words text-sm text-danger [overflow-wrap:anywhere]">{t(handoffErrorKey)}</p>
{/if}

<Lightbox {images} index={openIndex} close={() => (openIndex = null)} onMakeMeme={openInMeme4u} {sendingId} />
