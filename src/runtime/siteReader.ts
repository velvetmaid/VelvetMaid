import { SITE_TITLE } from '../consts';
import { displayNoteStatus } from '../utils/noteStatus';
import { fileKey, parseReaderEntry, readerHref, readerPath, scrollToHeading } from './readerRoutes';
import type { CatalogEntry, ContentCatalog } from './catalog';
import type { entryRenderer } from './entryRenderer';

export function siteReader(main: HTMLElement, staticPaths: Set<string>,
  refresh: ContentCatalog['refresh'], executable: ContentCatalog['executable']) {
  const body = main.querySelector<HTMLElement>('[data-reader-body]')!;
  const status = main.querySelector<HTMLElement>('#reader-status')!;
  const retry = main.querySelector<HTMLButtonElement>('#reader-retry')!;
  const header = main.querySelector<HTMLElement>('.post-header')!;
  const image = main.querySelector<HTMLImageElement>('[data-reader-image]')!;
  const back = main.querySelector<HTMLAnchorElement>('[data-reader-back]')!;
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const site = canonical?.href ?? location.origin;
  const defaultTitle = document.title;
  const navigation = Array.from(document.querySelectorAll<HTMLAnchorElement>('.site-nav a'));
  let renderId = 0;
  let renderer: ReturnType<typeof entryRenderer> | undefined;

  function setStatus(message: string, loading = false) {
    status.toggleAttribute('data-loading', loading);
    if (status.textContent !== message) status.textContent = message;
  }

  function clear() {
    renderId++;
    renderer?.clear();
    setStatus('');
    main.removeAttribute('aria-busy');
    header.hidden = true;
    image.hidden = true;
    image.removeAttribute('src');
    document.title = defaultTitle;
    if (canonical) canonical.href = new URL(readerPath, site).href;
    for (const link of navigation) link.removeAttribute('aria-current');
  }

  function linkFor(entry: CatalogEntry, entries: CatalogEntry[], href: string | undefined) {
    if (!href || href.startsWith('#')) return href;
    try {
      const target = new URL(href, entry.source);
      if (!['http:', 'https:'].includes(target.protocol)) return;
      if (entry.cmsRevision) return target.href;
      const { hash, href: original } = target;
      target.hash = '';
      target.search = '';
      const found = entries.find(({ source }) => source.href === target.href);
      const revision = new URL('../'.repeat(entry.path.split('/').length - 1), entry.source).href;
      const key = found?.key ?? (target.href.startsWith(revision)
        ? fileKey(decodeURIComponent(target.href.slice(revision.length))) : undefined);
      if (!key) return original;
      return staticPaths.has(`/${key}/`) ? `/${key}/${hash}` : readerHref(key, hash);
    } catch {
      return undefined;
    }
  }

  function displayHeader(entry: CatalogEntry) {
    const { title, description, tags, heroImage } = entry.document;
    document.title = `${SITE_TITLE} / ${title}`;
    if (canonical) canonical.href = new URL(readerHref(entry.key), site).href;
    back.href = `/${entry.collection}/`;
    back.textContent = `← Back to ${entry.collection}`;
    navigation.find((link) => link.pathname === back.pathname)?.setAttribute('aria-current', 'page');
    header.querySelector('h1')!.textContent = title;
    displayNoteStatus(header, entry.collection === 'notes' ? entry.document.noteStatus : undefined);
    header.querySelector('p')!.textContent = description ?? '';
    const labels = header.querySelector('ul')!;
    labels.replaceChildren(...tags.map((tag) => {
      const label = document.createElement('li');
      label.className = 'rounded-full bg-violet-400/15 px-3 py-1 text-xs';
      label.textContent = tag;
      return label;
    }));
    labels.hidden = !tags.length;
    if (heroImage) {
      try {
        const url = new URL(heroImage, entry.source);
        if (['https:', 'http:'].includes(url.protocol)) {
          image.src = url.href;
          image.alt = entry.imageAlt ?? '';
          image.hidden = false;
        }
      } catch {
        // Invalid image URLs leave the image hidden.
      }
    }
    header.hidden = false;
  }

  async function open() {
    clear();
    const id = renderId;
    const current = () => id === renderId;
    const key = parseReaderEntry(new URL(location.href));
    retry.hidden = true;
    if (!key) {
      setStatus('Choose an entry from Notes or Stuff.');
      await refresh().catch(() => undefined);
      return;
    }
    if (staticPaths.has(`/${key}/`)) {
      location.replace(`/${key}/${location.hash}`);
      return;
    }

    const loading = setTimeout(() => {
      if (current()) setStatus('Loading entry…', true);
    }, 350);
    main.setAttribute('aria-busy', 'true');
    try {
      const snapshot = await refresh();
      if (!current()) return;
      let entry = snapshot.entries.find((item) => item.key === key);
      if (!entry) {
        retry.hidden = !snapshot.unavailable;
        setStatus(snapshot.unavailable
          ? 'Entry unavailable. Some external sources could not be loaded.'
          : 'Entry not found or unpublished.');
        return;
      }
      if (entry.format === 'mdx') entry = await executable(entry);
      if (!current()) return;
      const { entryRenderer } = await import('./entryRenderer');
      if (!current()) return;
      renderer ??= entryRenderer(body, () => {
        setStatus('This entry could not be rendered.');
      });
      const selected = entry;
      await renderer.render(selected, (href) => linkFor(selected, snapshot.entries, href), current);
      if (!current()) return;
      displayHeader(entry);
      setStatus('');
    } catch (error) {
      if (!current()) return;
      renderer?.clear();
      retry.hidden = false;
      setStatus(error instanceof EvalError
        ? 'This browser policy blocks executable MDX.'
        : 'The entry could not be verified or rendered. Try again later.');
    } finally {
      clearTimeout(loading);
      if (current()) main.removeAttribute('aria-busy');
    }
  }

  let activeKey = parseReaderEntry(new URL(location.href));
  function navigate() {
    const key = parseReaderEntry(new URL(location.href));
    if (activeKey === key) scrollToHeading();
    else {
      activeKey = key;
      void open();
    }
  }
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== location.origin ||
        (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
    if (!parseReaderEntry(new URL(anchor.href)) || anchor.href === location.href) return;
    event.preventDefault();
    history.pushState(null, '', anchor.href);
    navigate();
  });
  retry.addEventListener('click', () => void open());
  addEventListener('popstate', navigate);
  addEventListener('hashchange', scrollToHeading);
  addEventListener('pagehide', clear);
  addEventListener('pageshow', (event) => { if (event.persisted) void open(); });
  void open();
}
