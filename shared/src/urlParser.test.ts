import { describe, expect, it } from 'vitest';
import {
  extractYouTubeId,
  isSafeImageUrl,
  isValidDanceId,
  parseMediaUrl,
} from './urlParser.js';

describe('urlParser', () => {
  it('extracts YouTube video IDs from common URL formats', () => {
    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('not a video')).toBeNull();
    expect(extractYouTubeId('too-short')).toBeNull();
    expect(extractYouTubeId('has!symbols!')).toBeNull();
  });

  it('parses YouTube, SoundCloud, and direct audio links', () => {
    expect(parseMediaUrl('https://youtu.be/dQw4w9WgXcQ')).toMatchObject({
      sourceType: 'youtube',
      mediaId: 'dQw4w9WgXcQ',
    });
    expect(parseMediaUrl('https://soundcloud.com/artist/midnight-fern')).toMatchObject({
      sourceType: 'soundcloud',
      fallbackTitle: 'midnight fern',
    });
    expect(parseMediaUrl('https://example.com/music/forest-waltz.mp3?token=1')).toMatchObject({
      sourceType: 'audio',
      fallbackTitle: 'forest waltz',
    });
    expect(parseMediaUrl('/api/media/abc123_-')).toMatchObject({
      sourceType: 'audio',
    });
  });

  it('rejects unsafe or unsupported URLs', () => {
    expect(parseMediaUrl('javascript:alert(1)')).toBeNull();
    expect(parseMediaUrl('ftp://example.com/song.mp3')).toBeNull();
    expect(parseMediaUrl('https://example.com/page.html')).toBeNull();
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('https://example.com/bg.png')).toBe(true);
    expect(isSafeImageUrl('/cursors/imported/moth/frame-000.png')).toBe(true);
    expect(isSafeImageUrl('/cursors/imported/../secret.png')).toBe(false);
  });

  it('validates invitation codes', () => {
    expect(isValidDanceId('moss-418')).toBe(true);
    expect(isValidDanceId('a')).toBe(false);
    expect(isValidDanceId('BAD CODE!')).toBe(false);
  });
});
