import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  _resetFairMusicForTest,
  isFairMusicPlaying,
  setFairMusicDucked,
  startFairMusic,
  stopFairMusic,
} from '../fairMusic';

function createMockAudioContext() {
  const oscStarts = vi.fn();
  const rampCalls: number[] = [];

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn((val: number) => {
      rampCalls.push(val);
    }),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  class MockAudioContext {
    state: AudioContextState = 'running';
    currentTime = 0;
    destination = {};
    resume = vi.fn(async () => {
      this.state = 'running';
    });
    createOscillator = vi.fn(() => ({
      type: 'sine',
      frequency: makeParam(440),
      connect: vi.fn(),
      start: oscStarts,
      stop: vi.fn(),
    }));
    createGain = vi.fn(() => ({
      gain: makeParam(0.0001),
      connect: vi.fn(),
    }));
    createBiquadFilter = vi.fn(() => ({
      type: 'lowpass',
      frequency: makeParam(2400),
      Q: makeParam(0.7),
      connect: vi.fn(),
    }));
  }

  return { MockAudioContext, oscStarts, rampCalls };
}

describe('fairMusic', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    _resetFairMusicForTest();
  });

  afterEach(() => {
    _resetFairMusicForTest();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns false gracefully when Web Audio API is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(startFairMusic()).toBe(false);
    expect(isFairMusicPlaying()).toBe(false);
  });

  it('starts scheduling carousel waltz notes, supports ducking, and stops cleanly', () => {
    const { MockAudioContext, oscStarts, rampCalls } = createMockAudioContext();
    vi.stubGlobal('AudioContext', MockAudioContext);

    expect(startFairMusic()).toBe(true);
    expect(isFairMusicPlaying()).toBe(true);
    expect(oscStarts).toHaveBeenCalled();

    setFairMusicDucked(true);
    // Ducked volume should be lower than initial normal volume
    expect(rampCalls.length).toBeGreaterThanOrEqual(2);
    expect(rampCalls[rampCalls.length - 1]).toBeLessThan(rampCalls[0]);

    stopFairMusic();
    expect(isFairMusicPlaying()).toBe(false);
  });
});
