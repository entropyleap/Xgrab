export type MediaKind = 'image' | 'video' | 'gif';

export interface VideoVariantSource {
  url: string;
  bitrate?: number;
  width?: number;
  height?: number;
  contentType: 'video/mp4';
}

interface MediaBase {
  id: string;
  width?: number;
  height?: number;
  altText?: string;
  previewUrl: string;
  posterUrl?: string;
  durationMs?: number;
}

export interface ImageMedia extends MediaBase {
  kind: 'image';
  originalUrl: string;
}

export interface VideoMedia extends MediaBase {
  kind: 'video';
  variants: VideoVariantSource[];
}

export interface GifMedia extends MediaBase {
  kind: 'gif';
  variants: VideoVariantSource[];
}

export type NormalizedMedia = ImageMedia | VideoMedia | GifMedia;

export interface NormalizedTweet {
  id: string;
  url: string;
  text: string;
  createdAt?: string;
  lang?: string;
  author: {
    name: string;
    screenName: string;
    avatarUrl?: string;
  };
  stats: {
    likes?: number;
    reposts?: number;
    replies?: number;
    views?: number;
  };
  media: NormalizedMedia[];
}

export interface SignedVideoVariant extends VideoVariantSource {
  downloadUrl: string;
}

export interface ImageMediaDto extends MediaBase {
  kind: 'image';
  originalUrl: string;
  downloadUrl: string;
}

export interface VideoMediaDto extends MediaBase {
  kind: 'video';
  variants: SignedVideoVariant[];
}

export interface GifMediaDto extends MediaBase {
  kind: 'gif';
  variants: SignedVideoVariant[];
  mp4DownloadUrl: string;
  gifDownloadUrl: string;
}

export type MediaDto = ImageMediaDto | VideoMediaDto | GifMediaDto;

export interface ParseResponse {
  tweet: Omit<NormalizedTweet, 'media'>;
  media: MediaDto[];
}
