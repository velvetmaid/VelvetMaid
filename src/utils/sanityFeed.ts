import { boundedText, documentLimit, jsonMime } from '../runtime/contentResponse.ts';

const pageSize = 100;
// Body availability is checked in Sanity; neither Markdown nor MDX is returned.
const projection = `{
  _id, _rev, _updatedAt, title, "slug": slug.current, description, publishedAt, tags,
  "readable": select(
    format == "markdown" => defined(markdown) && length(markdown) > 0 && length(markdown) <= ${documentLimit},
    format == "mdx" => defined(mdx) && length(mdx) > 0 && length(mdx) <= ${documentLimit},
    false
  )
}`;

export async function fetchSanityFeed(
  project: string, dataset: string, fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  let cursor = '';
  while (true) {
    const url = new URL(`https://${project}.api.sanity.io/v2025-02-19/data/query/${dataset}`);
    url.searchParams.set('perspective', 'published');
    url.searchParams.set('returnQuery', 'false');
    url.searchParams.set('query',
      `*[_type == "entry" && _id > $cursor && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(_id asc)[0...${pageSize}]${projection}`);
    url.searchParams.set('$cursor', JSON.stringify(cursor));
    let page: Record<string, unknown>[] | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetcher(url, {
          credentials: 'omit', redirect: 'error', cache: 'no-store',
          signal: AbortSignal.timeout(12_000),
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`Sanity RSS returned HTTP ${response.status}.`);
        }
        const payload = JSON.parse(await boundedText(response, 2 * 1024 * 1024, jsonMime));
        if (!Array.isArray(payload?.result) || payload.result.length > pageSize ||
            payload.result.some((row: unknown) => !row || typeof row !== 'object' ||
              Array.isArray(row) || typeof (row as Record<string, unknown>)._id !== 'string')) {
          throw new Error('Invalid Sanity RSS response.');
        }
        page = payload.result;
        break;
      } catch (error) {
        if (attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    if (!page) throw new Error('Sanity RSS fetch failed.');
    for (const row of page) {
      if ((row._id as string) <= cursor) throw new Error('Invalid Sanity RSS pagination.');
      cursor = row._id as string;
      rows.push(row);
    }
    if (page.length < pageSize) return rows;
  }
}
