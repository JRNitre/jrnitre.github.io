import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { frequency, level, parseCapture, time, trace } from '../logic';
import { Timeline } from '../logic-view';

const examples = [...readFileSync('src/content/blog/hello.md', 'utf8')
  .matchAll(/\x60{3}logic[^\n]*\n([\s\S]*?)\x60{3}/g)].map(match => match[1]);

describe('digital capture', () => {
  it('decodes the guide’s full-duplex SPI example at the documented timestamps', () => {
    const capture = parseCapture(examples[0]);
    expect(capture.duration).toBe(28);
    const [, clock, mosi, miso] = capture.channels;
    expect(mosi.frames[0]).toEqual({ start: 2, end: 10, label: '0x9F' });
    expect(miso.frames.map(f => f.label)).toEqual(['0x00', '0xEF', '0x40']);
    expect(level(clock, 2.49)).toBe(0);
    expect(level(clock, 2.5)).toBe(1);
    expect(trace(clock, 2.5, 1)).toBe('M0 7H500V33H1000');
    expect(parseCapture(examples[0].replace('1110', '1111').replace('0000000000000000', '0000000010000000'))
      .channels[2].frames).toHaveLength(2);
  });

  it('uses timestamps for uneven CSV rows and reads successive PWM duty cycles', () => {
    const capture = parseCapture(examples[1]);
    expect(capture.channels[0].frames.map(f => f.label)).toEqual(['10 kHz · 25%', '10 kHz · 50%', '10 kHz · 75%']);
    const offset = parseCapture('\uFEFF"Time [ms]","D0"\r\n-1,0\r\n-0.5,1\r\n2,1');
    expect(offset.duration).toBe(3000);
    expect(offset.channels[0].edges).toEqual([500]);
    expect(parseCapture('Time (s),A\n0,1\n0.000001,0').duration).toBe(1);
  });

  it('decodes I²C address, ACK, data and NACK', () => {
    const bits = '10100001' + '0' + '00111100' + '1';
    const scl = '11' + '010'.repeat(bits.length) + '011';
    const sda = '10' + [...bits].map(bit => bit.repeat(3)).join('') + '001';
    const capture = parseCapture('step = 1 us\nSCL: ' + scl + '\nSDA: ' + sda);
    expect(capture.channels[1].frames.map(f => f.label)).toEqual(['0x50 R ACK', '0x3C NACK']);
  });

  it('samples UART 8N1 LSB first and flags a missing stop bit', () => {
    const uart = 'baud = 1000000\nstep = 1 us\nTX: 11 0 10000010 ';
    expect(parseCapture(uart + '1').channels[0].frames).toEqual([{ start: 2, end: 12, label: '0x41' }]);
    expect(parseCapture(uart + '0').channels[0].frames[0].label).toBe('ERR');
    expect(parseCapture(uart).channels[0].frames).toEqual([]);
  });

  it.each(['', 'step = 1 us\nA: 11\nB: 1', 'step = 0 s\nA: 1', 'step = 1 s\nA: 1\na: 0',
    'Time [s],A\n0,1\n0,0', 'Time [us],A\n0,1\n2,5', 'Time [s],A\n0,1\n2,0,1',
    'Time [s],A\n0,1\nNaN,0', 'step = 1 ns\nD: 01x'])('rejects invalid input %s', (raw) => {
    expect(() => parseCapture(raw)).toThrow();
  });
});

describe('time axis', () => {
  it('keeps the zoom anchor fixed, clamps pans and never shifts absolute cursor times', () => {
    const view = new Timeline(parseCapture(examples[0]));
    expect(view.cursors).toEqual([2, 10]);
    view.zoom(2, 0.25);
    expect(view.at(0.25)).toBe(7);
    view.pan(1000);
    expect(view.start).toBe(14);
    view.pan(-1);
    expect(view.start).toBe(0);
    expect(view.cursors).toEqual([2, 10]);
    view.zoom(0.25);
    expect(view.span).toBe(28);
    expect(view.ticks(640).filter(t => t.major).map(t => t.value)).toEqual([0, 5, 10, 15, 20, 25]);
  });

  it('snaps to the nearest edge within tolerance and respects a lane filter', () => {
    const view = new Timeline(parseCapture(examples[0]));
    expect(view.snap(2.54, 0.1)).toBe(2.5);
    expect(view.snap(2.54, 0.1, 0)).toBe(2.54);
    expect(view.snap(2.54, 0.01)).toBe(2.54);
    expect(frequency(0)).toBe('—');
    expect(frequency(8)).toBe('125 kHz');
    expect(time(0.025)).toBe('25 ns');
  });
});
