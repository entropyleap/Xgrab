export function stripLeadingSlashes(path: string): string {
  return path.replace(/^\/+/, '');
}

export function resolveAppPath(path: string, pageUrl: string): string {
  const resolved = new URL(stripLeadingSlashes(path), pageUrl);
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

export function appPath(path: string): string {
  const cleanPath = stripLeadingSlashes(path);
  if (typeof window === 'undefined') return `/${cleanPath}`;
  return resolveAppPath(cleanPath, window.location.href);
}

export function apiPath(path: string): string {
  return appPath(`api/${stripLeadingSlashes(path)}`);
}
