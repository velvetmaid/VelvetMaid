import type { SlideImage } from 'yet-another-react-lightbox';

// Respect links, controls, custom widgets and explicit author opt-outs.
const excluded = [
  'a', 'button', 'input', 'select', 'textarea', 'label', 'summary',
  'audio', 'video', 'iframe', '[role]', '[tabindex]', '[onclick]',
  '[contenteditable]:not([contenteditable="false"])',
  '[aria-hidden="true"]', '[hidden]', '[inert]', '[data-no-lightbox]',
  '[data-lightbox="false"]',
].join(',');

function isPreviewable(image: HTMLImageElement, article: HTMLElement) {
  if (!image.alt.trim() || image.hidden || image.getAttribute('aria-hidden') === 'true'
    || image.getAttribute('role') === 'presentation' || image.getAttribute('role') === 'none'
    || image.matches('[data-no-lightbox], [data-lightbox="false"]')
    || image.parentElement?.closest(excluded)
    || image.onclick
    || (!image.hasAttribute('data-image-preview') && image.matches('[role], [tabindex]'))) return false;

  // Small assets and semantically identified UI imagery are not article photographs.
  const identity = `${image.alt} ${image.className} ${image.getAttribute('src') ?? ''}`;
  if (/(?:^|[\s/_.-])(?:icon|logo|avatar|badge|emoji|decorative)(?:$|[\s/_.-])/i.test(identity)) return false;
  const width = Number(image.getAttribute('width')) || image.naturalWidth;
  const height = Number(image.getAttribute('height')) || image.naturalHeight;
  for (let parent = image.parentElement; parent && parent !== article; parent = parent.parentElement) {
    if (parent.onclick) return false;
  }
  return article.contains(image) && !(width > 0 && height > 0 && Math.max(width, height) <= 64)
    && Boolean(image.currentSrc || image.getAttribute('src') || image.srcset);
}

function imageUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value, document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function originalImageSource(image: HTMLImageElement) {
  const explicit = imageUrl(image.getAttribute('data-original-src'));
  if (explicit) return explicit;

  // Astro's optimized images retain a reference to the source asset.
  const source = imageUrl(image.getAttribute('src'));
  if (source) {
    const url = new URL(source);
    if (url.origin === location.origin && url.pathname === '/_image') {
      const original = imageUrl(url.searchParams.get('href'));
      if (original) return original;
    }
  }

  // Prefer the largest responsive candidate, not the small mobile currentSrc.
  const sets = [
    ...Array.from(image.closest('picture')?.querySelectorAll('source[srcset]') ?? [],
      (element) => element.getAttribute('srcset') ?? ''),
    image.srcset,
  ];
  const candidates = sets.flatMap((set) => set.split(',').flatMap((candidate) => {
    const match = /^\s*(\S+)\s+([\d.]+)(w|x)\s*$/.exec(candidate);
    const src = match && imageUrl(match[1]);
    return src && match ? [{ src, size: Number(match[2]), unit: match[3] }] : [];
  }));
  // Width descriptors and density descriptors cannot be compared directly.
  const widths = candidates.filter((candidate) => candidate.unit === 'w');
  const largest = (widths.length ? widths : candidates).sort((a, b) => b.size - a.size)[0];
  return largest?.src ?? source ?? imageUrl(image.currentSrc);
}

export function enhanceArticleImages(article: HTMLElement) {
  const originalAttributes = new WeakMap<HTMLImageElement, Record<string, string | null>>();
  const attributes = ['tabindex', 'role', 'aria-haspopup', 'aria-label'];
  let images: HTMLImageElement[] = [];
  let activeImage: HTMLImageElement | undefined;
  let request = 0;
  let viewer: typeof import('./imageLightbox') | undefined;

  const refresh = () => {
    images = Array.from(article.querySelectorAll('img')).filter((image) => isPreviewable(image, article));
    for (const image of article.querySelectorAll<HTMLImageElement>('img')) {
      if (images.includes(image)) {
        if (!image.hasAttribute('data-image-preview')) {
          originalAttributes.set(image, Object.fromEntries(attributes.map((name) => [name, image.getAttribute(name)])));
        }
        image.setAttribute('data-image-preview', '');
        image.setAttribute('tabindex', '0');
        image.setAttribute('role', 'button');
        image.setAttribute('aria-haspopup', 'dialog');
        image.setAttribute('aria-label', `Enlarge image: ${image.alt}`);
      } else if (image.hasAttribute('data-image-preview')) {
        image.removeAttribute('data-image-preview');
        for (const [name, value] of Object.entries(originalAttributes.get(image) ?? {})) {
          if (value === null) image.removeAttribute(name);
          else image.setAttribute(name, value);
        }
        originalAttributes.delete(image);
      }
    }
    if (activeImage && !images.includes(activeImage)) {
      request++;
      activeImage = undefined;
      viewer?.closeImageLightbox();
    }
  };

  const open = async (image: HTMLImageElement, openedWithKeyboard: boolean) => {
    refresh();
    const slides: SlideImage[] = [];
    const available: HTMLImageElement[] = [];
    for (const candidate of images) {
      const src = originalImageSource(candidate);
      if (src) {
        available.push(candidate);
        slides.push({ src, alt: candidate.alt });
      }
    }
    const index = available.indexOf(image);
    if (index < 0) return;
    const current = ++request;
    activeImage = image;
    try {
      viewer = await import('./imageLightbox');
      if (current !== request || !image.isConnected) return;
      viewer.openImageLightbox(slides, index, () => {
        activeImage = undefined;
        if (image.isConnected) {
          const focusOptions = { preventScroll: true, focusVisible: openedWithKeyboard };
          image.focus(focusOptions);
        }
      });
    } catch {
      if (current !== request || !image.isConnected) return;
      activeImage = undefined;
      // Leave a useful fallback if the on-demand viewer chunk cannot be fetched.
      window.open(slides[index].src, '_blank', 'noopener,noreferrer');
    }
  };

  article.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey
      || event.shiftKey || event.altKey) return;
    if (event.target instanceof HTMLImageElement && images.includes(event.target)) {
      // Zero-detail clicks include keyboard/assistive-technology activation.
      void open(event.target, event.detail === 0);
    }
  });
  article.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.repeat || !['Enter', ' '].includes(event.key)) return;
    if (event.target instanceof HTMLImageElement && images.includes(event.target)) {
      event.preventDefault();
      void open(event.target, true);
    }
  });
  article.addEventListener('load', refresh, true);
  const observer = new MutationObserver(refresh);
  observer.observe(article, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'srcset', 'alt', 'class', 'hidden', 'aria-hidden',
      'data-no-lightbox', 'data-lightbox', 'width', 'height'],
  });
  refresh();
}
