import type { CatalogEntry, ContentCatalog } from './catalog';
import { readerHref } from './readerRoutes';
import type { createExternalMatcher } from './runtimeSearch';
import { siteViews } from './siteViews';

type SearchHit = { title: string; description?: string; content: string; href: string };
declare global {
  interface Window {
    __runtimeContentSearch?: (keyword: string, limit: number, current: () => boolean) => Promise<SearchHit[]>;
  }
}

const config = document.getElementById('runtime-content');
const reader = document.querySelector<HTMLElement>('[data-runtime-reader]');
const status = reader ? null : document.getElementById('runtime-content-status');

function setStatus(message: string, loading = false) {
  if (!status) return;
  status.toggleAttribute('data-loading', loading);
  if (status.textContent !== message) status.textContent = message;
}

function finishInitialLoad(config: HTMLElement) {
  if (!config.hasAttribute('data-pending')) return;
  config.removeAttribute('data-pending');
  document.dispatchEvent(new Event('runtime-content-updated'));
}

if (config) void start(config);

async function start(config: HTMLElement) {
  try {
    const catalog = config.dataset.provider === 'sanity'
      ? (await import('./sanityCatalog')).sanityCatalog()
      : (await import('./githubCatalog')).githubCatalog(
        config.dataset.repository ?? '', config.dataset.branch ?? 'main',
      );
    initialize(config, catalog);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'External entries are unavailable.');
    const readerStatus = document.getElementById('reader-status');
    if (readerStatus) readerStatus.textContent = 'External entries are unavailable.';
    finishInitialLoad(config);
  }
}

function initialize(config: HTMLElement, catalog: ContentCatalog) {
  const updateViews = siteViews();
  const staticPaths = new Set<string>(JSON.parse(config.dataset.static ?? '[]'));
  let entries: CatalogEntry[] = [];
  let match: ReturnType<typeof createExternalMatcher> | undefined;
  let restored = false;
  let checked = 0;
  let refreshTask: Promise<Awaited<ReturnType<typeof catalog.refresh>>> | undefined;

  function apply(snapshot: Awaited<ReturnType<typeof catalog.refresh>>) {
    entries = snapshot.entries.filter(({ key }) => !staticPaths.has(`/${key}/`));
    updateViews(entries);
    config.removeAttribute('data-pending');
    document.dispatchEvent(new Event('runtime-content-updated'));
  }

  window.__runtimeContentSearch = async (keyword, limit, current) => {
    if (!entries.length || !current()) return [];
    if (!match) {
      const { createExternalMatcher } = await import('./runtimeSearch');
      match ??= createExternalMatcher();
    }
    if (!current()) return [];
    return (await match(entries, keyword.toLowerCase(), limit, current)).map(({ entry, content }) => ({
      title: entry.document.title, description: entry.document.description, content, href: readerHref(entry.key),
    }));
  };

  async function load() {
    let loading: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!restored) {
        restored = true;
        const saved = await catalog.restore();
        if (saved) apply(saved);
      }
      const hasCachedEntries = entries.length > 0;
      // Wait for cache restoration before deciding whether to show progress.
      if (status && config.hasAttribute('data-pending')) {
        loading = setTimeout(() => setStatus('Loading external entries…', true), 350);
      }
      const snapshot = await catalog.refresh();
      checked = Date.now();
      apply(snapshot);
      const warning = snapshot.unavailable ? 'Some external entries could not be loaded.'
        : snapshot.skipped ? 'Some external entries were skipped because they are invalid or share a URL.' : '';
      setStatus(hasCachedEntries && entries.length ? '' : warning);
      return snapshot;
    } catch (error) {
      checked = Date.now();
      const reason = error instanceof Error ? ` ${error.message}` : '';
      setStatus(entries.length ? '' : `External entries are unavailable.${reason}`);
      finishInitialLoad(config);
      throw error;
    } finally {
      clearTimeout(loading);
    }
  }
  function refresh() {
    refreshTask ??= load().finally(() => { refreshTask = undefined; });
    return refreshTask;
  }

  if (reader) {
    void import('./siteReader').then(({ siteReader }) =>
      siteReader(reader, staticPaths, refresh, catalog.executable)).catch(() => {
      const readerStatus = document.getElementById('reader-status');
      if (readerStatus) readerStatus.textContent = 'The external reader could not be loaded. Reload to retry.';
      finishInitialLoad(config);
    });
  } else {
    const update = () => void refresh().catch(() => undefined);
    update();
    addEventListener('pageshow', (event) => { if (event.persisted) update(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - checked > 30_000) update();
    });
  }
}
