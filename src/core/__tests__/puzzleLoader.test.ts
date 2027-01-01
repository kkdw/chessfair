import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CUSTOM_PUZZLE_SETS_STORAGE_KEY,
  deleteCustomPuzzleSet,
  getCustomPuzzleSets,
  loadBuiltInIndex,
  loadBuiltInPuzzleSet,
  resolveActivePuzzleSet,
  saveCustomPuzzleSet,
  validateAndParsePuzzleSet,
  validatePuzzleSetJsonText,
} from '../puzzleLoader';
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
      return store.has(key) ? store.get(key)! : null;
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

function makeValidPuzzle(id: string, overrides: Partial<FairPuzzle> = {}): FairPuzzle {
  return {
    id,
    fen: START_FEN,
    setupMove: 'e2e4',
    sideToMove: 'black',
    baselineEvalCp: 20,
    bestMove: 'e7e5',
    bestGainCp: 10,
    tier: 'quiet',
    moves: {
      e7e5: { evalCp: 30, note: 'King pawn response' },
      c7c5: { evalCp: 25 },
    },
    fallbackEvalCp: 0,
    themes: ['opening'],
    source: {
      provider: 'original',
      license: 'CC0-1.0',
    },
    ...overrides,
  };
}

function makeValidSet(id = 'custom-set-1', count = 4): PuzzleSetV1 {
  return {
    schemaVersion: 1,
    id,
    name: `Set ${id}`,
    description: 'Test puzzle set',
    author: 'QA',
    license: 'CC0-1.0',
    createdAt: '2027-01-01T00:00:00Z',
    tags: ['test'],
    puzzles: Array.from({ length: count }, (_, idx) => makeValidPuzzle(`${id}-p${idx + 1}`)),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('puzzleLoader', () => {
  describe('validateAndParsePuzzleSet & validatePuzzleSetJsonText', () => {
    it('accepts a valid PuzzleSetV1 with >= 4 legal puzzles', () => {
      const set = makeValidSet('valid-1', 4);
      const res = validateAndParsePuzzleSet(set);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.puzzleSet.id).toBe('valid-1');
        expect(res.puzzleSet.puzzles).toHaveLength(4);
      }

      const textRes = validatePuzzleSetJsonText(JSON.stringify(set));
      expect(textRes.ok).toBe(true);
    });

    it('rejects sets with fewer than 4 puzzles and malformed JSON', () => {
      const tooSmall = makeValidSet('small', 3);
      const smallRes = validateAndParsePuzzleSet(tooSmall);
      expect(smallRes.ok).toBe(false);
      if (!smallRes.ok) {
        expect(smallRes.errors.join(' ')).toMatch(/4/);
      }

      const badJson = validatePuzzleSetJsonText('{ not valid json');
      expect(badJson.ok).toBe(false);
      if (!badJson.ok) {
        expect(badJson.errors[0]).toMatch(/Invalid JSON/i);
      }
    });

    it('rejects illegal FEN, illegal setupMove, setupMove wrong sideToMove, illegal bestMove, and illegal candidate moves', () => {
      const badFenSet = makeValidSet('bad-fen', 4);
      badFenSet.puzzles[0] = makeValidPuzzle('p-bad-fen', { fen: 'invalid-fen' });
      expect(validateAndParsePuzzleSet(badFenSet).ok).toBe(false);

      const badSetupSet = makeValidSet('bad-setup', 4);
      badSetupSet.puzzles[1] = makeValidPuzzle('p-bad-setup', { setupMove: 'e2e5' });
      expect(validateAndParsePuzzleSet(badSetupSet).ok).toBe(false);

      const wrongTurnSet = makeValidSet('wrong-turn', 4);
      wrongTurnSet.puzzles[0] = makeValidPuzzle('p-wrong-turn', {
        setupMove: 'e2e4',
        sideToMove: 'white',
        bestMove: 'd2d4',
        moves: { d2d4: { evalCp: 30 } },
      });
      const wrongTurnRes = validateAndParsePuzzleSet(wrongTurnSet);
      expect(wrongTurnRes.ok).toBe(false);
      if (!wrongTurnRes.ok) {
        expect(wrongTurnRes.errors.join(' ')).toMatch(/sideToMove/i);
      }

      const badBestMoveSet = makeValidSet('bad-best', 4);
      badBestMoveSet.puzzles[2] = makeValidPuzzle('p-bad-best', {
        bestMove: 'e7e4',
        moves: { e7e4: { evalCp: 100 } },
      });
      expect(validateAndParsePuzzleSet(badBestMoveSet).ok).toBe(false);

      const badCandidateSet = makeValidSet('bad-cand', 4);
      badCandidateSet.puzzles[3] = makeValidPuzzle('p-bad-cand', {
        moves: {
          e7e5: { evalCp: 30 },
          a1a8: { evalCp: 10 }, // illegal for black after e2e4
        },
      });
      expect(validateAndParsePuzzleSet(badCandidateSet).ok).toBe(false);
    });
  });

  describe('custom puzzle set localStorage CRUD', () => {
    it('saves, reads, updates, and deletes custom puzzle sets using Storage', () => {
      const storage = createMemoryStorage();
      expect(getCustomPuzzleSets(storage)).toEqual([]);

      const set1 = makeValidSet('c1', 4);
      const set2 = makeValidSet('c2', 4);

      saveCustomPuzzleSet(set1, storage);
      saveCustomPuzzleSet(set2, storage);
      expect(getCustomPuzzleSets(storage).map((s) => s.id)).toEqual(['c1', 'c2']);

      // Updating existing ID replaces rather than duplicating
      const updatedSet1 = { ...set1, name: 'Updated C1' };
      saveCustomPuzzleSet(updatedSet1, storage);
      const loaded = getCustomPuzzleSets(storage);
      expect(loaded).toHaveLength(2);
      expect(loaded.find((s) => s.id === 'c1')?.name).toBe('Updated C1');

      const afterDelete = deleteCustomPuzzleSet('c1', storage);
      expect(afterDelete.map((s) => s.id)).toEqual(['c2']);
      expect(getCustomPuzzleSets(storage).map((s) => s.id)).toEqual(['c2']);
    });

    it('gracefully returns empty array on corrupt storage JSON', () => {
      const storage = createMemoryStorage();
      storage.setItem(CUSTOM_PUZZLE_SETS_STORAGE_KEY, '{corrupt');
      expect(getCustomPuzzleSets(storage)).toEqual([]);
    });
  });

  describe('loadBuiltInIndex, loadBuiltInPuzzleSet, resolveActivePuzzleSet', () => {
    it('loads built-in index and puzzle set via fetch with baseUrl', async () => {
      const starterSet = makeValidSet('starter-fairground', 4);
      const indexPayload = {
        sets: [
          {
            id: 'starter-fairground',
            name: 'Starter Fairground',
            description: 'Starter pack',
            file: 'starter-fairground.json',
            count: 4,
            license: 'CC0-1.0',
          },
        ],
      };

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/ChessFair/puzzles/index.json') {
          return new Response(JSON.stringify(indexPayload), { status: 200 });
        }
        if (url === '/ChessFair/puzzles/starter-fairground.json') {
          return new Response(JSON.stringify(starterSet), { status: 200 });
        }
        return new Response('Not Found', { status: 404, statusText: 'Not Found' });
      });
      vi.stubGlobal('fetch', fetchMock);

      const index = await loadBuiltInIndex('/ChessFair/');
      expect(index).toHaveLength(1);
      expect(index[0].id).toBe('starter-fairground');

      const loadedSet = await loadBuiltInPuzzleSet('starter-fairground', '/ChessFair');
      expect(loadedSet.id).toBe('starter-fairground');
      expect(loadedSet.puzzles).toHaveLength(4);
    });

    it('throws on HTTP failure when loading index or set', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('Error', { status: 500, statusText: 'Server Error' })),
      );

      await expect(loadBuiltInIndex('/')).rejects.toThrow(/500/);
      await expect(loadBuiltInPuzzleSet('missing.json', '/')).rejects.toThrow(/500/);
    });

    it('resolves custom set first and falls back to starter-fairground when activeId is missing', async () => {
      const storage = createMemoryStorage();
      const customSet = makeValidSet('my-custom', 4);
      saveCustomPuzzleSet(customSet, storage);

      const starterSet = makeValidSet('starter-fairground', 4);
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('puzzles/index.json')) {
          return new Response(
            JSON.stringify({
              sets: [
                {
                  id: 'starter-fairground',
                  name: 'Starter',
                  description: 'Starter',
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
          return new Response(JSON.stringify(starterSet), { status: 200 });
        }
        return new Response('Not Found', { status: 404, statusText: 'Not Found' });
      });
      vi.stubGlobal('fetch', fetchMock);

      const resolvedCustom = await resolveActivePuzzleSet('my-custom', '/', storage);
      expect(resolvedCustom.id).toBe('my-custom');
      expect(fetchMock).not.toHaveBeenCalled();

      const fallback = await resolveActivePuzzleSet('deleted-custom-id', '/', storage);
      expect(fallback.id).toBe('starter-fairground');
    });
  });
});
