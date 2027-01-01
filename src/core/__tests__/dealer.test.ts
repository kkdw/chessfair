import { describe, expect, it } from 'vitest';
import { QuadRoundDealer } from '../dealer';
import type { AdvantageTier, FairPuzzle, PuzzleSetV1 } from '../../types/puzzle';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function makeDummyPuzzle(id: string, tier: AdvantageTier): FairPuzzle {
  const gainByTier: Record<AdvantageTier, number> = {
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
    sideToMove: 'white',
    baselineEvalCp: 0,
    bestMove: 'e2e4',
    bestGainCp: gain,
    tier,
    moves: {
      e2e4: { evalCp: gain, ...(tier === 'jackpot' ? { mateIn: 1 } : {}) },
    },
    fallbackEvalCp: -50,
    themes: ['test'],
    source: {
      provider: 'original',
      license: 'CC0-1.0',
    },
  };
}

function makePuzzleSet(tiers: AdvantageTier[]): PuzzleSetV1 {
  return {
    schemaVersion: 1,
    id: 'dealer-test-set',
    name: 'Dealer Test Set',
    description: 'Set for dealer tests',
    author: 'Tester',
    license: 'CC0-1.0',
    createdAt: '2027-01-01T00:00:00Z',
    tags: [],
    puzzles: tiers.map((tier, idx) => makeDummyPuzzle(`p-${idx}-${tier}`, tier)),
  };
}

describe('QuadRoundDealer', () => {
  it('throws if the puzzle set has fewer than 4 puzzles', () => {
    const threeSet = makePuzzleSet(['quiet', 'small', 'medium']);
    expect(() => new QuadRoundDealer(threeSet)).toThrow();

    const emptySet = makePuzzleSet([]);
    expect(() => new QuadRoundDealer(emptySet)).toThrow();
  });

  it('deals 4 distinct boards with slot indices 0..3 per round', () => {
    const set = makePuzzleSet([
      'quiet',
      'quiet',
      'small',
      'small',
      'medium',
      'medium',
      'large',
      'jackpot',
    ]);
    const dealer = new QuadRoundDealer(set, { seed: 42 });

    for (let r = 0; r < 10; r++) {
      const boards = dealer.dealRound(r);
      expect(boards).toHaveLength(4);
      expect(boards.map((b) => b.boardIndex)).toEqual([0, 1, 2, 3]);
      const uniqueIds = new Set(boards.map((b) => b.puzzle.id));
      expect(uniqueIds.size).toBe(4);
    }
  });

  it('enforces the Mixing Invariant (>= 1 medium+ and >= 1 quiet|small when present)', () => {
    const set = makePuzzleSet([
      'quiet',
      'quiet',
      'quiet',
      'small',
      'small',
      'small',
      'medium',
      'medium',
      'large',
      'large',
      'jackpot',
      'jackpot',
    ]);
    const dealer = new QuadRoundDealer(set, { seed: 1234, recentWindowSize: 4 });

    const highTiers = new Set<AdvantageTier>(['medium', 'large', 'jackpot']);
    const lowTiers = new Set<AdvantageTier>(['quiet', 'small']);

    for (let r = 0; r < 30; r++) {
      const boards = dealer.dealRound(r);
      const hasHigh = boards.some((b) => highTiers.has(b.puzzle.tier));
      const hasLow = boards.some((b) => lowTiers.has(b.puzzle.tier));
      expect(hasHigh).toBe(true);
      expect(hasLow).toBe(true);
    }
  });

  it('enforces the No-Repeat Invariant across consecutive rounds within recentWindowSize', () => {
    // 16 puzzles, recentWindowSize = 8 -> rounds 0 and 1 (8 puzzles total) must be completely disjoint,
    // and round 2 cannot repeat round 1 (or round 0 while in window).
    const set = makePuzzleSet([
      'quiet', 'quiet', 'quiet', 'quiet',
      'small', 'small', 'small', 'small',
      'medium', 'medium', 'medium', 'medium',
      'large', 'large', 'jackpot', 'jackpot',
    ]);
    const dealer = new QuadRoundDealer(set, { seed: 99, recentWindowSize: 8 });

    const r0 = dealer.dealRound(0).map((b) => b.puzzle.id);
    const r1 = dealer.dealRound(1).map((b) => b.puzzle.id);
    const r2 = dealer.dealRound(2).map((b) => b.puzzle.id);

    for (const id of r1) {
      expect(r0).not.toContain(id);
    }
    for (const id of r2) {
      expect(r0).not.toContain(id);
      expect(r1).not.toContain(id);
    }
  });

  it('clamps recentWindowSize on minimal 4-puzzle sets without crashing or stalling', () => {
    const minimalSet = makePuzzleSet(['quiet', 'small', 'medium', 'jackpot']);
    const dealer = new QuadRoundDealer(minimalSet, { seed: 7, recentWindowSize: 12 });

    for (let r = 0; r < 20; r++) {
      const boards = dealer.dealRound(r);
      expect(boards).toHaveLength(4);
      expect(new Set(boards.map((b) => b.puzzle.id)).size).toBe(4);
    }
  });

  it('produces deterministic sequences for identical seeds and supports reset()', () => {
    const set = makePuzzleSet([
      'quiet', 'small', 'medium', 'large',
      'jackpot', 'quiet', 'small', 'medium',
      'large', 'jackpot', 'quiet', 'small',
    ]);

    const dealerA = new QuadRoundDealer(set, { seed: 2027 });
    const dealerB = new QuadRoundDealer(set, { seed: 2027 });

    const seqA = Array.from({ length: 6 }, (_, i) =>
      dealerA.dealRound(i).map((b) => b.puzzle.id),
    );
    const seqB = Array.from({ length: 6 }, (_, i) =>
      dealerB.dealRound(i).map((b) => b.puzzle.id),
    );
    expect(seqA).toEqual(seqB);

    dealerA.reset();
    const seqAfterReset = Array.from({ length: 6 }, (_, i) =>
      dealerA.dealRound(i).map((b) => b.puzzle.id),
    );
    expect(seqAfterReset).toEqual(seqA);

    dealerA.reset(555);
    const seqNewSeed = Array.from({ length: 6 }, (_, i) =>
      dealerA.dealRound(i).map((b) => b.puzzle.id),
    );
    expect(seqNewSeed).not.toEqual(seqA);
  });

  it('supports setDifficulty() while preserving invariants', () => {
    const set = makePuzzleSet([
      'quiet', 'quiet', 'quiet', 'small', 'small', 'small',
      'medium', 'medium', 'large', 'large', 'jackpot', 'jackpot',
    ]);
    const dealer = new QuadRoundDealer(set, { seed: 101, difficulty: 'blitz' });

    const highTiers = new Set<AdvantageTier>(['medium', 'large', 'jackpot']);
    const lowTiers = new Set<AdvantageTier>(['quiet', 'small']);

    for (const preset of ['blitz', 'classic', 'casual'] as const) {
      dealer.setDifficulty(preset);
      for (let r = 0; r < 5; r++) {
        const boards = dealer.dealRound(r);
        expect(boards).toHaveLength(4);
        expect(boards.some((b) => highTiers.has(b.puzzle.tier))).toBe(true);
        expect(boards.some((b) => lowTiers.has(b.puzzle.tier))).toBe(true);
      }
    }
  });
});
