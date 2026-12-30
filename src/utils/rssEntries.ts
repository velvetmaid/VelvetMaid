import { toRouteSlug } from './urlSlug.ts';

export type FeedEntry = {
  title: string;
  description?: string;
  pubDate?: Date;
  link: string;
  categories: string[];
  guid: string;
  permalink: boolean;
};

type LocalEntry = {
  href: string;
  entry: { data: {
    title: string; description?: string; pubDate?: Date; public: boolean; tags: string[];
  } };
};

export function combineFeedEntries(
  local: LocalEntry[], sanity: Record<string, unknown>[],
  site: URL, project: string, dataset: string, now = Date.now(),
): FeedEntry[] {
  const entries: FeedEntry[] = [];
  for (const { href, entry: { data } } of local) {
    const date = data.pubDate;
    if (!data.public || !data.title.trim() ||
        (date !== undefined && (!Number.isFinite(date.valueOf()) || date.valueOf() > now))) continue;
    const link = new URL(href, site).href;
    entries.push({
      title: data.title, description: data.description, pubDate: date,
      link, categories: data.tags, guid: link, permalink: true,
    });
  }
  // Count route conflicts before date/visibility filtering, as the runtime reader does.
  const counts = new Map<string, number>();
  const candidates = sanity.filter((row) =>
    typeof row._id === 'string' && row._id && !/^(drafts|versions)\./.test(row._id) &&
    typeof row._rev === 'string' && row._rev &&
    typeof row._updatedAt === 'string' && Number.isFinite(Date.parse(row._updatedAt)) &&
    typeof row.title === 'string' && row.title.trim() &&
    typeof row.slug === 'string' && row.readable === true);
  for (const row of candidates) {
    const slug = toRouteSlug(row.slug as string);
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  for (const row of candidates) {
    const slug = toRouteSlug(row.slug as string);
    const hasDate = row.publishedAt !== undefined && row.publishedAt !== null;
    const date = typeof row.publishedAt === 'string' ? Date.parse(row.publishedAt) : NaN;
    if (!slug || counts.get(slug) !== 1 ||
        (hasDate && (!Number.isFinite(date) || date > now))) continue;
    entries.push({
      title: row.title as string,
      description: typeof row.description === 'string' ? row.description : undefined,
      pubDate: hasDate ? new Date(date) : undefined,
      link: new URL(`/read/?entry=entries/${slug}`, site).href,
      categories: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === 'string') : [],
      guid: `urn:velvetmaid:sanity:${project}:${dataset}:${encodeURIComponent(row._id as string)}`,
      permalink: false,
    });
  }
  entries.sort((a, b) => {
    if (Boolean(a.pubDate) !== Boolean(b.pubDate)) return a.pubDate ? -1 : 1;
    return (b.pubDate?.valueOf() ?? 0) - (a.pubDate?.valueOf() ?? 0) ||
      a.guid.localeCompare(b.guid);
  });
  const links = new Set<string>();
  const guids = new Set<string>();
  return entries.filter(({ link, guid }) => {
    if (links.has(link) || guids.has(guid)) return false;
    links.add(link);
    guids.add(guid);
    return true;
  });
}

export function feedItem(entry: FeedEntry) {
  const escape = (text: string) => text.replace(/[<>&"']/g, (char) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]!);
  return {
    title: entry.title, description: entry.description,
    ...(entry.pubDate ? { pubDate: entry.pubDate } : {}),
    link: entry.link, categories: entry.categories,
    customData: `<guid isPermaLink="${entry.permalink}">${escape(entry.guid)}</guid>`,
  };
}
