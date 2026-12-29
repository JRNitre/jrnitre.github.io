import { after, type Capture } from './logic';

const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

export class Timeline {
  start = 0;
  span: number;
  cursors: number[];

  constructor(readonly capture: Capture) {
    this.span = capture.duration;
    const frame = capture.channels.find(c => c.frames.length)?.frames[0];
    this.cursors = frame ? [frame.start, frame.end] : [this.span / 4, this.span * 3 / 4];
  }

  position(t: number) { return (t - this.start) / this.span; }
  at(fraction: number) { return this.start + clamp(fraction, 0, 1) * this.span; }
  pan(start: number) {
    this.start = clamp(start, 0, this.capture.duration - this.span);
  }
  zoom(factor: number, fraction = 0.5) {
    const anchor = this.at(fraction);
    const full = this.capture.duration;
    this.span = clamp(this.span / factor, full / 65536, full);
    this.pan(anchor - fraction * this.span);
  }

  /** Snap to a transition on the hovered lane, or across lanes when dragging a flag. */
  snap(t: number, tolerance: number, lane?: number) {
    let best = t;
    for (const c of lane === undefined ? this.capture.channels : [this.capture.channels[lane]]) {
      const i = after(c.edges, t);
      for (const edge of [c.edges[i - 1], c.edges[i]]) {
        const distance = Math.abs(edge - t);
        if (distance <= tolerance && edge >= this.start && edge <= this.start + this.span) {
          tolerance = distance;
          best = edge;
        }
      }
    }
    return best;
  }

  ticks(width: number) {
    const target = this.span / Math.max(1, Math.floor(width / 94));
    const power = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 5, 10].find(n => n * power >= target)! * power;
    const ticks = [];
    const first = Math.max(0, Math.ceil(this.start / step * 5 - 1e-8));
    for (let i = first; i * step / 5 <= this.start + this.span; i++) {
      ticks.push({ value: i * step / 5, major: i % 5 === 0 });
    }
    return ticks;
  }
}
