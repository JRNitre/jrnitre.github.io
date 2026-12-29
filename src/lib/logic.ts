/** Times are microseconds relative to the start of the capture. Only transitions are stored. */
export interface Frame { start: number; end: number; label: string }
export interface Channel {
  name: string;
  initial: number;
  edges: number[];
  frames: Frame[];
}
export interface Capture { duration: number; channels: Channel[] }

const units: Record<string, number> = { ns: 0.001, us: 1, 'µs': 1, 'μs': 1, ms: 1000, s: 1e6 };
const format = (n: number) => String(Number(n.toPrecision(6)));
export function time(t: number) {
  if (t === 0) return '0 s';
  if (t < 1) return format(t * 1000) + ' ns';
  if (t < 1000) return format(t) + ' µs';
  if (t < 1e6) return format(t / 1000) + ' ms';
  return format(t / 1e6) + ' s';
}

export function frequency(delta: number) {
  if (!delta) return '—';
  const hz = 1e6 / delta;
  if (hz >= 1e6) return format(hz / 1e6) + ' MHz';
  if (hz >= 1e3) return format(hz / 1e3) + ' kHz';
  return format(hz) + ' Hz';
}

/** Index of the first transition strictly after t. */
export function after(edges: number[], t: number) {
  let lo = 0, hi = edges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (edges[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function level(c: Channel, t: number) {
  return c.initial ^ (after(c.edges, t) & 1);
}

export function trace(c: Channel, start: number, span: number) {
  let i = after(c.edges, start);
  let y = (c.initial ^ (i & 1)) ? 7 : 33;
  let path = 'M0 ' + y;
  let last = -1;
  for (; i < c.edges.length && c.edges[i] < start + span; i++) {
    const x = Math.round((c.edges[i] - start) / span * 10000) / 10;
    // Coalesce subpixel transitions without losing a narrow pulse.
    y = 40 - y;
    if (x !== last) path += 'H' + x + 'V' + y;
    else if (i + 1 === c.edges.length || Math.round((c.edges[i + 1] - start) / span * 10000) / 10 !== x) path += 'V' + y;
    last = x;
  }
  return path + 'H1000';
}

function makeChannel(name: string, initial: string): Channel {
  if (!name || !/^[01]$/.test(initial)) throw new Error('Expected a channel name and digital levels (0 or 1)');
  return { name, initial: Number(initial), edges: [], frames: [] };
}

function csv(lines: string[]): Capture {
  const cells = (line: string) => line.split(',').map((field) => field.trim().replace(/^"(.*)"$/, '$1').trim());
  const [header, ...names] = cells(lines[0]);
  const match = header.match(/^time(?:\s*(?:\((ns|[uµμ]s|ms|s)\)|\[(ns|[uµμ]s|ms|s)\]))?$/i);
  if (!match || lines.length < 3 || !names.length || names.length > 16) {
    throw new Error('Expected Time [s],CH0,… and at least two samples, up to 16 channels');
  }
  const scale = units[(match[1] || match[2] || 's').toLowerCase()];
  let first = 0, duration = 0;
  let channels: Channel[] = [];
  for (let i = 1; i < lines.length; i++) {
    const [stamp, ...values] = cells(lines[i]);
    const t = Number(stamp);
    if (!stamp || !Number.isFinite(t) || values.length !== names.length || values.some(v => !/^[01]$/.test(v))) {
      throw new Error('Invalid digital sample at row ' + (i + 1));
    }
    if (i === 1) {
      first = t;
      channels = names.map((name, index) => makeChannel(name, values[index]));
    } else {
      const next = (t - first) * scale;
      if (!(next > duration)) throw new Error('Time must increase at row ' + (i + 1));
      duration = next;
      channels.forEach((c, index) => {
        if ((c.initial ^ (c.edges.length & 1)) !== Number(values[index])) c.edges.push(next);
      });
    }
  }
  return { duration, channels };
}

function samples(lines: string[]): Capture {
  const match = lines[0]?.match(/^step\s*=\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*(ns|[uµμ]s|ms|s)$/i);
  if (!match || lines.length < 2 || lines.length > 17) throw new Error('Expected step = 1 us followed by 1–16 channels');
  const step = Number(match[1]) * units[match[2].toLowerCase()];
  let size = 0;
  const channels = lines.slice(1).map((line) => {
    const split = line.indexOf(':');
    const bits = line.slice(split + 1).replace(/\s/g, '');
    if (split < 1 || !/^[01]+$/.test(bits)) throw new Error('Expected channel: 0101');
    if (size && bits.length !== size) throw new Error('Channels must have equal sample counts');
    size = bits.length;
    const c = makeChannel(line.slice(0, split).trim(), bits[0]);
    for (let i = 1; i < size; i++) if (bits[i] !== bits[i - 1]) c.edges.push(i * step);
    return c;
  });
  return { channels, duration: size * step };
}

export function parseCapture(source: string): Capture {
  if (source.length > 2 * 1024 * 1024) throw new Error('Capture exceeds 2 MiB');
  const lines = source.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  let baud = 0;
  const option = lines[0]?.match(/^baud\s*=\s*(\d+)$/i);
  if (option) {
    baud = Number(option[1]);
    if (!Number.isFinite(baud) || baud < 1) throw new Error('Invalid UART baud rate');
    lines.shift();
  }
  const capture = lines[0]?.includes(',') ? csv(lines) : samples(lines);
  const { channels, duration } = capture;
  if (!Number.isFinite(duration) || duration < 1e-6) throw new Error('Invalid capture duration');
  const named = new Map(channels.map(c => [c.name.toUpperCase(), c]));
  if (named.size !== channels.length) throw new Error('Duplicate channel name');
  const clock = named.get('SCLK') ?? named.get('SCK');
  const cs = named.get('CS') ?? named.get('/CS');
  const scl = named.get('SCL'), sda = named.get('SDA');
  if (scl && sda) decodeI2C(scl, sda);
  for (const [name, c] of named) {
    if (clock && (name === 'MOSI' || name === 'MISO')) decodeSPI(clock, c, cs, duration);
    if (baud && /^(TX|RX|UART)$/.test(name)) decodeUART(c, baud, duration);
    if (/^PWM\d*$/.test(name)) decodePWM(c);
  }
  return capture;
}

const hex = (byte: number) => '0x' + byte.toString(16).toUpperCase().padStart(2, '0');

// SPI mode 0, MSB first, active-low select. A select pulse breaks any partial word.
function decodeSPI(clock: Channel, data: Channel, cs: Channel | undefined, duration: number) {
  let word = 0, bits = 0, first = 0, selection = -1;
  for (let i = clock.initial; i < clock.edges.length; i += 2) {
    const t = clock.edges[i];
    if (cs) {
      const current = after(cs.edges, t);
      if (current !== selection) {
        bits = word = 0;
        selection = current;
      }
      if (cs.initial ^ (current & 1)) continue;
    }
    if (!bits) first = i;
    word = word * 2 + level(data, t);
    if (++bits === 8) {
      const start = clock.edges[first - 1] ?? Math.max(0, clock.edges[first] * 2 - clock.edges[first + 1]);
      data.frames.push({
        start: Math.max(start, cs?.edges[selection - 1] ?? 0),
        end: Math.min(clock.edges[i + 1] ?? duration, cs?.edges[selection] ?? duration),
        label: hex(word),
      });
      word = bits = 0;
    }
  }
}

// Detect START/STOP on SDA while SCL is high. Each ninth rising edge samples ACK.
function decodeI2C(scl: Channel, sda: Channel) {
  let active = false, address = false, word = 0, bits = 0, start = 0;
  let i = 0, j = 0, clock = scl.initial, data = sda.initial;
  while (i < scl.edges.length || j < sda.edges.length) {
    const t = Math.min(scl.edges[i] ?? Infinity, sda.edges[j] ?? Infinity);
    const toggle = scl.edges[i] === t;
    if (sda.edges[j] === t) {
      j++;
      data ^= 1;
      if (clock && !toggle) {
        active = !data;
        address = true;
        bits = word = 0;
      }
    }
    if (!toggle) continue;
    i++;
    clock ^= 1;
    if (!active || !clock) continue;
    if (!bits) start = scl.edges[i - 2] ?? t;
    if (bits++ < 8) word = word * 2 + data;
    else {
      const value = address ? hex(word >> 1) + (word & 1 ? ' R' : ' W') : hex(word);
      sda.frames.push({ start, end: scl.edges[i] ?? t, label: value + (data ? ' NACK' : ' ACK') });
      address = false;
      bits = word = 0;
    }
  }
}

function decodeUART(c: Channel, baud: number, duration: number) {
  const bit = 1e6 / baud;
  let busy = 0;
  for (let i = 1 - c.initial; i < c.edges.length; i += 2) {
    const start = c.edges[i];
    if (start < busy || start + 9.5 * bit > duration || level(c, start + bit / 2)) continue;
    let byte = 0;
    for (let b = 0; b < 8; b++) byte |= level(c, start + (1.5 + b) * bit) << b;
    busy = start + 9.5 * bit;
    c.frames.push({ start, end: Math.min(duration, start + 10 * bit), label: level(c, busy) ? hex(byte) : 'ERR' });
  }
}

function decodePWM(c: Channel) {
  for (let i = c.initial; i + 2 < c.edges.length; i += 2) {
    const [start, fall, end] = c.edges.slice(i, i + 3);
    const duty = Number((100 * (fall - start) / (end - start)).toFixed(2));
    c.frames.push({ start, end, label: frequency(end - start) + ' · ' + duty + '%' });
  }
}
