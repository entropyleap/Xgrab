<script lang="ts">
  import { Download, LoaderCircle, Sticker, X } from '@lucide/svelte';
  import { tick } from 'svelte';
  import { formatDimensions } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import type { ImageMedia } from '../lib/types';

  interface Props {
    images: ImageMedia[];
    index: number | null;
    close: () => void;
    onMakeMeme?: (image: ImageMedia, index: number) => void;
    sendingId?: string | null;
  }

  let { images, index, close, onMakeMeme, sendingId = null }: Props = $props();
  let image = $derived(index === null ? undefined : images[index]);
  let dialogElement = $state<HTMLElement>();
  let closeButton = $state<HTMLButtonElement>();
  let restoreElement: HTMLElement | null = null;
  let open = $state(false);

  $effect(() => {
    if (image && !open) {
      open = true;
      restoreElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      void tick().then(() => closeButton?.focus());
    } else if (!image && open) {
      open = false;
      restoreElement?.focus();
      restoreElement = null;
    }
  });

  function handleKeydown(event: KeyboardEvent) {
    if (!image) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab' || !dialogElement) return;

    const focusable = Array.from(dialogElement.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if image}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
    <button type="button" aria-label={t('lightbox.closePreview')} onclick={close} class="absolute inset-0 cursor-default bg-black/72"></button>
    <div
      class="relative z-10 flex max-h-full w-full max-w-6xl min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-raised)]"
      bind:this={dialogElement}
      role="dialog"
      aria-modal="true"
      aria-label={t('lightbox.originalPreview')}
      tabindex="-1"
    >
      <div class="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2 sm:h-12 sm:flex-nowrap sm:py-0">
        <div class="min-w-0 break-words font-mono text-xs tabular-nums text-muted">
          IMG {index !== null ? String(index + 1).padStart(2, '0') : '—'} · {formatDimensions(image.width, image.height)}
        </div>
        <div class="flex shrink-0 items-center gap-2">
          {#if onMakeMeme && index !== null}
            <button
              type="button"
              disabled={sendingId !== null}
              onclick={() => onMakeMeme(image, index)}
              class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-strong px-3 text-xs font-semibold text-on-accent transition-[filter,scale] hover:brightness-110 active:scale-[0.96] disabled:cursor-wait disabled:opacity-60 sm:h-8"
            >
              {#if sendingId === image.id}
                <LoaderCircle size={14} class="animate-spin" aria-hidden="true" /> {t('media.openingMeme')}
              {:else}
                <Sticker size={14} aria-hidden="true" /> {t('media.makeMeme')}
              {/if}
            </button>
          {/if}
          <a
            href={image.downloadUrl}
            class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-control px-2.5 text-xs font-medium text-text transition-[background-color,scale] hover:bg-code active:scale-[0.96] sm:h-8"
          >
            <Download size={14} aria-hidden="true" /><span class="sm:hidden">{t('media.original')}</span><span class="hidden sm:inline">{t('media.downloadOriginal')}</span>
          </a>
          <button
            bind:this={closeButton}
            type="button"
            onclick={close}
            aria-label={t('lightbox.closePreview')}
            class="icon-btn"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="grid min-h-0 flex-1 place-items-center overflow-auto bg-bg p-2 sm:p-3">
        <img src={image.originalUrl} alt={image.altText ?? t('media.originalImageAlt')} class="max-h-[78vh] max-w-full object-contain" />
      </div>
    </div>
  </div>
{/if}
