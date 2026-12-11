export type Locale = 'en' | 'zh';

const SHARED_STORAGE_KEY = 'tools37-locale';
const STORAGE_KEY = 'xgrab-locale';

const en = {
  'meta.title': 'Xgrab — Save X Media',
  'nav.skipToContent': 'Skip to content',
  'nav.home': 'Xgrab home',
  'nav.toolsSwitcher': 'Switch tool',
  'locale.switchToChinese': 'Switch to Chinese',
  'locale.switchToEnglish': 'Switch to English',
  'theme.toLight': 'Switch to light mode',
  'theme.toDark': 'Switch to dark mode',

  'hero.titleA': 'Save images, videos,',
  'hero.titleB': 'and GIFs from X',
  'hero.subtitleA': 'Paste a public X post link. Media appears below.',
  'hero.subtitleB': 'Download links stay valid for 5 minutes.',

  'form.tweetUrl': 'X/Twitter post URL',
  'action.clearInput': 'Clear input',
  'action.pasteLink': 'Paste link from clipboard',
  'action.paste': 'Paste',
  'action.parse': 'Parse',
  'action.parsing': 'Parsing',

  'turnstile.container': 'Cloudflare human verification',
  'verification.timeout': 'The human check timed out. Reload the check and try again.',
  'verification.error': 'Unable to load the human check. Check your network or ad blocker and try again.',
  'verification.interactive': 'Complete the human check below. Parsing will start automatically afterward.',
  'verification.loadingConfig': 'Confirming the human-check configuration. Parsing will start automatically…',
  'verification.loadingWidget': 'Loading the human check. Parsing will start automatically…',
  'verification.verifying': 'Completing the invisible human check. Parsing will start automatically…',
  'verification.ready': 'Verification passed. Starting parsing…',
  'verification.reload': 'Reload verification',

  'client.emptyUrl': 'Paste an X/Twitter post link first.',
  'client.invalidUrl': 'Enter a valid post URL containing x.com or twitter.com and /status/ followed by numbers.',
  'client.parseFailed': 'Unable to parse this post. Try again later.',
  'client.loadingDetails': 'Parsing the post and media variants…',
  'clipboard.unsupported': 'This browser does not allow direct clipboard access. Paste the link manually.',
  'clipboard.empty': 'The clipboard is empty.',
  'clipboard.notTweet': 'The clipboard does not contain a valid post link.',
  'clipboard.denied': 'The browser denied clipboard access. Paste the link manually.',

  'result.likes': 'Likes',
  'result.reposts': 'Reposts',
  'result.replies': 'Replies',
  'result.views': 'Views',
  'result.mediaFiles': 'Media files',
  'result.itemCount.one': '{count} item',
  'result.itemCount.other': '{count} items',
  'result.emptyMedia': 'No downloadable images, videos, or GIFs were detected in this post.',
  'result.loading': 'Loading parsed results',

  'format.unknownBitrate': 'Unknown bitrate',
  'format.unknownDimensions': 'Unknown dimensions',
  'format.unknownDuration': 'Unknown duration',

  'media.previewImage': 'Preview image {index}',
  'media.tweetImage': 'Post image {index}',
  'media.downloadOriginalImage': 'Download original image {index}',
  'media.original': 'Original',
  'media.downloadOriginal': 'Download original',
  'media.originalImageAlt': 'Original post image',
  'media.makeMeme': 'Make a meme',
  'media.makeMemeAria': 'Open image {index} in meme4u',
  'media.openingMeme': 'Opening…',

  'lightbox.closePreview': 'Close preview',
  'lightbox.originalPreview': 'Original image preview',

  'video.selectQuality': 'Select video quality',
  'video.downloadQuality': 'Download this quality',

  'gif.playPreview': 'Play GIF preview',
  'gif.pausePreview': 'Pause GIF preview',
  'gif.summary': 'Muted looping preview · GIF conversion up to 720px / 15fps',
  'gif.downloadMp4': 'Download original MP4',
  'gif.convert': 'Convert to real .gif',
  'gif.converting': 'Converting…',
  'gif.convertingDetail': 'The server is converting with the ffmpeg palette. This usually takes a few seconds.',
  'gif.makeMeme': 'Make a meme',
  'gif.preparingMeme': 'Preparing GIF…',
  'handoff.failed': 'Could not send this media to meme4u. Download it and drop it into meme4u instead.',

  'footer.disclaimer': 'For personal backup of media from public posts only. Respect the original creators’ copyright and do not redistribute without permission. This site does not store media files and is not affiliated with X Corp.',
  'footer.github': 'Open-source repository / feedback',

  'apiError.invalidUrl': 'Enter a valid public X/Twitter post URL.',
  'apiError.invalidJson': 'The request was malformed. Refresh the page and try again.',
  'apiError.payloadTooLarge': 'The request is too large.',
  'apiError.rateLimited': 'Too many requests. Wait a moment and try again.',
  'apiError.turnstileRequired': 'Complete the human check and try again.',
  'apiError.turnstileFailed': 'The human check did not pass. Reload the check and try again.',
  'apiError.turnstileUnavailable': 'The human-check service is temporarily unavailable. Try again later.',
  'apiError.turnstileTimeout': 'The human check timed out. Try again.',
  'apiError.tweetParseFailed': 'Unable to parse this post. Check that it is public and try again later.',
  'apiError.gifBusy': 'GIF conversion is busy. Try again in a moment.',
  'apiError.gifTooLarge': 'This GIF is too large to convert.',
  'apiError.gifFailed': 'Unable to convert the GIF. Try again later.',
  'apiError.downloadInvalid': 'This download link has expired or is invalid. Parse the post again.',
  'apiError.downloadUnavailable': 'Unable to download this media right now. Parse the post again or try later.',
  'apiError.notFound': 'The requested resource was not found.',
  'apiError.internal': 'The server is temporarily unable to complete the request. Try again later.',
} as const;

export type MessageKey = keyof typeof en;

const zh: Record<MessageKey, string> = {
  'meta.title': 'Xgrab — X 媒体保存',
  'nav.skipToContent': '跳到内容',
  'nav.home': 'Xgrab 首页',
  'nav.toolsSwitcher': '切换工具',
  'locale.switchToChinese': '切换到中文',
  'locale.switchToEnglish': '切换到英文',
  'theme.toLight': '切换到浅色模式',
  'theme.toDark': '切换到深色模式',

  'hero.titleA': '保存 X 上的图片、',
  'hero.titleB': '视频和 GIF',
  'hero.subtitleA': '粘贴公开推文链接，媒体会在下方展开。',
  'hero.subtitleB': '下载链接 5 分钟内有效。',

  'form.tweetUrl': 'X/Twitter 推文链接',
  'action.clearInput': '清空输入',
  'action.pasteLink': '粘贴剪贴板链接',
  'action.paste': '粘贴',
  'action.parse': '解析',
  'action.parsing': '解析中',

  'turnstile.container': 'Cloudflare 人机验证',
  'verification.timeout': '人机验证超时，请重新加载验证后再试。',
  'verification.error': '人机验证加载失败，请检查网络或广告拦截插件后重试。',
  'verification.interactive': '请完成下方人机验证，通过后将自动开始解析。',
  'verification.loadingConfig': '正在确认人机验证配置，完成后会自动解析…',
  'verification.loadingWidget': '正在加载人机验证，完成后会自动解析…',
  'verification.verifying': '正在完成无感人机验证，通过后将自动解析…',
  'verification.ready': '验证已通过，正在开始解析…',
  'verification.reload': '重新加载验证',

  'client.emptyUrl': '先粘贴一条 X/Twitter 推文链接。',
  'client.invalidUrl': '这不是有效的推文链接。链接里应包含 x.com 或 twitter.com，以及 /status/数字。',
  'client.parseFailed': '解析失败，请稍后再试。',
  'client.loadingDetails': '正在解析推文与媒体变体…',
  'clipboard.unsupported': '当前浏览器不允许直接读取剪贴板，请手动粘贴。',
  'clipboard.empty': '剪贴板是空的。',
  'clipboard.notTweet': '剪贴板内容不是有效的推文链接。',
  'clipboard.denied': '浏览器拒绝了剪贴板权限，请手动粘贴。',

  'result.likes': '喜欢',
  'result.reposts': '转帖',
  'result.replies': '回复',
  'result.views': '浏览',
  'result.mediaFiles': '媒体文件',
  'result.itemCount.one': '{count} 项',
  'result.itemCount.other': '{count} 项',
  'result.emptyMedia': '这条推文里没有检测到可下载的图片、视频或 GIF。',
  'result.loading': '正在加载解析结果',

  'format.unknownBitrate': '码率未知',
  'format.unknownDimensions': '尺寸未知',
  'format.unknownDuration': '时长未知',

  'media.previewImage': '预览第 {index} 张图片',
  'media.tweetImage': '推文图片 {index}',
  'media.downloadOriginalImage': '下载第 {index} 张原图',
  'media.original': '原图',
  'media.downloadOriginal': '下载原图',
  'media.originalImageAlt': '推文原图',
  'media.makeMeme': '做成梗图',
  'media.makeMemeAria': '在 meme4u 中编辑第 {index} 张图片',
  'media.openingMeme': '正在打开…',

  'lightbox.closePreview': '关闭预览',
  'lightbox.originalPreview': '原图预览',

  'video.selectQuality': '选择视频清晰度',
  'video.downloadQuality': '下载此清晰度',

  'gif.playPreview': '播放 GIF 预览',
  'gif.pausePreview': '暂停 GIF 预览',
  'gif.summary': '静音循环预览 · 转码最高 720px / 15fps',
  'gif.downloadMp4': '下载原版 MP4',
  'gif.convert': '转为真 .gif',
  'gif.converting': '正在转码…',
  'gif.convertingDetail': '服务器正在用 ffmpeg 调色板转码，通常需要几秒。',
  'gif.makeMeme': '做成梗图',
  'gif.preparingMeme': '正在准备 GIF…',
  'handoff.failed': '暂时无法发送到 meme4u，请先下载后拖入 meme4u 编辑。',

  'footer.disclaimer': '仅限个人备份公开推文内容。请尊重原作者版权，勿未经授权二次分发。本站不存储任何媒体文件，与 X Corp. 无关。',
  'footer.github': '开源仓库 / 反馈',

  'apiError.invalidUrl': '请输入有效的 X/Twitter 公开推文链接。',
  'apiError.invalidJson': '请求格式异常，请刷新页面后重试。',
  'apiError.payloadTooLarge': '请求体过大。',
  'apiError.rateLimited': '请求太频繁了，请稍后再试。',
  'apiError.turnstileRequired': '请先完成人机验证后再解析。',
  'apiError.turnstileFailed': '人机验证未通过，请重新加载验证后重试。',
  'apiError.turnstileUnavailable': '人机验证服务暂时不可用，请稍后再试。',
  'apiError.turnstileTimeout': '人机验证超时，请稍后再试。',
  'apiError.tweetParseFailed': '暂时无法解析这条推文。请确认推文公开存在，并稍后再试。',
  'apiError.gifBusy': 'GIF 转码队列已满，请稍后再试。',
  'apiError.gifTooLarge': '这个 GIF 超出可转码大小。',
  'apiError.gifFailed': 'GIF 转码失败，请稍后再试。',
  'apiError.downloadInvalid': '下载链接已过期或无效，请重新解析推文。',
  'apiError.downloadUnavailable': '暂时无法下载该媒体，请重新解析或稍后再试。',
  'apiError.notFound': '请求的资源不存在。',
  'apiError.internal': '服务器暂时无法完成请求，请稍后再试。',
};

const messages: Record<Locale, Record<MessageKey, string>> = { en, zh };

export const translations: Readonly<Record<Locale, Record<MessageKey, string>>> = messages;

export function resolveLocale(storedValue: string | null | undefined, languages: readonly string[]): Locale {
  if (storedValue === 'en' || storedValue === 'zh') return storedValue;
  for (const language of languages) {
    const normalized = language.trim().toLowerCase();
    if (normalized.startsWith('zh')) return 'zh';
    if (normalized.startsWith('en')) return 'en';
  }
  return 'en';
}

function readStoredLocale(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(SHARED_STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function browserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

export const i18n = $state({
  locale: resolveLocale(readStoredLocale(), browserLanguages()),
});

export function t(key: MessageKey, params: Record<string, string | number> = {}, locale: Locale = i18n.locale): string {
  const template = messages[locale][key] ?? messages.en[key];
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export function localeForIntl(locale: Locale = i18n.locale): string {
  return locale === 'zh' ? 'zh-CN' : 'en';
}

export function turnstileLanguage(locale: Locale = i18n.locale): 'zh-cn' | 'en' {
  return locale === 'zh' ? 'zh-cn' : 'en';
}

export function itemCount(count: number): string {
  const plural = new Intl.PluralRules(localeForIntl()).select(count);
  return t(plural === 'one' ? 'result.itemCount.one' : 'result.itemCount.other', { count });
}

export function applyLocaleDocument(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = localeForIntl();
  document.title = t('meta.title');
}

export function setLocale(locale: Locale): void {
  i18n.locale = locale;
  try {
    localStorage.setItem(SHARED_STORAGE_KEY, locale);
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
  }
  applyLocaleDocument();
}
