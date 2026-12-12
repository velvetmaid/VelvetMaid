import { fileId, fileKey } from './readerRoutes';
import { parseDocument } from './runtimeDocument';
import { readCatalog, storeCatalog } from './catalogStorage';
import { boundedText, documentLimit, documentMime, fetchTimeout, jsonMime, RejectedContent } from './contentResponse';
import type { CatalogEntry, ContentCatalog, ContentDocument } from './catalog';

type TreeFile = { path: string; sha: string; type: string; mode: string; size?: number };
type Tree = { sha: string; files: TreeFile[] };
type CachedDocument = { document: ContentDocument } | { invalid: true } | { hidden: true };
type Snapshot = { scope: string; commit: string; tree: Tree; blobs: [string, CachedDocument][] };

const shaPattern = /^[a-f0-9]{40}$/;
const requestOptions = { credentials: 'omit', redirect: 'error' } as const;
const candidateLimit = 1000;

function isCatalogFile(value: unknown): value is TreeFile {
  if (!value || typeof value !== 'object') return false;
  const { type, mode, sha, path } = value as Partial<TreeFile>;
  return type === 'blob' && typeof mode === 'string' && /^100(644|755)$/.test(mode) &&
    typeof sha === 'string' && shaPattern.test(sha) && typeof path === 'string' &&
    /^(notes|stuff)\/.+\.mdx?$/.test(path) && path.split('/').every((part) => part && !part.startsWith('.'));
}

export function githubCatalog(repository: string, branch: string): ContentCatalog {
  if (!/^[\w-]+\/[\w.-]+$/.test(repository) || repository.endsWith('/.') ||
      repository.endsWith('/..') || !branch.trim()) {
    throw new Error('Configure a public GitHub repository as owner/repo and specify a branch.');
  }

  const api = new URL('https://api.github.com/');
  const raw = new URL('https://raw.githubusercontent.com/');
  const scope = `${api.href}${repository}@${branch}`;
  const cooldownKey = `runtime-mdx:cooldown:${scope}`;
  let cachedTree: Tree | undefined;
  let blobs = new Map<string, CachedDocument>();
  let rateLimitedUntil = 0;
  let savedCommit = '';
  let savedAt = 0;
  let inFlight: ReturnType<typeof load> | undefined;
  let verified: Awaited<ReturnType<typeof load>> | undefined;
  const checkedBodies = new WeakMap<ContentDocument, ContentDocument>();
  try {
    rateLimitedUntil = Number(sessionStorage.getItem(cooldownKey)) || 0;
  } catch {
    // The page can still enforce the cooldown in memory.
  }

  function sourceUrl(commit: string, path: string) {
    return new URL(`${repository}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`, raw);
  }

  function project(commit: string, tree: Tree, documents: Map<string, CachedDocument>) {
    const entries: CatalogEntry[] = [];
    let skipped = 0;
    let unavailable = 0;
    const counts = new Map<string, number>();
    for (const { path, sha } of tree.files) {
      const result = documents.get(sha);
      if (!result) {
        unavailable++;
        continue;
      }
      if ('hidden' in result) continue;
      if ('invalid' in result) {
        skipped++;
        continue;
      }
      const { document } = result;
      const id = fileId(path, document.slug);
      const key = fileKey(path, id);
      if (!id || !key) {
        skipped++;
        continue;
      }
      entries.push({
        key, id, collection: path.split('/')[0] as CatalogEntry['collection'], path, source: sourceUrl(commit, path), sha,
        document, format: path.endsWith('.mdx') ? 'mdx' : 'md',
      });
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const unique = entries.filter(({ key }) => counts.get(key) === 1);
    unique.sort((a, b) => (b.document.date ?? 0) - (a.document.date ?? 0) || a.id.localeCompare(b.id));
    return { commit, entries: unique, skipped: skipped + entries.length - unique.length, unavailable };
  }

  async function restore() {
    try {
      const cached = await readCatalog();
      if (!cached) return;
      const snapshot: Snapshot = JSON.parse(cached.data);
      if (snapshot.scope !== scope || !shaPattern.test(snapshot.commit) ||
          !shaPattern.test(snapshot.tree?.sha) || !Array.isArray(snapshot.tree?.files) ||
          snapshot.tree.files.length > candidateLimit || !snapshot.tree.files.every(isCatalogFile) ||
          !Array.isArray(snapshot.blobs) || snapshot.blobs.length > candidateLimit) return;
      const restored = new Map(snapshot.blobs);
      for (const [sha, value] of restored) {
        if (!shaPattern.test(sha) || !value || typeof value !== 'object') return;
        if ('document' in value && (typeof value.document?.title !== 'string' ||
            typeof value.document.body !== 'string' || !Array.isArray(value.document.tags))) return;
        if (!('document' in value) && !('invalid' in value) && !('hidden' in value)) return;
      }
      const result = project(snapshot.commit, snapshot.tree, restored);
      // Restore document bodies for browsing. The next refresh must obtain a verified tree from GitHub.
      blobs = restored;
      savedCommit = snapshot.commit;
      savedAt = cached.checkedAt;
      return result;
    } catch {
      // A missing, expired, or corrupt snapshot never blocks network discovery.
    }
  }

  async function requestApi(path: string, cache: RequestCache) {
    if (rateLimitedUntil > Date.now()) {
      throw new Error(`GitHub rate limit reached. Retry after ${new Date(rateLimitedUntil).toLocaleTimeString()}.`);
    }
    const response = await fetch(new URL(`repos/${repository}/${path}`, api), {
      ...requestOptions, cache, headers: { Accept: 'application/vnd.github+json' },
      signal: fetchTimeout(),
    });
    const retryAfter = response.headers.get('retry-after');
    const remaining = response.headers.get('x-ratelimit-remaining');
    const forbidden = response.status === 403
      ? await boundedText(response, 16 * 1024, jsonMime).then(JSON.parse).catch(() => null) : null;
    const limited = response.status === 429 || (response.status === 403 &&
      (remaining === '0' || retryAfter || /rate limit/i.test(forbidden?.message ?? '')));
    if (limited) {
      const reset = remaining === '0' ? Number(response.headers.get('x-ratelimit-reset')) * 1000 : 0;
      const delay = retryAfter === null ? 0 : Number(retryAfter) * 1000 || Date.parse(retryAfter) - Date.now();
      rateLimitedUntil = Math.max(Date.now() + (delay > 0 ? delay : 60_000), reset || 0);
      try {
        sessionStorage.setItem(cooldownKey, String(rateLimitedUntil));
      } catch {
        // Storage policy can forbid remembering the cooldown after reload.
      }
      throw new Error('GitHub rate limit reached. Try again later.');
    }
    if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}.`);
    return JSON.parse(await boundedText(response, 8 * 1024 * 1024, jsonMime));
  }

  async function load() {
    const checkedAt = Date.now();
    const head = await requestApi(`commits/${encodeURIComponent(branch)}?per_page=1`, 'no-cache');
    const commit = head?.sha;
    const treeSha = head?.commit?.tree?.sha;
    if (typeof commit !== 'string' || typeof treeSha !== 'string' ||
        !shaPattern.test(commit) || !shaPattern.test(treeSha)) throw new Error('Invalid GitHub revision.');

    let tree = cachedTree;
    if (!tree || tree.sha !== treeSha) {
      const response = await requestApi(`git/trees/${treeSha}?recursive=1`, 'force-cache');
      if (response?.truncated || response?.sha !== treeSha || !Array.isArray(response?.tree)) {
        throw new Error('The repository tree is incomplete. Use a smaller content repository.');
      }
      const files = response.tree.filter(isCatalogFile);
      if (files.length > candidateLimit) throw new Error('The catalog exceeds 1,000 candidate files.');
      tree = { sha: treeSha, files };
    }

    const nextBlobs = new Map<string, CachedDocument>();
    const missing = new Map<string, TreeFile>();
    for (const file of tree.files) {
      const existing = blobs.get(file.sha);
      if (existing) nextBlobs.set(file.sha, existing);
      // Old snapshots omitted this field even when the frontmatter contained it.
      const needsMetadata = file.path.startsWith('notes/') && existing &&
        'document' in existing && !Object.hasOwn(existing.document, 'noteStatus');
      if ((!existing || needsMetadata) && !missing.has(file.sha)) missing.set(file.sha, file);
    }

    async function readDocument({ path, size }: TreeFile): Promise<CachedDocument> {
      if (typeof size === 'number' && size > documentLimit) return { invalid: true };
      let text: string;
      try {
        const response = await fetch(sourceUrl(commit, path), {
          ...requestOptions, cache: 'no-store', signal: fetchTimeout(),
        });
        if (!response.ok) throw new Error(`Source returned HTTP ${response.status}.`);
        text = await boundedText(response, documentLimit, documentMime);
      } catch (error) {
        if (error instanceof RejectedContent) return { invalid: true };
        throw error;
      }
      try {
        const document = parseDocument(text);
        return document.visible ? { document } : { hidden: true };
      } catch {
        return { invalid: true };
      }
    }

    const queue = missing.values();
    let updatedBlobs = false;
    async function worker() {
      for (const file of queue) {
        try {
          nextBlobs.set(file.sha, await readDocument(file));
          updatedBlobs = true;
        } catch {
          // Keep any older cached body for offline recovery and retry on the next refresh.
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(5, missing.size) }, worker));

    const result = project(commit, tree, nextBlobs);
    cachedTree = tree;
    blobs = nextBlobs;
    if (savedCommit !== commit || updatedBlobs || checkedAt - savedAt > 60_000) {
      savedCommit = commit;
      savedAt = checkedAt;
      await storeCatalog(checkedAt, { scope, commit, tree, blobs: [...blobs] } satisfies Snapshot);
    }
    return result;
  }

  return {
    restore,
    refresh() {
      if (!inFlight) {
        verified = undefined;
        inFlight = load().then((result) => {
          verified = result;
          return result;
        }).finally(() => { inFlight = undefined; });
      }
      return inFlight;
    },
    async executable(entry: CatalogEntry) {
      if (!verified?.entries.includes(entry) || entry.format !== 'mdx') {
        throw new Error('The MDX entry has not been verified.');
      }
      const revision = verified;
      const source = sourceUrl(revision.commit, entry.path);
      const checked = checkedBodies.get(entry.document);
      if (checked) return { ...entry, source, document: checked };
      const response = await fetch(source, {
        ...requestOptions, cache: 'force-cache', signal: fetchTimeout(),
      });
      if (!response.ok) throw new Error(`Source returned HTTP ${response.status}.`);
      const text = await boundedText(response, documentLimit, documentMime);
      const encoder = new TextEncoder();
      const bytes = encoder.encode(text);
      const header = encoder.encode(`blob ${bytes.length}\0`);
      const object = new Uint8Array(header.length + bytes.length);
      object.set(header);
      object.set(bytes, header.length);
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', object)),
        (byte) => byte.toString(16).padStart(2, '0')).join('');
      const document = parseDocument(text);
      if (verified !== revision || hash !== entry.sha || !document.visible ||
          fileKey(entry.path, fileId(entry.path, document.slug)) !== entry.key) {
        throw new Error('The source does not match the verified public revision.');
      }
      checkedBodies.set(entry.document, document);
      return { ...entry, source, document };
    },
  };
}
