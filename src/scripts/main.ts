/**
 * Client entry. Page-level features re-initialise after every swup page view.
 */
import { initReadingTheme } from './reading-theme';
import { initPostDecode } from './post-decode';
import { initIsland } from './island';
import { initPhotoSwipe } from './photoswipe';
import { initImageCompare } from './image-compare';
import { initSlicers } from './slicer';
import { initToc } from './toc';
import { initTagFilter } from './tag-filter';

type SwupLike = {
  hooks: {
    before(hook: 'history:popstate', handler: (
      visit: { animation: { animate: boolean } },
      args: { event: PopStateEvent & { hasUAVisualTransition?: boolean } }
    ) => void): void;
    on(hook: 'page:view', handler: () => void): void;
  };
};

function initPage(): void {
  if (document.querySelector('logic-analyzer')) void import('./logic-analyzer');
  if (document.querySelector('register-map')) void import('./register-map');
  initReadingTheme();
  initPostDecode();
  initImageCompare();
  initSlicers();
  initIsland();
  initToc();
  initTagFilter();
}

initPage();
// PhotoSwipe registers its own swup hooks.
initPhotoSwipe();

const bindSwup = () => {
  const hooks = (window as unknown as { swup?: SwupLike }).swup?.hooks;
  if (!hooks) return;
  // Preserve native scroll restoration and avoid doubling browser swipe transitions.
  hooks.before('history:popstate', (visit, { event }) => {
    if (!event.hasUAVisualTransition && document.querySelector('orbital-horizon') &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      visit.animation.animate = true;
    }
  });
  hooks.on('page:view', initPage);
};
if ((window as unknown as { swup?: SwupLike }).swup?.hooks) bindSwup();
else document.addEventListener('swup:enable', bindSwup, { once: true });
