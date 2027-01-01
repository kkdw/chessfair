import { describe, expect, it } from 'vitest';
import {
  addTickets,
  getDefaultMetaState,
  loadMeta,
  META_STORAGE_KEY,
  PRIZES,
  recordGameResult,
  resetMeta,
  saveMeta,
  unlockPrize,
  updateSettings,
} from '../metaStore';
import type { MiniGameSummary } from '../../games/types';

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

describe('metaStore', () => {
  it('getDefaultMetaState returns expected initial state with brown theme unlocked', () => {
    const def = getDefaultMetaState();
    expect(def.tickets).toBe(0);
    expect(def.totalTicketsEarned).toBe(0);
    expect(def.unlockedPrizes).toEqual([]);
    expect(def.unlockedThemes).toEqual(['brown']);
    expect(def.settings.boardTheme).toBe('brown');
    expect(def.settings.difficulty).toBe('classic');
    expect(def.settings.soundEnabled).toBe(true);
    expect(def.settings.musicEnabled).toBe(true);
    expect(def.settings.autoQueen).toBe(true);
    expect(def.settings.activePuzzleSetId).toBe('starter-fairground');
    expect(def.bestScores['horse-race']).toEqual({ bestScore: 0, gamesPlayed: 0, wins: 0 });
    expect(def.bestScores.hoops).toEqual({ bestScore: 0, gamesPlayed: 0, wins: 0 });
    expect(def.bestScores['shooting-gallery']).toEqual({ bestScore: 0, gamesPlayed: 0, wins: 0 });
    expect(def.bestScores['high-striker']).toEqual({ bestScore: 0, gamesPlayed: 0, wins: 0 });
  });

  it('loadMeta handles missing/corrupt JSON, deep-merges partial legacy JSON, and guarantees brown theme', () => {
    const storage = createMemoryStorage();
    expect(loadMeta(storage)).toEqual(getDefaultMetaState());

    storage.setItem(META_STORAGE_KEY, '{not-json');
    expect(loadMeta(storage)).toEqual(getDefaultMetaState());

    // Partial legacy state missing several fields and missing 'brown' in unlockedThemes
    storage.setItem(
      META_STORAGE_KEY,
      JSON.stringify({
        tickets: 75,
        bestScores: {
          hoops: { bestScore: 19, gamesPlayed: 3, wins: 2 },
        },
        unlockedThemes: ['midnight'],
        settings: {
          difficulty: 'blitz',
          boardTheme: 'midnight',
        },
      }),
    );

    const loaded = loadMeta(storage);
    expect(loaded.tickets).toBe(75);
    expect(loaded.bestScores.hoops).toEqual({ bestScore: 19, gamesPlayed: 3, wins: 2 });
    expect(loaded.bestScores['horse-race']).toEqual({ bestScore: 0, gamesPlayed: 0, wins: 0 });
    expect(loaded.unlockedThemes).toContain('brown');
    expect(loaded.unlockedThemes).toContain('midnight');
    expect(loaded.settings.difficulty).toBe('blitz');
    expect(loaded.settings.boardTheme).toBe('midnight');
    expect(loaded.settings.soundEnabled).toBe(true);
    expect(loaded.settings.musicEnabled).toBe(true);
    expect(loaded.settings.activePuzzleSetId).toBe('starter-fairground');
  });

  it('saveMeta and addTickets persist ticket balances', () => {
    const storage = createMemoryStorage();
    const initial = getDefaultMetaState();
    initial.tickets = 10;
    saveMeta(initial, storage);

    expect(loadMeta(storage).tickets).toBe(10);

    const afterAdd = addTickets(25, storage);
    expect(afterAdd.tickets).toBe(35);
    expect(afterAdd.totalTicketsEarned).toBe(25);
    expect(loadMeta(storage).tickets).toBe(35);
  });

  it('recordGameResult updates tickets, totalTicketsEarned, bestScore, gamesPlayed, and wins', () => {
    const storage = createMemoryStorage();

    const winSummary: MiniGameSummary = {
      score: 18,
      maxPossibleScore: 23,
      rankLabel: 'Sharpshooter',
      ticketsEarned: 45,
      stats: [],
      won: true,
    };
    const afterFirst = recordGameResult('hoops', winSummary, storage);
    expect(afterFirst.tickets).toBe(45);
    expect(afterFirst.totalTicketsEarned).toBe(45);
    expect(afterFirst.bestScores.hoops).toEqual({ bestScore: 18, gamesPlayed: 1, wins: 1 });

    const lowerLossSummary: MiniGameSummary = {
      score: 9,
      maxPossibleScore: 23,
      rankLabel: 'Rookie',
      ticketsEarned: 10,
      stats: [],
      won: false,
    };
    const afterSecond = recordGameResult('hoops', lowerLossSummary, storage);
    expect(afterSecond.tickets).toBe(55);
    expect(afterSecond.totalTicketsEarned).toBe(55);
    expect(afterSecond.bestScores.hoops).toEqual({ bestScore: 18, gamesPlayed: 2, wins: 1 });
  });

  it('unlockPrize handles trophy, theme unlock, insufficient tickets, already unlocked, and not found', () => {
    const storage = createMemoryStorage();

    const missing = unlockPrize('non-existent-prize', storage);
    expect(missing.success).toBe(false);
    expect(missing.reason).toBe('not-found');

    const trophy = PRIZES.find((p) => p.category === 'trophy')!;
    const themePrize = PRIZES.find((p) => p.category === 'theme' && p.themeId === 'midnight')!;

    const broke = unlockPrize(trophy.id, storage);
    expect(broke.success).toBe(false);
    expect(broke.reason).toBe('insufficient-tickets');

    addTickets(trophy.cost + themePrize.cost, storage);

    const unlockedTrophy = unlockPrize(trophy.id, storage);
    expect(unlockedTrophy.success).toBe(true);
    expect(unlockedTrophy.state.unlockedPrizes).toContain(trophy.id);
    expect(unlockedTrophy.state.tickets).toBe(themePrize.cost);

    const duplicate = unlockPrize(trophy.id, storage);
    expect(duplicate.success).toBe(false);
    expect(duplicate.reason).toBe('already-unlocked');

    const unlockedTheme = unlockPrize(themePrize.id, storage);
    expect(unlockedTheme.success).toBe(true);
    expect(unlockedTheme.state.unlockedPrizes).toContain(themePrize.id);
    expect(unlockedTheme.state.unlockedThemes).toContain('midnight');
    expect(unlockedTheme.state.tickets).toBe(0);
  });

  it('updateSettings blocks locked boardTheme and allows unlocked themes and other settings', () => {
    const storage = createMemoryStorage();

    const blocked = updateSettings({ boardTheme: 'crimson', soundEnabled: false }, storage);
    expect(blocked.settings.boardTheme).toBe('brown');
    expect(blocked.settings.soundEnabled).toBe(false);

    addTickets(100, storage);
    unlockPrize('theme-midnight', storage);

    const allowed = updateSettings(
      { boardTheme: 'midnight', difficulty: 'casual', autoQueen: false },
      storage,
    );
    expect(allowed.settings.boardTheme).toBe('midnight');
    expect(allowed.settings.difficulty).toBe('casual');
    expect(allowed.settings.autoQueen).toBe(false);
  });

  it('resetMeta restores default state in storage', () => {
    const storage = createMemoryStorage();
    addTickets(200, storage);
    unlockPrize('theme-midnight', storage);
    updateSettings({ boardTheme: 'midnight', difficulty: 'blitz' }, storage);

    const reset = resetMeta(storage);
    expect(reset).toEqual(getDefaultMetaState());
    expect(loadMeta(storage)).toEqual(getDefaultMetaState());
  });
});
