import { getCollection } from 'astro:content';
import { toRouteSlug } from './urlSlug';

const entries = await getCollection('entries', ({ data }) => data.public);
const slugs = new Set<string>();

export const localEntries = entries.map((entry) => {
  const slug = toRouteSlug(entry.id);
  const href = `/entries/${slug}/`;
  if (!slug || slugs.has(slug)) throw new Error(`Invalid or duplicate entry route: ${href} (${entry.filePath})`);
  slugs.add(slug);
  return { entry, slug, href };
}).sort((a, b) =>
  (b.entry.data.pubDate?.valueOf() ?? 0) - (a.entry.data.pubDate?.valueOf() ?? 0) ||
  a.entry.id.localeCompare(b.entry.id),
);
