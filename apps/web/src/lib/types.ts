export type MediaKind = 'image' | 'video' | 'gif';

export interface VideoVariant {
  url: string;
  bitrate?: number;
  width?: number;
  height?: number;
  contentType: 'video/mp4';
  downloadUrl: string;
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
  downloadUrl: string;
}

export interface VideoMedia extends MediaBase {
  kind: 'video';
  variants: VideoVariant[];
}

export interface GifMedia extends MediaBase {
  kind: 'gif';
  variants: VideoVariant[];
  mp4DownloadUrl: string;
  gifDownloadUrl: string;
}

export type MediaItem = ImageMedia | VideoMedia | GifMedia;

export interface ParseResponse {
  tweet: {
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
  };
  media: MediaItem[];
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

export interface PublicConfig {
  turnstileSiteKey: string | null;
}
