import { buildSignedPath } from '../lib/signing.js';
import { extensionFromUrl, safeFilename } from '../lib/filename.js';
import type { MediaDto, NormalizedMedia, NormalizedTweet, ParseResponse, SignedVideoVariant } from '../types.js';

function signVariants(media: Extract<NormalizedMedia, { kind: 'video' | 'gif' }>, secret: string, filenameStem: string): SignedVideoVariant[] {
  return media.variants.map((variant, index) => ({
    ...variant,
    downloadUrl: buildSignedPath({
      action: 'download',
      url: variant.url,
      filename: safeFilename([filenameStem, variant.width && variant.height ? `${variant.width}x${variant.height}` : undefined, index + 1], '.mp4'),
      secret,
    }),
  }));
}

function signMedia(media: NormalizedMedia, secret: string, tweet: NormalizedTweet, index: number): MediaDto {
  const filenameStem = safeFilename(['xgrab', tweet.author.screenName, tweet.id, index + 1], '').replace(/\.$/, '');

  if (media.kind === 'image') {
    return {
      ...media,
      downloadUrl: buildSignedPath({
        action: 'download',
        url: media.originalUrl,
        filename: safeFilename([filenameStem], extensionFromUrl(media.originalUrl, '.jpg')),
        secret,
      }),
    };
  }

  const variants = signVariants(media, secret, filenameStem);
  if (media.kind === 'video') {
    return { ...media, variants };
  }

  const bestVariant = media.variants[0];
  const mp4Url = bestVariant?.url ?? media.previewUrl;
  return {
    ...media,
    variants,
    mp4DownloadUrl: buildSignedPath({
      action: 'download',
      url: mp4Url,
      filename: safeFilename([filenameStem, 'original'], '.mp4'),
      secret,
    }),
    gifDownloadUrl: buildSignedPath({
      action: 'gif',
      url: mp4Url,
      filename: safeFilename([filenameStem], '.gif'),
      secret,
    }),
  };
}

export function toParseResponse(tweet: NormalizedTweet, secret: string): ParseResponse {
  const { media, ...publicTweet } = tweet;
  return {
    tweet: publicTweet,
    media: media.map((item, index) => signMedia(item, secret, tweet, index)),
  };
}
