import { UI } from '../config/ui';

/** The native range handles pointer, touch and keyboard input. Only the clipping changes. */
export function initImageCompare(): void {
  document.querySelectorAll<HTMLElement>('.image-compare .compare-frame').forEach((frame) => {
    if (frame.querySelector('input')) return;
    const images = Array.from(frame.querySelectorAll('img'));
    if (images.length !== 2 || images.some((image) => image.complete && !image.naturalWidth)) return;

    const [before, after] = Array.from(frame.querySelectorAll('.compare-label'), (label) => label.textContent ?? '');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '50';
    slider.setAttribute('aria-label', UI.imageCompare.slider(before, after));
    const sync = () => {
      frame.style.setProperty('--split', slider.value + '%');
      slider.setAttribute('aria-valuetext', UI.imageCompare.value(before, after, slider.valueAsNumber));
    };
    slider.addEventListener('input', sync);
    const handle = document.createElement('span');
    handle.className = 'compare-handle';
    handle.setAttribute('aria-hidden', 'true');
    frame.append(handle, slider);
    sync();

    // Revert to the same stacked layout as the no-script version if either image fails.
    const fallback = () => {
      slider.remove();
      handle.remove();
      frame.style.removeProperty('--split');
    };
    for (const image of images) image.addEventListener('error', fallback, { once: true });
  });
}
