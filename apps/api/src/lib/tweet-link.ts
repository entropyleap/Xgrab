const TWEET_ID_PATTERN = /^\d{1,40}$/;
const STATUS_PATH_PATTERN = /(?:^|\/)status(?:es)?\/(\d{1,40})(?:\/|$)/;

function canonicalHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^(www\.|mobile\.)/, '');
}

export function isTweetUrl(input: string): boolean {
  return extractTweetId(input) !== null;
}

export function extractTweetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (TWEET_ID_PATTERN.test(trimmed)) return trimmed;

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  const host = canonicalHost(url.hostname);
  if (host !== 'x.com' && host !== 'twitter.com') return null;

  const match = STATUS_PATH_PATTERN.exec(url.pathname);
  const id = match?.[1];
  return id && TWEET_ID_PATTERN.test(id) ? id : null;
}
