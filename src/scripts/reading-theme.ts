// Keep a shared timeline for the divider and background across Swup visits.
const duration = 60_000;
const delay = 5_000;
const exitDuration = 400;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const storageKey = 'reading-theme:elapsed';
let reading: Animation | undefined;
let firstView = true;

function restoreElapsed() {
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === 'reload') {
      const elapsed = Number(sessionStorage.getItem(storageKey));
      if (elapsed > 0 && elapsed <= duration) return elapsed;
    }
  } catch {
    // Start from zero if session storage is disabled.
  }
  return 0;
}

function syncVisibility() {
  if (!reading || reading.playState === 'finished') return;
  if (document.hidden) reading.pause();
  else if (reading.playState === 'paused') reading.play();
}

document.addEventListener('visibilitychange', syncVisibility);
window.addEventListener('pagehide', () => {
  try {
    if (reading) sessionStorage.setItem(storageKey, String(reading.currentTime ?? 0));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Storage is optional.
  }
});
reduced.addEventListener('change', () => {
  if (reduced.matches) reading?.finish();
});

export function initReadingTheme() {
  const post = document.querySelector('#swup-shell[data-view="post"]');
  const restore = firstView && post;
  firstView = false;
  if (!post) {
    if (reading) {
      const tint = getComputedStyle(root).getPropertyValue('--reading-tint');
      reading.cancel();
      reading = undefined;
      if (!reduced.matches) {
        root.animate([{ '--reading-tint': tint }, { '--reading-tint': '0' }],
          { duration: exitDuration, easing: 'ease-out' });
      }
    }
    return;
  }
  if (reading) return;

  reading = root.animate([
    { '--reading-left': '1', '--reading-tint': '0' },
    { offset: delay / duration, '--reading-tint': '0', easing: 'ease-in-out' },
    { '--reading-left': '0', '--reading-tint': '1' },
  ], { duration, fill: 'both' });
  if (reduced.matches) reading.finish();
  else {
    if (restore) reading.currentTime = restoreElapsed();
    syncVisibility();
  }
}
