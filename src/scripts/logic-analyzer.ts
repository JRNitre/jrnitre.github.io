import { UI } from '../config/ui';
import { frequency, level, parseCapture, time, trace, type Capture } from '../lib/logic';
import { Timeline } from '../lib/logic-view';

const ui = UI.logic;
const svgNS = 'http://www.w3.org/2000/svg';
function element<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, content = '') {
  const el = document.createElement(tag);
  el.className = 'la-' + name;
  if (content) el.textContent = content;
  return el;
}
function button(text: string, label: string, click: () => void) {
  const control = element('button', 'button', text);
  control.type = 'button';
  control.title = label;
  control.setAttribute('aria-label', label);
  control.onclick = click;
  return control;
}
const percent = (fraction: number) => fraction * 100 + '%';
function waveform() {
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 40');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  return svg;
}

class LogicAnalyzer extends HTMLElement {
  private view!: Timeline;
  private plot = element('div', 'plot');
  private grid = element('div', 'grid');
  private lanes = element('div', 'lanes');
  private probe = element('div', 'probe');
  private overview = element('div', 'overview');
  private windowMarker = element('span', 'window');
  private readouts = ['A', 'B', 'Δt', '1/Δt'].map(label => {
    const item = element('span', 'readout');
    item.append(element('span', 'key', label), element('span', 'value'));
    return item;
  });
  private flags = ['A', 'B'].map((name, i) => {
    const flag = element('div', 'flag', name);
    flag.tabIndex = 0;
    flag.role = 'slider';
    flag.dataset.cursor = String(i);
    flag.setAttribute('aria-label', ui.cursor(name));
    flag.onkeydown = (event) => this.moveFlag(event, i);
    return flag;
  });
  private zoomOut = button('−', ui.zoomOut, () => this.zoom(0.5));
  private zoomIn = button('+', ui.zoomIn, () => this.zoom(2));
  private fit = button('1×', ui.fit, () => this.show(this.view.capture));
  private restore = button('↶', ui.restore, () => this.show(parseCapture(this.dataset.source!), ''));
  private error = element('div', 'error');
  private status = element('div', 'status');
  private observer?: ResizeObserver;
  private drag?: { id: number; x: number; start: number; cursor?: number; lane?: number; moved: boolean };
  private selected = 0;
  private width = 0;

  connectedCallback() {
    if (!this.view) this.setup();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer ??= new ResizeObserver(() => {
        if (this.plot.clientWidth !== this.width) this.draw();
      });
      this.observer.observe(this.plot);
    }
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.drag = undefined;
  }

  private setup() {
    const capture = parseCapture(this.dataset.source!);
    const file = element('input', 'file');
    file.type = 'file';
    file.accept = '.csv,text/csv';
    file.hidden = true;
    file.onchange = async () => {
      const input = file.files?.[0];
      if (!input) return;
      file.value = '';
      if (input.size > 2 * 1024 * 1024) {
        this.error.textContent = ui.limit;
        return;
      }
      try {
        this.show(parseCapture(await input.text()), input.name);
      } catch {
        this.error.textContent = ui.failed;
      }
    };
    const controls = element('div', 'tools');
    controls.append(this.zoomOut, this.fit, this.zoomIn, this.restore, button('↑ CSV', ui.import, () => file.click()), file);
    this.querySelector('.la-header')!.append(controls);
    this.error.role = 'alert';
    const scale = element('div', 'scale');
    scale.append(element('span', 'label', ui.time));
    this.plot.tabIndex = 0;
    this.plot.role = 'group';
    this.plot.setAttribute('aria-label', ui.pan);
    this.plot.append(scale, this.grid, this.lanes, this.probe, ...this.flags);
    this.probe.hidden = true;
    const meter = element('div', 'meter');
    this.readouts[2].title = ui.delta;
    this.readouts[3].title = ui.inverse;
    meter.append(...this.readouts);
    const scope = element('div', 'scope');
    this.overview.role = 'slider';
    this.overview.tabIndex = 0;
    this.overview.setAttribute('aria-label', ui.overview);
    this.overview.setAttribute('aria-valuemin', '0');
    this.overview.append(waveform(), this.windowMarker);
    scope.append(this.plot, this.overview);
    this.querySelector('.la-static')!.replaceWith(this.error, this.status, scope, meter);
    this.listen();
    this.show(capture, '');
  }

  private show(capture: Capture, filename?: string) {
    this.view = new Timeline(capture);
    this.drag = undefined;
    this.selected = 0;
    this.error.textContent = '';
    if (filename !== undefined) {
      this.restore.hidden = !filename;
      this.status.textContent = filename ? ui.local + ' · ' + filename : '';
    }
    this.lanes.replaceChildren(...capture.channels.map((c, i) => {
      const lane = element('div', 'row');
      lane.dataset.color = String(i % 6);
      lane.dataset.lane = String(i);
      const label = element('div', 'label');
      const name = element('span', 'name', c.name);
      name.title = c.name;
      label.append(element('span', 'index', 'D' + i), name, element('span', 'bit'));
      lane.append(label, waveform());
      if (c.frames.length) lane.append(element('div', 'frames'));
      return lane;
    }));
    const busiest = capture.channels.reduce((a, b) => a.edges.length >= b.edges.length ? a : b);
    this.overview.querySelector('path')!.setAttribute('d', trace(busiest, 0, capture.duration));
    this.draw();
  }

  private draw() {
    const { view } = this;
    this.width = this.plot.clientWidth;
    const width = this.width || 640;
    const ratio = view.capture.duration / view.span;
    this.fit.textContent = Number(ratio.toFixed(1)) + '×';
    this.zoomOut.disabled = ratio <= 1;
    this.zoomIn.disabled = ratio >= 65536;
    this.plot.classList.toggle('is-zoomed', ratio > 1);
    this.overview.hidden = ratio <= 1;
    this.overview.setAttribute('aria-valuemax', String(view.capture.duration - view.span));
    this.overview.setAttribute('aria-valuenow', String(view.start));
    this.overview.setAttribute('aria-valuetext', time(view.start) + ' – ' + time(view.start + view.span));
    this.windowMarker.style.left = percent(view.start / view.capture.duration);
    this.windowMarker.style.width = percent(1 / ratio);
    this.grid.replaceChildren(...view.ticks(width).map(({ value, major }) => {
      const pos = view.position(value);
      const tick = element('div', major ? 'major' : 'minor');
      tick.style.left = percent(pos);
      if (major && (1 - pos) * width >= 72) tick.append(element('span', 'tick', time(value)));
      return tick;
    }));
    view.capture.channels.forEach((c, i) => {
      const lane = this.lanes.children[i];
      lane.querySelector('path')!.setAttribute('d', trace(c, view.start, view.span));
      const frames = lane.querySelector('.la-frames');
      if (!frames) return;
      const visible = [];
      for (const frame of c.frames) {
        if (frame.end <= view.start) continue;
        if (frame.start >= view.start + view.span) break;
        const left = Math.max(0, view.position(frame.start));
        const size = Math.min(1, view.position(frame.end)) - left;
        if (size * width < 4) continue;
        const tag = element('span', 'frame', frame.label);
        tag.title = frame.label + ' · ' + time(frame.start) + ' – ' + time(frame.end);
        tag.style.left = percent(left);
        tag.style.width = percent(size);
        visible.push(tag);
      }
      frames.replaceChildren(...visible);
    });
    this.probe.hidden = true;
    this.plot.style.setProperty('--probe-height', this.plot.clientHeight + 'px');
    this.measure();
  }

  private measure() {
    const { cursors, capture } = this.view;
    const delta = Math.abs(cursors[1] - cursors[0]);
    this.flags.forEach((flag, i) => {
      const pos = this.view.position(cursors[i]);
      flag.style.left = percent(Math.max(0, Math.min(1, pos)));
      flag.classList.toggle('is-outside', pos < 0 || pos > 1);
      flag.setAttribute('aria-valuemin', '0');
      flag.setAttribute('aria-valuemax', String(capture.duration));
      flag.setAttribute('aria-valuenow', String(cursors[i]));
      flag.setAttribute('aria-valuetext', time(cursors[i]));
      flag.title = flag.textContent + ' · ' + time(cursors[i]);
    });
    const values = [time(cursors[0]), time(cursors[1]), time(delta), frequency(delta)];
    this.readouts.forEach((item, i) => { item.lastElementChild!.textContent = values[i]; });
    this.levels(cursors[this.selected]);
  }

  private levels(t: number) {
    this.view.capture.channels.forEach((c, i) => {
      this.lanes.children[i].querySelector('.la-bit')!.textContent = String(level(c, t));
    });
  }

  private zoom(factor: number, fraction = 0.5) {
    this.view.zoom(factor, fraction);
    this.draw();
  }

  private moveFlag(event: KeyboardEvent, i: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const { view } = this;
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    const step = view.span / (this.width || 640) * (event.shiftKey ? 10 : 1);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? view.capture.duration : view.cursors[i] + direction * step;
    view.cursors[i] = Math.max(0, Math.min(view.capture.duration, next));
    this.selected = i;
    if (next < view.start || next > view.start + view.span) view.pan(next - view.span / 2);
    this.draw();
  }

  private listen() {
    const plot = this.plot;
    const fraction = (event: MouseEvent) => (event.clientX - plot.getBoundingClientRect().left) / (this.width || 640);
    let offset = 0;
    const scrub = (event: PointerEvent) => {
      this.view.pan(fraction(event) * this.view.capture.duration - offset);
      this.draw();
    };
    this.overview.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      this.overview.setPointerCapture(event.pointerId);
      offset = event.target === this.windowMarker
        ? fraction(event) * this.view.capture.duration - this.view.start : this.view.span / 2;
      scrub(event);
    });
    this.overview.addEventListener('pointermove', event => {
      if (this.overview.hasPointerCapture(event.pointerId)) scrub(event);
    });
    const place = (event: PointerEvent, index: number, lane?: number) => {
      const t = this.view.at(fraction(event));
      this.view.cursors[index] = event.altKey ? t : this.view.snap(t, this.view.span * 7 / (this.width || 640), lane);
      this.selected = index;
      this.measure();
    };
    plot.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.drag) return;
      const flag = (event.target as HTMLElement).closest<HTMLElement>('[data-cursor]');
      if (!flag && fraction(event) < 0) return;
      const lane = (event.target as HTMLElement).closest<HTMLElement>('[data-lane]');
      const cursor = flag ? Number(flag.dataset.cursor) : undefined;
      this.drag = { id: event.pointerId, x: event.clientX, start: this.view.start, cursor,
        lane: lane ? Number(lane.dataset.lane) : undefined, moved: false };
      this.probe.hidden = true;
      plot.setPointerCapture(event.pointerId);
    });
    plot.addEventListener('pointermove', event => {
      const drag = this.drag;
      if (!drag) {
        const pos = fraction(event);
        this.probe.hidden = pos < 0 || pos > 1 || event.pointerType === 'touch';
        if (this.probe.hidden) return;
        const t = this.view.at(pos);
        this.probe.style.left = percent(pos);
        this.probe.classList.toggle('is-right', pos > 0.65);
        this.probe.textContent = time(t);
        this.levels(t);
      } else if (drag.id === event.pointerId) {
        if (drag.cursor !== undefined) place(event, drag.cursor);
        else if (drag.moved || Math.abs(event.clientX - drag.x) > 3) {
          drag.moved = true;
          if (this.view.span === this.view.capture.duration) return;
          this.view.pan(drag.start - (event.clientX - drag.x) * this.view.span / (this.width || 640));
          this.draw();
        }
      }
    });
    plot.addEventListener('pointerup', event => {
      const drag = this.drag;
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.cursor === undefined && !drag.moved) {
        place(event, this.selected, drag.lane);
        this.selected = 1 - this.selected;
      }
      this.drag = undefined;
    });
    const cancel = () => { this.drag = undefined; };
    plot.addEventListener('lostpointercapture', cancel);
    plot.addEventListener('pointercancel', cancel);
    plot.addEventListener('pointerleave', () => {
      this.probe.hidden = true;
      this.levels(this.view.cursors[this.selected]);
    });
    plot.addEventListener('wheel', event => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      this.zoom(event.deltaY < 0 ? 1.5 : 1 / 1.5, Math.max(0, Math.min(1, fraction(event))));
    }, { passive: false });
    this.overview.onkeydown = plot.onkeydown = event => {
      if (event.key === '+' || event.key === '=') this.zoom(2);
      else if (event.key === '-') this.zoom(0.5);
      else if (event.currentTarget === this.overview && ['Home', 'End'].includes(event.key)) {
        this.view.pan(event.key === 'Home' ? 0 : this.view.capture.duration);
        this.draw();
      } else if (event.key === 'Home') this.show(this.view.capture);
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        this.view.pan(this.view.start + this.view.span * (event.key === 'ArrowLeft' ? -0.2 : 0.2));
        this.draw();
      } else return;
      event.preventDefault();
    };
  }
}
if (!customElements.get('logic-analyzer')) customElements.define('logic-analyzer', LogicAnalyzer);
