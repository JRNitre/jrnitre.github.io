export const GRID = 60;
export const ROWS = GRID / 2;
export const ASPECT = 3.45;
// Normalized position of the visible glyphs' lower-left edge in the sampled field.
export const GLYPH_ANCHOR = { x: 0.015, y: 0.94 };
const SUPERSAMPLE = 5;
const NOISE_SIZE = 128;
const LINE_WIDTHS = [0.38, 1.12, 2.28, 3.8];
const LINE_ALPHA = [0.15, 0.64, 0.93, 1];

type Point = { x: number; y: number };
export type FieldBox = Point & { cellWidth: number; cellHeight: number };

export function sampleWordmark(text: string, font: string): Float32Array | null {
  const size = GRID * SUPERSAMPLE;
  const source = document.createElement('canvas');
  source.width = source.height = size;
  try {
    const context = source.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.fillStyle = '#000';
    context.fillRect(0, 0, size, size);
    context.font = font;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';

    const metrics = context.measureText(text);
    const left = metrics.actualBoundingBoxLeft;
    const right = metrics.actualBoundingBoxRight;
    const ascent = metrics.actualBoundingBoxAscent;
    const descent = metrics.actualBoundingBoxDescent;
    const scale = Math.min(size * 0.9 / (left + right), size * 0.7 / ((ascent + descent) * ASPECT));
    context.translate(size * GLYPH_ANCHOR.x, size * GLYPH_ANCHOR.y);
    context.scale(scale, scale * ASPECT);
    context.fillStyle = '#fff';
    context.fillText(text, left, -descent);

    const pixels = context.getImageData(0, 0, size, size).data;
    const levels = new Float32Array(GRID * GRID);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const pixel = (y * size + x) * 4;
        const cell = Math.floor(y / SUPERSAMPLE) * GRID + Math.floor(x / SUPERSAMPLE);
        levels[cell] += (0.2126 * pixels[pixel] + 0.7152 * pixels[pixel + 1] + 0.0722 * pixels[pixel + 2])
          / (255 * SUPERSAMPLE ** 2);
      }
    }
    return levels;
  } finally {
    source.width = source.height = 0;
  }
}

function createNoise(): Float32Array {
  let state = 7319;
  return Float32Array.from({ length: NOISE_SIZE ** 2 }, () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967295 * 2 - 1;
  });
}

const noise = createNoise();
const mask = NOISE_SIZE - 1;
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function valueNoise(x: number, y: number): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const horizontal = smooth(x - column);
  const vertical = smooth(y - row);
  const left = column & mask;
  const right = (column + 1) & mask;
  const top = (row & mask) * NOISE_SIZE;
  const bottom = ((row + 1) & mask) * NOISE_SIZE;
  return lerp(lerp(noise[top + left], noise[top + right], horizontal),
    lerp(noise[bottom + left], noise[bottom + right], horizontal), vertical);
}

function lineWeight(level: number): number {
  if (level < 0.12) return 0;
  if (level < 0.42) return 1;
  if (level < 0.89) return 2;
  return 3;
}

export class WordmarkField {
  private readonly base = new Float32Array(GRID * ROWS);
  private readonly levels = new Float32Array(GRID * ROWS);
  private readonly dx = new Float32Array(GRID * ROWS);
  private readonly dy = new Float32Array(GRID * ROWS);
  private readonly vx = new Float32Array(GRID * ROWS);
  private readonly vy = new Float32Array(GRID * ROWS);

  constructor(source: Float32Array) {
    for (let i = 0; i < this.base.length; i++) {
      const top = Math.floor(i / GRID) * GRID * 2 + i % GRID;
      this.base[i] = (source[top] + source[top + GRID]) / 2;
    }
  }

  resetDisplacement(): void {
    for (const axis of [this.dx, this.dy, this.vx, this.vy]) axis.fill(0);
  }

  draw(context: CanvasRenderingContext2D, box: FieldBox, ink: string,
    elapsed: number, dt: number, pulse: number, pointer: Point): void {
    const paths = LINE_WIDTHS.map(() => new Path2D());
    const { x, y, cellWidth, cellHeight } = box;
    const radius = GRID * cellWidth / 4;
    const halfLength = Math.max(0.2, cellHeight - 0.35);
    for (let i = 0; i < this.base.length; i++) {
      const base = this.base[i];
      if (base === 0) continue;

      const column = i % GRID;
      const row = Math.floor(i / GRID) * 2;
      const px = x + (column + 0.5) * cellWidth;
      const py = y + (row + 1) * cellHeight;
      const variation = valueNoise(column * 0.15 + 17, row * 0.16 - elapsed * 0.17);
      const level = base * 0.94 + variation * 0.12 * (0.25 + base * 0.75);
      this.levels[i] = level;

      if (dt > 0) {
        const distance = pulse > 0 ? Math.hypot(px - pointer.x, py - pointer.y) : 0;
        const force = distance > 0 && distance < radius ? (1 - distance / radius) ** 2 * pulse * 25 / distance : 0;
        this.vx[i] += (145 * ((px - pointer.x) * force - this.dx[i]) - 19 * this.vx[i]) * dt;
        this.vy[i] += (145 * ((py - pointer.y) * force * 0.58 - this.dy[i]) - 19 * this.vy[i]) * dt;
        this.dx[i] += this.vx[i] * dt;
        this.dy[i] += this.vy[i] * dt;
      }

      const path = paths[lineWeight(level)];
      path.moveTo(px + this.dx[i], py + this.dy[i] - halfLength);
      path.lineTo(px + this.dx[i], py + this.dy[i] + halfLength);
    }

    context.strokeStyle = ink;
    context.lineCap = 'butt';
    for (let i = 0; i < paths.length; i++) {
      context.globalAlpha = LINE_ALPHA[i];
      context.lineWidth = LINE_WIDTHS[i] * cellWidth / 5.25;
      context.stroke(paths[i]);
    }
    context.globalAlpha = 1;
  }

  accumulate(target: Float32Array, box: FieldBox): void {
    target.fill(0);
    for (let i = 0; i < this.levels.length; i++) {
      const level = this.levels[i];
      if (level <= 0) continue;
      const x = i % GRID + this.dx[i] / box.cellWidth;
      const y = Math.floor(i / GRID) * 2 + this.dy[i] / box.cellHeight;
      const column = Math.floor(x);
      const row = Math.floor(y);
      const horizontal = x - column;
      const vertical = y - row;
      for (let dy = 0; dy <= 2; dy++) {
        const sampleRow = row + dy;
        if (sampleRow < 0 || sampleRow >= GRID) continue;
        // Both rows of the segment contribute to the middle row when displaced.
        const value = level * (dy === 0 ? 1 - vertical : dy === 1 ? 1 : vertical);
        if (column >= 0 && column < GRID) target[sampleRow * GRID + column] += value * (1 - horizontal);
        if (column + 1 >= 0 && column + 1 < GRID) target[sampleRow * GRID + column + 1] += value * horizontal;
      }
    }
  }
}
