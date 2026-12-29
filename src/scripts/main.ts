/**
 * Client entry. Page-level features re-initialise after every swup page view.
 */
import { initIsland } from './island';
import { initPhotoSwipe } from './photoswipe';
import { initImageCompare } from './image-compare';
import { initSlicers } from './slicer';
import { initToc } from './toc';
import { initTagFilter } from './tag-filter';

type SwupLike = {
  hooks: { before: (hook: string, handler: () => void) => void; on: (hook: string, handler: () => void) => void };
};

function initPage(): void {
  if (document.querySelector('logic-analyzer')) void import('./logic-analyzer');
  if (document.querySelector('register-map')) void import('./register-map');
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
  hooks.on('page:view', initPage);
};
if ((window as unknown as { swup?: SwupLike }).swup?.hooks) bindSwup();
else document.addEventListener('swup:enable', bindSwup, { once: true });
