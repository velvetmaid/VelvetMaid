import { readCatalog, storeCatalog } from './catalogStorage';
import { boundedText, documentLimit, fetchTimeout, jsonMime } from './contentResponse';
import type { CatalogEntry, ContentCatalog } from './catalog';
import { toRouteSlug } from '../utils/urlSlug';
import { normalizeNoteStatus } from '../utils/noteStatus';
import { sanityDataset, sanityProject } from './config';

const pageSize = 10;
const scope = `sanity:${sanityProject}/${sanityDataset}`;
const endpoint = `https://${sanityProject}.api.sanity.io/v2025-02-19/data/query/${sanityDataset}`;
const assetPrefix = `https://cdn.sanity.io/images/${sanityProject}/${sanityDataset}/`;
const projection = `{
  _id, _rev, _updatedAt, title, "slug": slug.current, collection, description, publishedAt, tags, format, noteStatus,
  "image": coverImage.asset->url, "imageAlt": coverImage.alt,
  "body": select(
    format == "markdown" && length(markdown) <= ${documentLimit} => markdown,
    format == "mdx" && length(mdx) <= ${documentLimit} => mdx
  )
}`;
const encoder = new TextEncoder();

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function toEntry(row: unknown): CatalogEntry | undefined {
  if (!isRecord(row)) return;
  const { _id, _rev, _updatedAt, title, slug, collection, description, publishedAt, tags, format, body,
    image, imageAlt } = row;
  if (typeof _id !== 'string' || !_id || /^(drafts|versions)\./.test(_id) ||
      typeof _rev !== 'string' || !_rev || typeof _updatedAt !== 'string' ||
      !Number.isFinite(Date.parse(_updatedAt)) || typeof title !== 'string' || !title.trim() ||
      typeof slug !== 'string' || (collection !== 'notes' && collection !== 'stuff') ||
      (format !== 'markdown' && format !== 'mdx') || typeof body !== 'string' ||
      !body.trim() || encoder.encode(body).length > documentLimit) return;
  const routeSlug = toRouteSlug(slug);
  if (!routeSlug) return;
  const date = typeof publishedAt === 'string' ? Date.parse(publishedAt) : NaN;
  const heroImage = typeof image === 'string' && image.startsWith(assetPrefix) ? image : undefined;
  const key = `${collection}/${routeSlug}`;
  return {
    key, id: _id, collection, path: key, source: new URL('/', location.origin),
    cmsRevision: _rev, format: format === 'mdx' ? 'mdx' : 'md',
    imageAlt: typeof imageAlt === 'string' ? imageAlt : undefined,
    document: {
      title, slug, body, heroImage, visible: true,
      description: typeof description === 'string' ? description : undefined,
      date: Number.isFinite(date) ? date : undefined,
      tags: Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string') : [],
      noteStatus: normalizeNoteStatus(row.noteStatus),
    },
  };
}

function project(rows: unknown[]) {
  const entries: CatalogEntry[] = [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const entry = toEntry(row);
    if (!entry) continue;
    entries.push(entry);
    counts.set(entry.key, (counts.get(entry.key) ?? 0) + 1);
  }
  const unique = entries.filter(({ key }) => counts.get(key) === 1);
  unique.sort((a, b) => (b.document.date ?? 0) - (a.document.date ?? 0) || a.id.localeCompare(b.id));
  return { entries: unique, skipped: rows.length - unique.length, unavailable: 0 };
}

async function query(groq: string, params: Record<string, string>): Promise<unknown> {
  const url = new URL(endpoint);
  url.searchParams.set('perspective', 'published');
  url.searchParams.set('returnQuery', 'false');
  url.searchParams.set('query', groq);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(`$${key}`, JSON.stringify(value));
  const response = await fetch(url, {
    credentials: 'omit', redirect: 'error', cache: 'no-store', signal: fetchTimeout(),
  });
  if (!response.ok) throw new Error(`Sanity returned HTTP ${response.status}.`);
  const payload: unknown = JSON.parse(await boundedText(response, 8 * 1024 * 1024, jsonMime));
  if (!isRecord(payload) || !('result' in payload)) throw new Error('Invalid Sanity query response.');
  return payload.result;
}

export function sanityCatalog(): ContentCatalog {
  let verified: ReturnType<typeof project> | undefined;
  let inFlight: ReturnType<typeof load> | undefined;

  async function load() {
    const checkedAt = Date.now();
    const rows: unknown[] = [];
    let cursor = '';
    while (true) {
      const page = await query(
        `*[_type == "entry" && _id > $cursor] | order(_id asc)[0...${pageSize}]${projection}`, { cursor },
      );
      if (!Array.isArray(page) || page.length > pageSize) throw new Error('Invalid Sanity catalog page.');
      rows.push(...page);
      if (page.length < pageSize) break;
      const last = page[page.length - 1];
      if (!isRecord(last) || typeof last._id !== 'string' || last._id === cursor) {
        throw new Error('Invalid Sanity catalog cursor.');
      }
      cursor = last._id;
    }
    const result = project(rows);
    await storeCatalog(checkedAt, { rows }, scope);
    return result;
  }

  return {
    async restore() {
      try {
        const cached = await readCatalog(scope);
        if (!cached) return;
        const snapshot: unknown = JSON.parse(cached.data);
        if (isRecord(snapshot) && Array.isArray(snapshot.rows)) return project(snapshot.rows);
      } catch {
        // A corrupt snapshot can be replaced on the next successful refresh.
      }
    },
    refresh() {
      if (!inFlight) {
        verified = undefined;
        inFlight = load().then((snapshot) => {
          verified = snapshot;
          return snapshot;
        }).finally(() => { inFlight = undefined; });
      }
      return inFlight;
    },
    async executable(entry) {
      const snapshot = verified;
      if (!snapshot?.entries.includes(entry) || entry.format !== 'mdx' || !entry.cmsRevision) {
        throw new Error('The MDX entry has not been verified.');
      }
      // The pinned project and dataset are trusted to serve executable MDX. A Sanity
      // revision identifies a document version; the fresh published query supplies its body.
      const row = await query(`*[_type == "entry" && _id == $id && _rev == $revision][0]${projection}`,
        { id: entry.id, revision: entry.cmsRevision });
      const fresh = toEntry(row);
      if (verified !== snapshot || fresh?.id !== entry.id || fresh.cmsRevision !== entry.cmsRevision ||
          fresh.key !== entry.key || fresh.format !== 'mdx') {
        throw new Error('The published Sanity revision changed. Retry to load the current entry.');
      }
      return fresh;
    },
  };
}
