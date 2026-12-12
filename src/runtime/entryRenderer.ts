import { createElement, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import * as jsxRuntime from 'react/jsx-runtime';
import GithubSlugger from 'github-slugger';
import type { CatalogEntry } from './catalog';
import { scrollToHeading } from './readerRoutes';

function Counter() {
  const [count, setCount] = useState(0);
  return createElement('button', {
    type: 'button',
    className: 'rounded-lg border border-violet-400/40 px-4 py-2',
    onClick: () => setCount(count + 1),
  }, `Count: ${count}`);
}

function ContentNote({ title = 'A small note', children }: { title?: string; children?: ReactNode }) {
  return createElement('aside', {
    className: 'my-6 rounded-xl border border-violet-400/25 bg-violet-400/10 p-5',
  },
  createElement('p', { className: '!mb-2 font-bold text-violet-900 dark:text-fuchsia-100' }, title),
  createElement('div', { className: 'text-sm leading-relaxed opacity-80' }, children));
}

function assetUrl(path: string | undefined, base: URL) {
  if (!path || path.startsWith('#')) return path;
  const resolved = new URL(path, base);
  return ['https:', 'http:'].includes(resolved.protocol) ? resolved.href : undefined;
}

function HeadingAnchors({ children }: { children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slugger = new GithubSlugger();
    for (const heading of body.current?.querySelectorAll('h1,h2,h3,h4,h5,h6') ?? []) {
      const id = slugger.slug(heading.id || heading.textContent || '');
      if (!heading.id) heading.id = id;
    }
    scrollToHeading();
  }, [children]);
  return createElement('div', { ref: body, className: 'markdown-body' }, children);
}

export function entryRenderer(article: HTMLElement, onError: (error: unknown) => void) {
  const root = createRoot(article, { onUncaughtError: onError });
  const compiled = new WeakMap<CatalogEntry['document'], Promise<string>>();

  return {
    clear() { root.render(null); },
    async render(entry: CatalogEntry, link: (href: string | undefined) => string | undefined,
      current: () => boolean) {
      const { document: post, source, format } = entry;
      const components = {
        ContentNote,
        Counter,
        img: ({ src, ...props }: ComponentPropsWithoutRef<'img'>) =>
          createElement('img', { ...props, src: assetUrl(src, source) }),
        a: ({ href, ...props }: ComponentPropsWithoutRef<'a'>) =>
          createElement('a', { ...props, href: link(href) }),
      };
      let body: ReactNode;
      if (format === 'md') {
        const { renderMarkdown } = await import('./renderMarkdown');
        if (!current()) return;
        body = renderMarkdown(post.body, components);
      } else {
        const { compile, run } = await import('@mdx-js/mdx');
        if (!current()) return;
        let code = compiled.get(post);
        if (!code) {
          code = compile(post.body, { format, outputFormat: 'function-body' }).then(String);
          compiled.set(post, code);
        }
        const result = await code;
        if (!current()) return;
        const { default: Content } = await run(result, { ...jsxRuntime, baseUrl: source });
        body = createElement(Content, { components });
      }
      if (!current()) return;
      root.render(createElement(HeadingAnchors, null, body));
    },
  };
}
