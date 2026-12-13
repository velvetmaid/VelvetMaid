import { slug as githubSlug } from 'github-slugger';
import { toRouteSlug } from '../utils/urlSlug';

export const readerPath = '/read/';
const entryPattern = /^entries\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const entryFilePattern = /^entries\/.+\.mdx?$/;

export function parseReaderEntry(url: URL) {
  if (url.pathname !== readerPath && url.pathname !== readerPath.slice(0, -1)) return;
  const key = url.searchParams.get('entry');
  return key && entryPattern.test(key) ? key : undefined;
}

export function readerHref(key: string, fragment = '') {
  return `${readerPath}?entry=${key}${fragment}`;
}

export function fileId(path: string, customSlug?: string) {
  if (!entryFilePattern.test(path)) return;
  const [, ...segments] = path.replace(/\.mdx?$/, '').split('/');
  const pathSlug = segments.map((segment) => githubSlug(segment)).join('/').replace(/\/index$/, '');
  return customSlug || pathSlug;
}

export function entryKey(id: string | undefined) {
  const slug = toRouteSlug(id);
  return slug ? `entries/${slug}` : undefined;
}

export function scrollToHeading() {
  if (!location.hash) return;
  try {
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  } catch {
    // Malformed URL encoding cannot identify a heading.
  }
}
