import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../App';
import { GameSessionRunner } from '../GameSessionRunner';
import { getMiniGameMeta } from '../../games/registry';
import type { FairPuzzle, PuzzleSetV1 } from '../../types/puzzle';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makePuzzle(id: string, tier: FairPuzzle['tier']): FairPuzzle {
  const gainByTier: Record<FairPuzzle['tier'], number> = {
    quiet: 40,
    small: 180,
    medium: 350,
    large: 650,
    jackpot: 1200,
  };
  const gain = gainByTier[tier];
  return {
    id,
    fen: START_FEN,
    setupMove: 'e2e4',
    sideToMove: 'black',
    baselineEvalCp: 0,
    bestMove: 'e7e5',
    bestGainCp: gain,
    tier,
    moves: {
      e7e5: { evalCp: gain, ...(tier === 'jackpot' ? { mateIn: 1 } : {}) },
    },
    fallbackEvalCp: -50,
    themes: ['test'],
    source: { provider: 'original', license: 'CC0-1.0' },
  };
}

function makeSet(id = 'regression-set'): PuzzleSetV1 {
  return {
    schemaVersion: 1,
    id,
    name: 'Regression Set',
    description: 'Regression',
    author: 'Critic',
    license: 'CC0-1.0',
    createdAt: '2027-01-01T00:00:00Z',
    tags: [],
    puzzles: [
      makePuzzle('p1', 'quiet'),
      makePuzzle('p2', 'small'),
      makePuzzle('p3', 'medium'),
      makePuzzle('p4', 'jackpot'),
    ],
  };
}

describe('GameSessionRunner & FairgroundHub regressions', () => {
  const origGetContext = HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', createMemoryStorage());
    // Simulate unavailable 2D context (e.g., headless/jsdom) without stderr noise
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof origGetContext;
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = origGetContext;
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('HighStrikerCanvas completes animation and advances rounds even when 2D canvas context is null', () => {
    const set = makeSet();
    const meta = getMiniGameMeta('high-striker');
    const onComplete = vi.fn();

    render(
      <GameSessionRunner
        gameMeta={meta}
        puzzleSet={set}
        difficulty="blitz"
        autoQueen={true}
        boardTheme="brown"
        onExitToHub={vi.fn()}
        onSessionComplete={onComplete}
      />,
    );

    fireEvent.click(screen.getByText('Start Now'));
    expect(screen.getByText(/Round 1 \/ 3/i)).toBeTruthy();

    // Timeout round 1 -> animating
    act(() => {
      vi.advanceTimersByTime(7500);
    });
    // Animation duration (2000ms) + margin -> must advance to Round 2
    act(() => {
      vi.advanceTimersByTime(2500);
    });

    expect(screen.queryByText(/Round 2 \/ 3/i)).not.toBeNull();
  });

  it('FairgroundHub header mute toggle persists across entering and exiting a booth', async () => {
    const set = makeSet('starter-fairground');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('puzzles/index.json')) {
          return new Response(
            JSON.stringify({
              sets: [
                {
                  id: 'starter-fairground',
                  name: 'Starter Fairground Mix',
                  description: '32 puzzles',
                  file: 'starter-fairground.json',
                  count: 4,
                  license: 'CC0-1.0',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('puzzles/starter-fairground.json')) {
          return new Response(JSON.stringify(set), { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      }),
    );

    render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: /Mute sound effects/i }));
    expect(screen.getByRole('button', { name: /Unmute sound effects/i })).toBeTruthy();

    // Intro guide renders and can collapse/expand
    expect(screen.getByText(/Step Right Up to the Tactical Midway/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hide Guide/i }));
    expect(screen.queryByText(/1\. Scan All 4 Boards/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /How to Play/i }));
    expect(screen.getByText(/1\. Scan All 4 Boards/i)).toBeTruthy();

    // Music toggle persists across booth transitions
    fireEvent.click(screen.getByRole('button', { name: /Mute fairground music/i }));
    expect(screen.getByRole('button', { name: /Play fairground music/i })).toBeTruthy();

    fireEvent.click(screen.getByText('Derby Downs'));
    fireEvent.click(screen.getByText(/Back to Fairground/i));

    expect(screen.queryByRole('button', { name: /Unmute sound effects/i })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Play fairground music/i })).not.toBeNull();
  });
});
