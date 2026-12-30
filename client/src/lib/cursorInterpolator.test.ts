import { describe, expect, it } from 'vitest';
import { CursorInterpolator } from './cursorInterpolator';

describe('CursorInterpolator', () => {
  it('interpolates smoothly between bracketing samples and drops out-of-order seqs', () => {
    const interp = new CursorInterpolator();
    interp.push({ x: 0.2, y: 0.2, seq: 1, serverTime: 1000, pressing: false });
    interp.push({ x: 0.6, y: 0.4, seq: 3, serverTime: 1100, pressing: true });
    // Out-of-order seq 2 should be ignored
    interp.push({ x: 0.99, y: 0.99, seq: 2, serverTime: 1050, pressing: false });

    const mid = interp.evaluate(1100, 50); // renderTime = 1050
    expect(mid.hasSample).toBe(true);
    expect(mid.x).toBeCloseTo(0.4, 2);
    expect(mid.y).toBeCloseTo(0.3, 2);
  });

  it('clamps extrapolated coordinates to normalized [0..1] range', () => {
    const interp = new CursorInterpolator();
    interp.push({ x: 0.9, y: 0.9, seq: 1, serverTime: 1000, pressing: false });
    interp.push({ x: 0.99, y: 0.99, seq: 2, serverTime: 1040, pressing: false });

    const result = interp.evaluate(1180, 50); // renderTime = 1130 -> extrapolates past 1.0
    expect(result.x).toBeLessThanOrEqual(1);
    expect(result.y).toBeLessThanOrEqual(1);
    expect(result.x).toBeGreaterThanOrEqual(0);
    expect(result.y).toBeGreaterThanOrEqual(0);
  });
});
