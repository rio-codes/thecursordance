import { describe, expect, it } from 'vitest';
import { parseXcurConf, selectBestSize } from './import-xcursor.js';

describe('import-xcursor', () => {
  it('parses static and animated xcur2png conf output and selects best size', () => {
    const sample = `
# size xhot yhot path delay
24 4 4 cursor_000.png 80
24 4 4 cursor_001.png 90
48 8 6 cursor_002.png 75
48 8 6 cursor_003.png 120
`;
    const parsed = parseXcurConf(sample);
    expect(parsed).toHaveLength(4);

    const best = selectBestSize(parsed, 48);
    expect(best).toHaveLength(2);
    expect(best[0]).toMatchObject({ size: 48, xhot: 8, yhot: 6, delayMs: 75 });
    expect(best[1]).toMatchObject({ size: 48, delayMs: 120 });
  });
});
