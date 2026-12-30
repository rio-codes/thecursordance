import { describe, expect, it } from 'vitest';
import { ClockSync } from './clockSync';

describe('ClockSync', () => {
  it('averages offset from the lowest-RTT samples and ignores spikes', () => {
    const clock = new ClockSync();
    // True server offset is +500ms
    clock.recordPong(1000, 1510, 1020); // rtt 20, offset 500
    clock.recordPong(2000, 2515, 2030); // rtt 30, offset 500
    clock.recordPong(3000, 3505, 3010); // rtt 10, offset 500
    // Asymmetric latency spike
    clock.recordPong(4000, 4800, 4400); // rtt 400, offset 600

    expect(clock.getRttMs()).toBe(10);
    expect(clock.getOffsetMs()).toBeCloseTo(500, 1);
    expect(clock.serverNow(5000)).toBeCloseTo(5500, 1);
  });
});
