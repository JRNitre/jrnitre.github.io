import { ASPECT, GLYPH_ANCHOR, GRID, sampleWordmark, WordmarkField } from './wordmark-field';
import { WordmarkDetection } from './wordmark-detection';

const samples = new Map<string, Promise<Float32Array | null>>();

function getSample(text: string, font: string): Promise<Float32Array | null> {
  const key = `${font}\n${text}`;
  const existing = samples.get(key);
  if (existing) return existing;
  const ready = document.fonts?.load(font, text) ?? Promise.resolve();
  const sampled = ready.catch(() => undefined).then(() => sampleWordmark(text, font)).catch(() => null);
  samples.set(key, sampled);
  return sampled;
}

class ChapterWordmark extends HTMLElement {
  private connection?: AbortController;

  connectedCallback(): void {
    this.connection = new AbortController();
    void this.start(this.connection.signal);
  }

  disconnectedCallback(): void {
    this.connection?.abort();
    delete this.dataset.ready;
  }

  private async start(signal: AbortSignal): Promise<void> {
    const surface = this.querySelector<HTMLElement>('[data-wordmark-surface]');
    const light = this.querySelector<SVGGElement>('[data-texture-light]');
    const canvas = this.querySelector('canvas');
    const word = this.dataset.wordmark;
    if (!surface || !canvas || !word || typeof Path2D !== 'function') return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const font = `800 100px ${getComputedStyle(this).fontFamily}`;
    const source = await getSample(word, font);
    if (!source || signal.aborted) return;
    const field = new WordmarkField(source);
    const detector = new WordmarkDetection();
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = { x: 0, y: 0 };
    let pendingPointer: PointerEvent | undefined;
    let newPulse = false;
    let pulse = 0;
    let hovering = false;
    let keyboardFocus = false;
    let displayed = false;
    let visible = true;
    let frame: number | undefined;
    let previousTime: number | undefined;
    let lastScan = -Infinity;
    let scanNeeded = true;
    let elapsed = 0;
    let width = canvas.clientWidth;
    let height = canvas.clientHeight;
    let insetLeft = 0;
    let insetBottom = 0;
    let ink = '';
    let accent = '';

    const canDraw = () => visible && !document.hidden && !signal.aborted;
    const schedule = () => {
      if (canDraw() && frame === undefined) frame = requestAnimationFrame(render);
    };
    const refreshPalette = () => {
      const style = getComputedStyle(this);
      ink = style.color;
      accent = style.getPropertyValue('--color-accent').trim();
      schedule();
    };
    const refreshInsets = () => {
      const style = getComputedStyle(surface);
      insetLeft = Number.parseFloat(style.paddingLeft);
      insetBottom = Number.parseFloat(style.paddingBottom);
    };

    const stop = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = previousTime = undefined;
    };

    const render = (now: number): void => {
      frame = undefined;
      if (!canDraw() || width <= 0 || height <= 0) return;
      const moving = !reducedMotion.matches;
      const dt = moving && previousTime !== undefined ? Math.min(1 / 30, (now - previousTime) / 1000) : 0;
      previousTime = moving ? now : undefined;
      elapsed += dt;
      const pixelRatio = window.devicePixelRatio || 1;
      const backingWidth = Math.max(1, Math.round(width * pixelRatio));
      const backingHeight = Math.max(1, Math.round(height * pixelRatio));
      if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
        canvas.width = backingWidth;
        canvas.height = backingHeight;
        scanNeeded = true;
      }
      context.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0);
      context.clearRect(0, 0, width, height);

      if (pendingPointer && moving) {
        const bounds = surface.getBoundingClientRect();
        const x = pendingPointer.clientX - bounds.left;
        const y = pendingPointer.clientY - bounds.top;
        if (light && pendingPointer.pointerType !== 'touch') {
          light.style.setProperty('--x', x + 'px');
          light.style.setProperty('--y', y + 'px');
        }
        if (newPulse || Math.hypot(x - pointer.x, y - pointer.y) > 1.5) {
          pointer.x = x;
          pointer.y = y;
          pulse = 1;
        }
      }
      pendingPointer = undefined;
      newPulse = false;
      if (moving) {
        pulse *= Math.exp(-dt * 5.5);
        if (pulse < 0.001) pulse = 0;
      } else {
        pulse = 0;
        field.resetDisplacement();
      }

      const areaWidth = Math.min(width * 0.91, height * ASPECT * 0.86, 1080);
      const areaHeight = areaWidth / ASPECT;
      const box = {
        x: insetLeft - areaWidth * GLYPH_ANCHOR.x,
        y: height - insetBottom - areaHeight * GLYPH_ANCHOR.y,
        cellWidth: areaWidth / GRID,
        cellHeight: areaHeight / GRID,
      };
      field.draw(context, box, ink, elapsed, dt, pulse, pointer);

      const interactive = hovering || keyboardFocus;
      if (interactive && (moving ? now - lastScan >= 100 : scanNeeded)) {
        field.accumulate(detector.luminance, box);
        detector.scan();
        lastScan = now;
        scanNeeded = false;
      } else if (!interactive && displayed) {
        detector.hide();
      }
      displayed = interactive;
      detector.draw(context, box, accent, dt, moving);
      if (this.dataset.ready === undefined) {
        this.dataset.ready = '';
        surface.tabIndex = 0;
      }
      if (moving) schedule();
    };

    const visibility = () => {
      if (canDraw()) schedule();
      else stop();
    };
    const enter = (event: PointerEvent) => {
      hovering = true;
      scanNeeded = true;
      pendingPointer = event;
      newPulse = true;
      schedule();
    };
    const leave = () => {
      hovering = false;
      schedule();
    };
    const focus = () => {
      keyboardFocus = surface.matches(':focus-visible');
      scanNeeded = true;
      schedule();
    };

    reducedMotion.addEventListener('change', () => {
      previousTime = undefined;
      scanNeeded = true;
      schedule();
    }, { signal });
    surface.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') enter(event);
    }, { signal });
    surface.addEventListener('pointerdown', enter, { signal });
    surface.addEventListener('pointermove', (event) => {
      if (!hovering || reducedMotion.matches) return;
      pendingPointer = event;
      schedule();
    }, { signal });
    surface.addEventListener('pointerup', (event) => {
      if (event.pointerType === 'touch') leave();
    }, { signal });
    surface.addEventListener('pointerleave', leave, { signal });
    surface.addEventListener('pointercancel', leave, { signal });
    surface.addEventListener('focus', focus, { signal });
    surface.addEventListener('blur', () => {
      keyboardFocus = false;
      schedule();
    }, { signal });
    document.addEventListener('visibilitychange', visibility, { signal });

    const resize = new ResizeObserver(([entry]) => {
      ({ width, height } = entry.contentRect);
      refreshInsets();
      scanNeeded = true;
      schedule();
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibility();
    });
    const theme = new MutationObserver(refreshPalette);
    let resolution: MediaQueryList;
    const watchResolution = () => {
      resolution?.removeEventListener('change', watchResolution);
      resolution = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      resolution.addEventListener('change', watchResolution, { once: true, signal });
      scanNeeded = true;
      schedule();
    };

    resize.observe(canvas);
    intersection.observe(this);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    signal.addEventListener('abort', () => {
      stop();
      resize.disconnect();
      intersection.disconnect();
      theme.disconnect();
    }, { once: true });
    refreshInsets();
    refreshPalette();
    watchResolution();
  }
}

if (!customElements.get('chapter-wordmark')) customElements.define('chapter-wordmark', ChapterWordmark);
