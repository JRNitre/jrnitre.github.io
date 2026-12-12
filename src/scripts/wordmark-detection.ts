import { GRID, type FieldBox } from './wordmark-field';

type Point = { x: number; y: number };
type Candidate = Point & { score: number; rank: number };
type Slot = Point & { vx: number; vy: number; alpha: number; target?: Point; incoming?: Point };

const SIDE = GRID + 1;
const WINDOW = 7;
const MAX_REGIONS = 3;
const distanceSquared = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export class WordmarkDetection {
  readonly luminance = new Float32Array(GRID * GRID);
  private readonly integral = new Float32Array(SIDE * SIDE);
  private readonly slots: Slot[] = Array.from({ length: MAX_REGIONS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, alpha: 0 }));

  scan(): void {
    for (let y = 1; y <= GRID; y++) {
      let sum = 0;
      for (let x = 1; x <= GRID; x++) {
        sum += Math.min(1, this.luminance[(y - 1) * GRID + x - 1]);
        this.integral[y * SIDE + x] = sum + this.integral[(y - 1) * SIDE + x];
      }
    }

    let maximum = 0.04;
    const candidates: Candidate[] = [];
    const previous = this.slots.flatMap((slot) => slot.target ? [slot.target] : []);
    for (let row = 0; row <= GRID - WINDOW; row++) {
      for (let column = 0; column <= GRID - WINDOW; column++) {
        const top = row * SIDE;
        const bottom = (row + WINDOW) * SIDE;
        const right = column + WINDOW;
        const score = (this.integral[bottom + right] - this.integral[top + right]
          - this.integral[bottom + column] + this.integral[top + column]) / WINDOW ** 2;
        if (score < 0.04) continue;
        const point = { x: column + 3, y: row + 3 };
        const distance = Math.min(...previous.map((target) => distanceSquared(target, point)));
        maximum = Math.max(maximum, score);
        candidates.push({ ...point, score, rank: score + 0.025 * Math.exp(-distance / 128) });
      }
    }

    const ranked = candidates.filter(({ score }) => score >= maximum * 0.48).sort((a, b) => b.rank - a.rank);
    const selected: Point[] = [];
    const select = (spacing: number) => {
      for (const point of ranked) {
        if (selected.length === MAX_REGIONS) break;
        if (selected.every((other) => distanceSquared(other, point) >= spacing ** 2)) selected.push(point);
      }
    };
    select(16);
    if (selected.length < 2) select(12);

    const remaining = new Set(selected);
    const matched = new Set<Slot>();
    // Match the closest existing identities first, and keep their slot order for the connectors.
    const pairs = this.slots.filter((slot) => slot.target || slot.alpha >= 0.04).flatMap((slot) =>
      selected.map((point) => ({ slot, point, distance: distanceSquared(slot.target ?? slot, point) })),
    ).sort((a, b) => a.distance - b.distance);
    for (const { slot, point, distance } of pairs) {
      if (distance > 12 ** 2) break;
      if (matched.has(slot) || !remaining.delete(point)) continue;
      slot.target = point;
      slot.incoming = undefined;
      matched.add(slot);
    }
    for (const slot of this.slots) {
      if (matched.has(slot)) continue;
      const point = remaining.values().next().value;
      slot.target = undefined;
      slot.incoming = point;
      if (point) remaining.delete(point);
    }
  }

  hide(): void {
    for (const slot of this.slots) {
      slot.target = undefined;
      slot.incoming = undefined;
    }
  }

  private update(dt: number, moving: boolean): void {
    const steps = Math.max(1, Math.ceil(dt * 120));
    const step = dt / steps;
    for (const slot of this.slots) {
      if (slot.incoming && (!moving || slot.alpha < 0.04)) {
        slot.target = slot.incoming;
        slot.incoming = undefined;
        slot.x = slot.target.x;
        slot.y = slot.target.y;
        slot.vx = slot.vy = slot.alpha = 0;
      }
      const target = slot.target;
      const alpha = target ? 1 : 0;
      slot.alpha += (alpha - slot.alpha) * (moving ? 1 - Math.exp(-dt * 16) : 1);
      if (!target) continue;
      for (let i = 0; moving && i < steps; i++) {
        slot.vx += (144 * (target.x - slot.x) - 24 * slot.vx) * step;
        slot.vy += (144 * (target.y - slot.y) - 24 * slot.vy) * step;
        slot.x += slot.vx * step;
        slot.y += slot.vy * step;
      }
      if (!moving || (Math.abs(slot.x - target.x) + Math.abs(slot.y - target.y) < 0.01
        && Math.abs(slot.vx) + Math.abs(slot.vy) < 0.01)) {
        slot.x = target.x;
        slot.y = target.y;
        slot.vx = slot.vy = 0;
      }
    }
  }

  draw(context: CanvasRenderingContext2D, box: FieldBox, color: string, dt: number, moving: boolean): void {
    this.update(dt, moving);
    const { x, y, cellWidth, cellHeight } = box;
    const shown = this.slots.filter(({ alpha }) => alpha > 0.015);
    context.strokeStyle = context.fillStyle = color;
    context.lineWidth = 1;

    for (let i = 1; i < shown.length; i++) {
      const start = shown[i - 1];
      const end = shown[i];
      context.globalAlpha = Math.min(start.alpha, end.alpha) * 0.52;
      context.beginPath();
      context.moveTo(x + (start.x + 0.5) * cellWidth, y + (start.y + 0.5) * cellHeight);
      context.lineTo(x + (end.x + 0.5) * cellWidth, y + (end.y + 0.5) * cellHeight);
      context.stroke();
    }

    context.font = '10px "JetBrains Mono Variable", monospace';
    context.textBaseline = 'bottom';
    for (const slot of shown) {
      const left = x + (slot.x - 4) * cellWidth;
      const top = y + (slot.y - 4) * cellHeight;
      const width = 9 * cellWidth;
      const height = 9 * cellHeight;
      const corner = Math.min(7, height / 3);
      context.globalAlpha = slot.alpha * 0.1;
      context.fillRect(left, top, width, height);
      context.globalAlpha = slot.alpha * 0.58;
      context.strokeRect(left, top, width, height);
      context.globalAlpha = slot.alpha;
      context.beginPath();
      for (const dx of [0, 1]) {
        for (const dy of [0, 1]) {
          const px = left + dx * width;
          const py = top + dy * height;
          context.moveTo(px, py + (1 - 2 * dy) * corner);
          context.lineTo(px, py);
          context.lineTo(px + (1 - 2 * dx) * corner, py);
        }
      }
      context.stroke();
      const coordinate = (n: number) => n.toFixed(Number.isInteger(n) ? 0 : 1);
      context.fillText(`${coordinate(slot.x)},${coordinate(slot.y)}`, left, top - 3);
    }
    context.globalAlpha = 1;
  }
}
