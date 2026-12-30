import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeExpectedMediaTime, type ServerMessage } from '@the-cursor-dance/shared';
import { DanceManager, PLAY_LEAD_BUFFER_MS, type ConnectionSink } from './dances.js';

function createFakeSink(): ConnectionSink & { messages: ServerMessage[]; closed: boolean } {
  const messages: ServerMessage[] = [];
  return {
    messages,
    closed: false,
    send(msg) {
      messages.push(msg);
    },
    close() {
      this.closed = true;
    },
  };
}

describe('DanceManager', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces a strict 2-dancer cap with no spectators', () => {
    const manager = new DanceManager();
    const id = manager.createInvitation();

    const s1 = createFakeSink();
    const s2 = createFakeSink();
    const s3 = createFakeSink();

    const d1 = manager.joinDance(s1, id, 'Fern');
    const d2 = manager.joinDance(s2, id, 'Willow');
    const d3 = manager.joinDance(s3, id, 'Third');

    expect(d1).not.toBeNull();
    expect(d2).not.toBeNull();
    expect(d3).toBeNull();
    expect(s3.messages.at(-1)).toMatchObject({
      type: 'dance:error',
      code: 'DANCE_FULL',
      message: 'This dance is already underway for two.',
    });
    manager.dispose();
  });

  it('allows a disconnected partner to rejoin within grace window', () => {
    vi.useFakeTimers();
    const manager = new DanceManager({ reconnectGraceMs: 15_000 });
    const id = manager.createInvitation();

    const s1 = createFakeSink();
    const joined = manager.joinDance(s1, id, 'Fern')!;
    const joinMsg = s1.messages.find((m) => m.type === 'dance:joined');
    if (!joinMsg || joinMsg.type !== 'dance:joined') throw new Error('missing joined');

    manager.disconnectDancer(id, joined.dancerId, s1);
    vi.advanceTimersByTime(5_000);

    const s1Retry = createFakeSink();
    const rejoined = manager.joinDance(s1Retry, id, 'Fern', joinMsg.rejoinToken);
    expect(rejoined?.dancerId).toBe(joined.dancerId);
    manager.dispose();
  });

  it('relays normalized cursor positions without echoing back to sender', () => {
    const manager = new DanceManager();
    const id = manager.createInvitation();
    const s1 = createFakeSink();
    const s2 = createFakeSink();
    const d1 = manager.joinDance(s1, id, 'Fern')!;
    manager.joinDance(s2, id, 'Willow');
    s1.messages.length = 0;
    s2.messages.length = 0;

    manager.handleMessage(id, d1.dancerId, {
      type: 'cursor:move',
      x: 1.4,
      y: -0.2,
      seq: 7,
      clientTime: 1000,
      pressing: true,
    });

    expect(s1.messages).toHaveLength(0);
    expect(s2.messages).toEqual([
      expect.objectContaining({
        type: 'cursor:remote',
        fromId: d1.dancerId,
        x: 1,
        y: 0,
        seq: 7,
        pressing: true,
      }),
    ]);
    manager.dispose();
  });

  it('handles shared queue playback, anchor math, and deduplicated ended events', () => {
    let clockNow = 10_000;
    const manager = new DanceManager({ now: () => clockNow });
    const id = manager.createInvitation();
    const s1 = createFakeSink();
    const s2 = createFakeSink();
    const d1 = manager.joinDance(s1, id, 'Fern')!;
    const d2 = manager.joinDance(s2, id, 'Willow')!;

    manager.handleMessage(id, d1.dancerId, {
      type: 'music:queue_add',
      track: { sourceType: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ', mediaId: 'dQw4w9WgXcQ', title: 'Track 1' },
    });
    manager.handleMessage(id, d2.dancerId, {
      type: 'music:queue_add',
      track: { sourceType: 'audio', url: '/api/media/abc', title: 'Track 2' },
    });

    const snap = manager.getSnapshot(id)!;
    expect(snap.playback.currentTrack?.title).toBe('Track 1');
    expect(snap.playback.queue).toHaveLength(1);
    expect(snap.playback.anchorServerTime).toBe(10_000 + PLAY_LEAD_BUFFER_MS);
    expect(computeExpectedMediaTime(snap.playback, 15_120)).toBeCloseTo(5, 2);

    const track1Id = snap.playback.currentTrack!.id;
    clockNow = 20_000;
    // Both dancers report Track 1 ended -> only advances once!
    manager.handleMessage(id, d1.dancerId, { type: 'music:ended', trackId: track1Id });
    manager.handleMessage(id, d2.dancerId, { type: 'music:ended', trackId: track1Id });

    const after = manager.getSnapshot(id)!;
    expect(after.playback.currentTrack?.title).toBe('Track 2');
    expect(after.playback.queue).toHaveLength(0);
    manager.dispose();
  });

  it('syncs backdrop presets across both dancers', () => {
    const manager = new DanceManager();
    const id = manager.createInvitation();
    const s1 = createFakeSink();
    const s2 = createFakeSink();
    const d1 = manager.joinDance(s1, id, 'Fern')!;
    manager.joinDance(s2, id, 'Willow');
    s2.messages.length = 0;

    manager.handleMessage(id, d1.dancerId, {
      type: 'bg:set',
      presetId: 'lantern-rain',
      synced: true,
    });

    expect(s2.messages).toEqual([
      {
        type: 'bg:state',
        background: {
          presetId: 'lantern-rain',
          synced: true,
          updatedBy: d1.dancerId,
        },
      },
    ]);
    manager.dispose();
  });
});
