import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import Lightbox, { type SlideImage } from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import '../styles/imageLightbox.css';

let root: Root | undefined;
let restoreFocus: (() => void) | undefined;

export function closeImageLightbox() {
  // Remove the focus trap and inert attributes before restoring article focus.
  flushSync(() => root?.render(null));
  restoreFocus?.();
  restoreFocus = undefined;
}

export function openImageLightbox(slides: SlideImage[], index: number, onClose: () => void) {
  if (!root) {
    // Outside the article: no layout wrappers, inherited prose styles or React-root conflicts.
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  }
  restoreFocus = onClose;
  root.render(createElement(Lightbox, {
    open: true,
    close: closeImageLightbox,
    slides,
    index,
    plugins: [Zoom],
    className: 'article-lightbox',
    controller: { closeOnBackdropClick: true },
    // Own restoration so the portal's plain .focus() cannot replace the opening modality.
    portal: { container: { onFocus: () => {} } },
    carousel: { finite: true, preload: 1 },
    zoom: { scrollToZoom: true, maxZoomPixelRatio: 3 },
    render: slides.length === 1 ? { buttonPrev: () => null, buttonNext: () => null } : undefined,
  }));
}
