// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { UI } from '../../config/ui';
import { initImageCompare } from '../../scripts/image-compare';

const figure = `<figure class="image-compare"><div class="compare-frame">
  <div class="compare-side"><img src="/a.jpg"><span class="compare-label">A</span></div>
  <div class="compare-side"><img src="/b.jpg"><span class="compare-label">B</span></div>
</div></figure>`;

describe('image comparison controls', () => {
  beforeEach(() => {
    document.body.innerHTML = figure + figure;
    initImageCompare();
  });

  it('updates only the active pair and announces the visible proportions', () => {
    const [first, second] = document.querySelectorAll<HTMLElement>('.compare-frame');
    const slider = first.querySelector('input')!;
    expect(slider.type).toBe('range');
    expect(slider.getAttribute('aria-label')).toBe(UI.imageCompare.slider('A', 'B'));
    for (const value of [0, 23, 100]) {
      slider.valueAsNumber = value;
      slider.dispatchEvent(new Event('input'));
      expect(first.style.getPropertyValue('--split')).toBe(value + '%');
      expect(slider.getAttribute('aria-valuetext')).toBe(UI.imageCompare.value('A', 'B', value));
      expect(second.style.getPropertyValue('--split')).toBe('50%');
    }
  });

  it('handles repeated page views and replaced content', () => {
    const original = document.querySelector('input');
    initImageCompare();
    expect(document.querySelectorAll('input')).toHaveLength(2);
    expect(document.querySelector('input')).toBe(original);
    document.body.innerHTML = figure;
    initImageCompare();
    expect(document.querySelectorAll('input')).toHaveLength(1);
    expect(document.querySelector('input')).not.toBe(original);
  });

  it('keeps both images available without a slider after an image error', () => {
    const frame = document.querySelector('.compare-frame')!;
    frame.querySelector('img')!.dispatchEvent(new Event('error'));
    expect(frame.querySelector('input, .compare-handle')).toBeNull();
    expect(frame.querySelectorAll('img')).toHaveLength(2);
    expect(document.querySelectorAll('input')).toHaveLength(1);
  });
});
