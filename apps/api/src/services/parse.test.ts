import { describe, expect, it, vi } from 'vitest';
import { normalizeFxTweet, normalizeSyndicationTweet, normalizeVxTweet, resolveTweet } from './parse.js';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('tweet normalization', () => {
  it('normalizes syndication videos, keeps mp4 variants sorted by bitrate, and marks animated GIFs', () => {
    const tweet = normalizeSyndicationTweet(
      {
        __typename: 'Tweet',
        id_str: '123',
        text: 'gif test',
        user: { name: 'Example', screen_name: 'example' },
        mediaDetails: [
          {
            type: 'animated_gif',
            id_str: 'g1',
            media_url_https: 'https://pbs.twimg.com/tweet_video_thumb/example.jpg',
            original_info: { width: 500, height: 500 },
            video_info: {
              duration_millis: 3200,
              variants: [
                { content_type: 'video/mp4', bitrate: 100, url: 'https://video.twimg.com/tweet_video/low.mp4' },
                { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/tweet_video/list.m3u8' },
                { content_type: 'video/mp4', bitrate: 900, url: 'https://video.twimg.com/tweet_video/high.mp4' },
              ],
            },
          },
        ],
      },
      '123',
    );

    expect(tweet.media).toHaveLength(1);
    const media = tweet.media[0];
    if (!media || media.kind !== 'gif') throw new Error('expected gif media');
    expect(media.variants.map((variant) => variant.bitrate)).toEqual([900, 100]);
    expect(media.variants.every((variant) => variant.url.endsWith('.mp4'))).toBe(true);
  });

  it('adds name=orig to syndication photos', () => {
    const tweet = normalizeSyndicationTweet(
      {
        __typename: 'Tweet',
        id_str: '123',
        text: 'photo',
        user: { name: 'Example', screen_name: 'example' },
        mediaDetails: [
          {
            type: 'photo',
            media_url_https: 'https://pbs.twimg.com/media/example.jpg',
            original_info: { width: 1000, height: 600 },
          },
        ],
      },
      '123',
    );
    const media = tweet.media[0];
    if (!media || media.kind !== 'image') throw new Error('expected image media');
    expect(new URL(media.originalUrl).searchParams.get('name')).toBe('orig');
  });

  it('normalizes FxTwitter v2 media formats and drops m3u8 entries', () => {
    const tweet = normalizeFxTweet(
      {
        code: 200,
        status: {
          type: 'status',
          id: '123',
          url: 'https://x.com/example/status/123',
          text: 'fx video',
          author: { name: 'Example', screen_name: 'example' },
          media: {
            all: [
              {
                type: 'video',
                url: 'https://video.twimg.com/amplify_video/low.mp4',
                width: 720,
                height: 1280,
                duration: 12.5,
                formats: [
                  { url: 'https://video.twimg.com/amplify_video/list.m3u8', container: 'm3u8' },
                  { url: 'https://video.twimg.com/amplify_video/320x568/low.mp4', container: 'mp4', bitrate: 600_000 },
                  { url: 'https://video.twimg.com/amplify_video/720x1280/high.mp4', container: 'mp4', bitrate: 2_000_000 },
                ],
              },
            ],
          },
        },
      },
      '123',
    );

    const media = tweet.media[0];
    if (!media || media.kind !== 'video') throw new Error('expected video media');
    expect(media.variants).toHaveLength(2);
    expect(media.variants[0]?.bitrate).toBe(2_000_000);
    expect(media.variants.some((variant) => variant.url.includes('m3u8'))).toBe(false);
    expect(media.durationMs).toBe(12_500);
  });

  it('normalizes VxTwitter GIF media', () => {
    const tweet = normalizeVxTweet(
      {
        tweetID: '123',
        tweetURL: 'https://twitter.com/example/status/123',
        text: 'vx gif',
        user_name: 'Example',
        user_screen_name: 'example',
        media_extended: [
          {
            type: 'gif',
            url: 'https://video.twimg.com/tweet_video/example.mp4',
            size: { width: 500, height: 500 },
            duration_millis: 0,
            thumbnail_url: 'https://pbs.twimg.com/tweet_video_thumb/example.jpg',
          },
        ],
      },
      '123',
    );
    const media = tweet.media[0];
    if (!media || media.kind !== 'gif') throw new Error('expected gif media');
    expect(media.variants).toHaveLength(1);
  });

  it('canonicalizes upstream tweet URLs and drops untrusted avatars and posters', () => {
    const tweet = normalizeFxTweet(
      {
        code: 200,
        status: {
          type: 'status',
          id: '123',
          url: 'https://evil.example/phishing',
          text: 'untrusted metadata',
          author: { name: 'Example', screen_name: 'example', avatar_url: 'https://evil.example/avatar.jpg' },
          media: {
            all: [
              {
                type: 'gif',
                url: 'https://video.twimg.com/tweet_video/example.mp4',
                thumbnail_url: 'https://evil.example/poster.jpg',
              },
            ],
          },
        },
      },
      '123',
    );

    expect(tweet.url).toBe('https://x.com/example/status/123');
    expect(tweet.author.avatarUrl).toBeUndefined();
    const media = tweet.media[0];
    if (!media || media.kind !== 'gif') throw new Error('expected gif media');
    expect(media.posterUrl).toBeUndefined();
  });

  it('keeps only exact HTTPS pbs.twimg.com avatar URLs', () => {
    function avatarFor(avatarUrl: string) {
      return normalizeFxTweet(
        {
          code: 200,
          status: {
            type: 'status',
            id: '123',
            author: { screen_name: 'example', avatar_url: avatarUrl },
            media: { all: [] },
          },
        },
        '123',
      ).author.avatarUrl;
    }

    expect(avatarFor('https://pbs.twimg.com/profile_images/example.jpg')).toBe('https://pbs.twimg.com/profile_images/example.jpg');
    for (const url of [
      'http://pbs.twimg.com/profile_images/example.jpg',
      'https://sub.pbs.twimg.com/profile_images/example.jpg',
      'https://pbs.twimg.com.evil.example/profile_images/example.jpg',
      'https://user@pbs.twimg.com/profile_images/example.jpg',
      'https://pbs.twimg.com:444/profile_images/example.jpg',
    ]) {
      expect(avatarFor(url)).toBeUndefined();
    }
  });

  it('falls back from syndication to FxTwitter when the primary source fails', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://cdn.syndication.twimg.com/')) throw new Error('syndication down');
      if (url.startsWith('https://api.fxtwitter.com/')) {
        return jsonResponse({
          code: 200,
          status: {
            type: 'status',
            id: '123',
            text: 'fallback',
            author: { name: 'Fallback', screen_name: 'fallback' },
            media: { photos: [{ type: 'photo', url: 'https://pbs.twimg.com/media/fallback.jpg', width: 10, height: 10 }] },
          },
        });
      }
      throw new Error('unexpected fallback fetch');
    });

    const tweet = await resolveTweet('123', fetchMock as typeof fetch);
    expect(tweet.author.screenName).toBe('fallback');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
