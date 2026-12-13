import { extractSearchText } from '../utils/searchText';
import type { CatalogEntry } from './catalog';

export function createExternalMatcher() {
  const cache = new WeakMap<CatalogEntry['document'], Partial<Record<CatalogEntry['format'], string>>>();
  function searchText(entry: CatalogEntry) {
    let content = cache.get(entry.document);
    if (!content) {
      content = {};
      cache.set(entry.document, content);
    }
    if (content[entry.format] === undefined) {
      try {
        content[entry.format] = extractSearchText(entry.document.body, entry.format === 'mdx');
      } catch {
        // Invalid MDX can still match its validated title and description.
        content[entry.format] = '';
      }
    }
    return content[entry.format] ?? '';
  }
  return async (entries: CatalogEntry[], needle: string, limit: number, current: () => boolean) => {
    const matching: { entry: CatalogEntry; content: string }[] = [];
    let slice = performance.now();
    for (const entry of entries) {
      const content = searchText(entry);
      if ([entry.document.title, entry.document.description, content, ...entry.document.tags]
        .some((text) => text?.toLowerCase().includes(needle))) matching.push({ entry, content });
      if (matching.length === limit) break;
      if (performance.now() - slice >= 8) {
        await new Promise<void>((resolve) => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = () => {
            port1.close();
            port2.close();
            resolve();
          };
          port2.postMessage(null);
        });
        if (!current()) return [];
        slice = performance.now();
      }
    }
    return matching;
  };
}
