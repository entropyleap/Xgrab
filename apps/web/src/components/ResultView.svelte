<script lang="ts">
  import { formatCount, formatDate } from '../lib/format';
  import { itemCount, t } from '../lib/i18n.svelte';
  import type { GifMedia, ImageMedia, MediaItem, ParseResponse, VideoMedia } from '../lib/types';
  import GifCard from './GifCard.svelte';
  import PhotoGrid from './PhotoGrid.svelte';
  import VideoCard from './VideoCard.svelte';

  interface Props {
    result: ParseResponse;
  }

  let { result }: Props = $props();

  const isImage = (media: MediaItem): media is ImageMedia => media.kind === 'image';
  const isVideo = (media: MediaItem): media is VideoMedia => media.kind === 'video';
  const isGif = (media: MediaItem): media is GifMedia => media.kind === 'gif';

  let images = $derived(result.media.filter(isImage));
  let videos = $derived(result.media.filter(isVideo));
  let gifs = $derived(result.media.filter(isGif));
</script>

<section class="mx-auto mt-6 w-full max-w-5xl px-4 pb-14 sm:mt-8 sm:px-5 sm:pb-16">
  <div class="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-raised)]">
    <header class="border-b border-line p-4 sm:p-5">
      <div class="mb-4 flex items-start gap-3">
        {#if result.tweet.author.avatarUrl}
          <img src={result.tweet.author.avatarUrl} alt="" class="h-10 w-10 shrink-0 rounded-full border border-line object-cover" />
        {:else}
          <div class="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-code font-mono text-xs text-muted">X</div>
        {/if}
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span class="font-semibold">{result.tweet.author.name}</span>
            <span class="font-mono text-xs text-muted">@{result.tweet.author.screenName}</span>
            {#if result.tweet.createdAt}
              <time class="font-mono text-xs tabular-nums text-muted">{formatDate(result.tweet.createdAt)}</time>
            {/if}
          </div>
          <a href={result.tweet.url} target="_blank" rel="noreferrer" class="mt-1 block break-all font-mono text-xs text-accent-text [overflow-wrap:anywhere] hover:underline">
            {result.tweet.url}
          </a>
        </div>
      </div>

      {#if result.tweet.text}
        <p class="max-w-[72ch] break-words whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{result.tweet.text}</p>
      {/if}

      <dl class="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 font-mono text-[11px] tabular-nums text-muted">
        <div><dt class="inline">{t('result.likes')}</dt> <dd class="inline text-text">{formatCount(result.tweet.stats.likes)}</dd></div>
        <div><dt class="inline">{t('result.reposts')}</dt> <dd class="inline text-text">{formatCount(result.tweet.stats.reposts)}</dd></div>
        <div><dt class="inline">{t('result.replies')}</dt> <dd class="inline text-text">{formatCount(result.tweet.stats.replies)}</dd></div>
        <div><dt class="inline">{t('result.views')}</dt> <dd class="inline text-text">{formatCount(result.tweet.stats.views)}</dd></div>
      </dl>
    </header>

    <div class="p-3 sm:p-4">
      <div class="mb-3 flex items-baseline justify-between">
        <h2 class="text-sm font-semibold">{t('result.mediaFiles')}</h2>
        <span class="font-mono text-[11px] tabular-nums text-muted">{itemCount(result.media.length)}</span>
      </div>

      {#if result.media.length === 0}
        <div class="rounded-xl border border-dashed border-line bg-bg px-4 py-8 text-center text-sm text-muted">
          {t('result.emptyMedia')}
        </div>
      {:else}
        <div class="space-y-4">
          {#if images.length > 0}
            <PhotoGrid {images} />
          {/if}

          {#each videos as video, index (video.id)}
            <VideoCard media={video} {index} />
          {/each}

          {#each gifs as gif, index (gif.id)}
            <GifCard media={gif} {index} />
          {/each}
        </div>
      {/if}
    </div>
  </div>
</section>
