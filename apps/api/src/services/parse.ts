import { isWhitelistedMediaUrl } from '../lib/allowlist.js';
import { syndicationUrl } from '../lib/syndication.js';
import type {
  GifMedia,
  ImageMedia,
  NormalizedMedia,
  NormalizedTweet,
  VideoMedia,
  VideoVariantSource,
} from '../types.js';

type UnknownRecord = Record<string, unknown>;

export class TweetParseError extends Error {
  constructor(
    message: string,
    readonly reasons: string[],
  ) {
    super(message);
    this.name = 'TweetParseError';
  }
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): UnknownRecord | undefined {
  return isRecord(value) ? value : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    const parsed = asString(value);
    if (parsed) return parsed;
  }
  return undefined;
}

function firstNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    const parsed = asNumber(value);
    if (parsed !== undefined) return parsed;
  }
  return undefined;
}

function dimensionsFromUrl(url: string): { width?: number; height?: number } {
  const match = /\/(\d{2,5})x(\d{2,5})(?:\/|$)/.exec(new URL(url).pathname);
  if (!match) return {};
  return { width: Number(match[1]), height: Number(match[2]) };
}

function originalImageUrl(rawUrl: string): string {
  const url = new URL(rawUrl);
  url.searchParams.set('name', 'orig');
  return url.toString();
}

function looksLikeMp4Url(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).pathname.toLowerCase().endsWith('.mp4');
  } catch {
    return false;
  }
}

function normalizeVariants(input: unknown, fallbackWidth?: number, fallbackHeight?: number): VideoVariantSource[] {
  const variants = asArray(input)
    .map((item): VideoVariantSource | undefined => {
      const record = asRecord(item);
      if (!record) return undefined;
      const url = firstString(record.url, record.src);
      const container = asString(record.container)?.toLowerCase();
      const contentType = firstString(record.content_type, record.type, record.format)?.toLowerCase();
      if (!url || !isWhitelistedMediaUrl(url, 'gif')) return undefined;
      const looksMp4 = looksLikeMp4Url(url);
      if (container && container !== 'mp4') return undefined;
      if (contentType && !contentType.includes('mp4')) return undefined;
      if (!container && !contentType && !looksMp4) return undefined;
      const dimensions = dimensionsFromUrl(url);
      return {
        url,
        contentType: 'video/mp4',
        bitrate: asNumber(record.bitrate),
        width: firstNumber(record.width, dimensions.width, fallbackWidth),
        height: firstNumber(record.height, dimensions.height, fallbackHeight),
      };
    })
    .filter((variant): variant is VideoVariantSource => variant !== undefined);

  const seen = new Set<string>();
  return variants
    .filter((variant) => {
      if (seen.has(variant.url)) return false;
      seen.add(variant.url);
      return true;
    })
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
}

function normalizeSingleVariantUrl(rawUrl: string | undefined, fallbackWidth?: number, fallbackHeight?: number): VideoVariantSource[] {
  if (!rawUrl || !isWhitelistedMediaUrl(rawUrl, 'gif') || !looksLikeMp4Url(rawUrl)) return [];
  const dimensions = dimensionsFromUrl(rawUrl);
  return [
    {
      url: rawUrl,
      contentType: 'video/mp4',
      width: fallbackWidth ?? dimensions.width,
      height: fallbackHeight ?? dimensions.height,
    },
  ];
}

const SCREEN_NAME_PATTERN = /^[A-Za-z0-9_]{1,15}$/;

/** Upstream text is never trusted to build a URL: only a real X handle may appear in the canonical link. */
function validScreenName(value: string | undefined): string | undefined {
  return value !== undefined && SCREEN_NAME_PATTERN.test(value) ? value : undefined;
}

/** The tweet id is whatever the user asked for. An upstream that answers with another id is rejected so the next source is tried. */
function requireRequestedId(upstreamId: string | undefined, requestedId: string, source: string): string {
  if (upstreamId !== undefined && upstreamId !== requestedId) throw new Error(`${source}: response id does not match the requested tweet`);
  return requestedId;
}

function canonicalTweetUrl(screenName: string | undefined, id: string): string {
  return screenName ? `https://x.com/${screenName}/status/${id}` : `https://x.com/i/web/status/${id}`;
}

function trustedPbsImageUrl(value: unknown): string | undefined {
  const raw = asString(value)?.trim();
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'pbs.twimg.com' || url.username || url.password || (url.port && url.port !== '443')) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

function baseTweet(input: {
  id: string;
  text?: unknown;
  createdAt?: unknown;
  lang?: unknown;
  screenName?: string;
  name?: string;
  avatarUrl?: unknown;
  likes?: unknown;
  reposts?: unknown;
  replies?: unknown;
  views?: unknown;
  media: NormalizedMedia[];
}): NormalizedTweet {
  const handle = validScreenName(input.screenName);
  const screenName = handle ?? 'unknown';
  return {
    id: input.id,
    url: canonicalTweetUrl(handle, input.id),
    text: asString(input.text) ?? '',
    createdAt: asString(input.createdAt),
    lang: asString(input.lang),
    author: {
      name: input.name ?? screenName,
      screenName,
      avatarUrl: trustedPbsImageUrl(input.avatarUrl),
    },
    stats: {
      likes: asNumber(input.likes),
      reposts: asNumber(input.reposts),
      replies: asNumber(input.replies),
      views: asNumber(input.views),
    },
    media: input.media,
  };
}

export function normalizeSyndicationTweet(data: unknown, fallbackId: string): NormalizedTweet {
  const tweet = asRecord(data);
  if (!tweet || Object.keys(tweet).length === 0) throw new Error('syndication: empty response');
  if (tweet.__typename === 'TweetTombstone') throw new Error('syndication: tweet tombstone');

  const id = requireRequestedId(asString(tweet.id_str), fallbackId, 'syndication');
  const user = asRecord(tweet.user) ?? {};
  const screenName = asString(user.screen_name);
  const media: NormalizedMedia[] = [];

  for (const [index, rawItem] of asArray(tweet.mediaDetails).entries()) {
    const item = asRecord(rawItem);
    if (!item) continue;
    const type = asString(item.type);
    const originalInfo = asRecord(item.original_info) ?? {};
    const width = asNumber(originalInfo.width);
    const height = asNumber(originalInfo.height);
    const mediaUrl = asString(item.media_url_https);
    const mediaId = asString(item.id_str) ?? `${id}-${index}`;
    const altText = asString(item.ext_alt_text);

    if (type === 'photo' && mediaUrl && isWhitelistedMediaUrl(mediaUrl)) {
      media.push({
        kind: 'image',
        id: mediaId,
        width,
        height,
        altText,
        previewUrl: mediaUrl,
        originalUrl: originalImageUrl(mediaUrl),
      } satisfies ImageMedia);
      continue;
    }

    if ((type === 'video' || type === 'animated_gif') && mediaUrl) {
      const videoInfo = asRecord(item.video_info) ?? {};
      const variants = normalizeVariants(videoInfo.variants, width, height);
      if (variants.length === 0) continue;
      const common = {
        id: mediaId,
        width,
        height,
        altText,
        previewUrl: variants[0]?.url ?? mediaUrl,
        posterUrl: trustedPbsImageUrl(mediaUrl),
        durationMs: asNumber(videoInfo.duration_millis),
      };
      media.push(
        type === 'animated_gif'
          ? ({ kind: 'gif', ...common, variants } satisfies GifMedia)
          : ({ kind: 'video', ...common, variants } satisfies VideoMedia),
      );
    }
  }

  if (media.length === 0) {
    for (const [index, rawPhoto] of asArray(tweet.photos).entries()) {
      const photo = asRecord(rawPhoto);
      const url = asString(photo?.url);
      if (!url || !isWhitelistedMediaUrl(url)) continue;
      media.push({
        kind: 'image',
        id: `${id}-photo-${index}`,
        width: asNumber(photo?.width),
        height: asNumber(photo?.height),
        previewUrl: url,
        originalUrl: originalImageUrl(url),
      });
    }

    const video = asRecord(tweet.video);
    if (video) {
      const poster = asString(video.poster);
      const variants = normalizeVariants(video.variants);
      if (variants.length > 0) {
        media.push({
          kind: 'video',
          id: `${id}-video`,
          previewUrl: variants[0]?.url ?? poster ?? '',
          posterUrl: trustedPbsImageUrl(poster),
          durationMs: asNumber(video.durationMs),
          variants,
        });
      }
    }
  }

  return baseTweet({
    id,
    text: tweet.text,
    createdAt: tweet.created_at,
    lang: tweet.lang,
    screenName,
    name: asString(user.name),
    avatarUrl: user.profile_image_url_https,
    likes: tweet.favorite_count,
    reposts: tweet.retweet_count,
    replies: tweet.conversation_count,
    media,
  });
}

function normalizeFxMedia(root: UnknownRecord, tweetId: string): NormalizedMedia[] {
  const mediaRoot = asRecord(root.media) ?? {};
  const combined = asArray(mediaRoot.all);
  const items = combined.length > 0 ? combined : [...asArray(mediaRoot.photos), ...asArray(mediaRoot.videos)];
  const output: NormalizedMedia[] = [];

  for (const [index, rawItem] of items.entries()) {
    const item = asRecord(rawItem);
    if (!item) continue;
    const type = asString(item.type) ?? '';
    const url = asString(item.url);
    if (!url) continue;

    const width = asNumber(item.width);
    const height = asNumber(item.height);
    const id = asString(item.id) ?? `${tweetId}-${index}`;
    const altText = firstString(item.altText, item.alt_text);
    const thumbnail = firstString(item.thumbnail_url, item.thumbnailUrl);
    const formats = asArray(item.formats);
    const videoLike = type === 'video' || (type === 'gif' && (formats.length > 0 || url.includes('video.twimg.com') || asNumber(item.duration) !== undefined));

    if (!videoLike && isWhitelistedMediaUrl(url)) {
      output.push({
        kind: 'image',
        id,
        width,
        height,
        altText,
        previewUrl: url,
        originalUrl: originalImageUrl(url),
      });
      continue;
    }

    if (videoLike) {
      const variants = formats.length > 0 ? normalizeVariants(formats, width, height) : normalizeSingleVariantUrl(url, width, height);
      if (variants.length === 0) continue;
      const common = {
        id,
        width,
        height,
        altText,
        previewUrl: variants[0]?.url ?? url,
        posterUrl: trustedPbsImageUrl(thumbnail),
        durationMs: asNumber(item.duration) !== undefined ? Math.round((asNumber(item.duration) ?? 0) * 1000) : undefined,
      };
      output.push(
        type === 'gif'
          ? ({ kind: 'gif', ...common, variants } satisfies GifMedia)
          : ({ kind: 'video', ...common, variants } satisfies VideoMedia),
      );
    }
  }

  return output;
}

export function normalizeFxTweet(data: unknown, fallbackId: string): NormalizedTweet {
  const payload = asRecord(data);
  if (!payload) throw new Error('fxtwitter: invalid response');
  const code = asNumber(payload.code);
  if (code !== undefined && code !== 200) throw new Error(`fxtwitter: upstream code ${code}`);

  const root = asRecord(payload.status) ?? asRecord(payload.tweet) ?? payload;
  const id = requireRequestedId(asString(root.id), fallbackId, 'fxtwitter');
  if (asString(root.type) === 'tombstone' || asString(root.type) === 'unavailable') {
    throw new Error('fxtwitter: tweet unavailable');
  }

  const author = asRecord(root.author) ?? {};
  const screenName = firstString(author.screen_name, author.screenName);
  return baseTweet({
    id,
    text: root.text,
    createdAt: root.created_at,
    lang: root.lang,
    screenName,
    name: firstString(author.name, author.display_name),
    avatarUrl: firstString(author.avatar_url, author.avatarUrl),
    likes: root.likes,
    reposts: firstNumber(root.reposts, root.retweets),
    replies: root.replies,
    views: root.views,
    media: normalizeFxMedia(root, id),
  });
}

export function normalizeVxTweet(data: unknown, fallbackId: string): NormalizedTweet {
  const root = asRecord(data);
  if (!root) throw new Error('vxtwitter: invalid response');
  const id = requireRequestedId(firstString(root.tweetID, root.id), fallbackId, 'vxtwitter');
  const media: NormalizedMedia[] = [];

  for (const [index, rawItem] of asArray(root.media_extended).entries()) {
    const item = asRecord(rawItem);
    if (!item) continue;
    const type = asString(item.type);
    const url = asString(item.url);
    if (!url) continue;
    const size = asRecord(item.size) ?? {};
    const width = asNumber(size.width);
    const height = asNumber(size.height);
    const mediaId = asString(item.id_str) ?? `${id}-${index}`;
    const altText = asString(item.altText) ?? undefined;
    const thumbnail = asString(item.thumbnail_url);

    if (type === 'image' && isWhitelistedMediaUrl(url)) {
      media.push({
        kind: 'image',
        id: mediaId,
        width,
        height,
        altText,
        previewUrl: url,
        originalUrl: originalImageUrl(url),
      });
      continue;
    }

    if (type === 'video' || type === 'gif') {
      const variants = normalizeSingleVariantUrl(url, width, height);
      if (variants.length === 0) continue;
      const common = {
        id: mediaId,
        width,
        height,
        altText,
        previewUrl: variants[0]?.url ?? url,
        posterUrl: trustedPbsImageUrl(thumbnail),
        durationMs: asNumber(item.duration_millis),
      };
      media.push(
        type === 'gif'
          ? ({ kind: 'gif', ...common, variants } satisfies GifMedia)
          : ({ kind: 'video', ...common, variants } satisfies VideoMedia),
      );
    }
  }

  return baseTweet({
    id,
    text: root.text,
    createdAt: root.date,
    lang: root.lang,
    screenName: asString(root.user_screen_name),
    name: asString(root.user_name),
    likes: root.likes,
    reposts: root.retweets,
    replies: root.replies,
    media,
  });
}

async function fetchJson(url: string, fetchFn: typeof fetch, timeoutMs = 8_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(url, {
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        'user-agent': 'Xgrab/1.0 (+self-hosted media helper)',
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    try {
      return await response.json();
    } catch {
      throw new Error('non-JSON response');
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveTweet(tweetId: string, fetchFn: typeof fetch = fetch): Promise<NormalizedTweet> {
  const attempts: Array<{
    source: string;
    url: string;
    normalize: (data: unknown, id: string) => NormalizedTweet;
  }> = [
    { source: 'syndication', url: syndicationUrl(tweetId), normalize: normalizeSyndicationTweet },
    { source: 'fxtwitter', url: `https://api.fxtwitter.com/2/status/${tweetId}`, normalize: normalizeFxTweet },
    { source: 'vxtwitter', url: `https://api.vxtwitter.com/Twitter/status/${tweetId}`, normalize: normalizeVxTweet },
  ];

  const reasons: string[] = [];
  for (const attempt of attempts) {
    try {
      const data = await fetchJson(attempt.url, fetchFn);
      return attempt.normalize(data, tweetId);
    } catch (error) {
      reasons.push(`${attempt.source}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  throw new TweetParseError('无法解析该推文：它可能不存在、已删除、未公开，或上游服务暂时不可用', reasons);
}
