import type { BoardSlotIndex, DealtBoard, DifficultyPreset } from '../types/game';
import type { AdvantageTier, FairPuzzle, PuzzleSetV1 } from '../types/puzzle';

export interface DealerOptions {
  seed?: number;
  difficulty?: DifficultyPreset;
  recentWindowSize?: number;
}

const HIGH_TIERS = new Set<AdvantageTier>(['medium', 'large', 'jackpot']);
const LOW_TIERS = new Set<AdvantageTier>(['quiet', 'small']);

const DIFFICULTY_WEIGHTS: Record<DifficultyPreset, Record<AdvantageTier, number>> = {
  casual: {
    quiet: 0.9,
    small: 1.1,
    medium: 1.5,
    large: 1.9,
    jackpot: 2.2,
  },
  classic: {
    quiet: 1.2,
    small: 1.2,
    medium: 1.2,
    large: 1.2,
    jackpot: 1.2,
  },
  blitz: {
    quiet: 2.0,
    small: 1.8,
    medium: 1.3,
    large: 0.9,
    jackpot: 0.7,
  },
};

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class QuadRoundDealer {
  private readonly puzzles: FairPuzzle[];
  private readonly recentWindowSize: number;
  private difficulty: DifficultyPreset;
  private baseSeed: number;
  private rng: () => number;
  private recentIndices: number[] = [];

  constructor(puzzleSet: PuzzleSetV1, options?: DealerOptions) {
    if (!puzzleSet || !Array.isArray(puzzleSet.puzzles) || puzzleSet.puzzles.length < 4) {
      throw new Error('PuzzleSetV1 must contain at least 4 puzzles for QuadRoundDealer');
    }

    this.puzzles = [...puzzleSet.puzzles];
    this.difficulty = options?.difficulty ?? 'classic';
    this.recentWindowSize = Math.max(
      0,
      Math.min(options?.recentWindowSize ?? 12, this.puzzles.length - 4),
    );
    this.baseSeed =
      options?.seed !== undefined ? options.seed >>> 0 : (Math.random() * 0xffffffff) >>> 0;
    this.rng = createMulberry32(this.baseSeed);
  }

  public reset(seed?: number): void {
    this.recentIndices = [];
    if (seed !== undefined) {
      this.baseSeed = seed >>> 0;
    }
    this.rng = createMulberry32(this.baseSeed);
  }

  public setDifficulty(difficulty: DifficultyPreset): void {
    this.difficulty = difficulty;
  }

  public dealRound(_roundIndex?: number): DealtBoard[] {
    const recentIndexSet = new Set(this.recentIndices);
    const recentIdSet = new Set(this.recentIndices.map((idx) => this.puzzles[idx].id));
    const allIndices = this.puzzles.map((_, idx) => idx);
    const eligibleByIds = allIndices.filter(
      (idx) => !recentIndexSet.has(idx) && !recentIdSet.has(this.puzzles[idx].id),
    );
    const eligibleIndices = allIndices.filter((idx) => !recentIndexSet.has(idx));
    const poolIndices =
      eligibleByIds.length >= 4
        ? eligibleByIds
        : eligibleIndices.length >= 4
          ? eligibleIndices
          : allIndices;

    const selectedEntries: { poolIndex: number; puzzle: FairPuzzle }[] = [];
    const selectedIndices = new Set<number>();
    const selectedIds = new Set<string>();

    const pickWeightedIndex = (candidateIndices: number[]): number | undefined => {
      if (candidateIndices.length === 0) {
        return undefined;
      }
      const weights = DIFFICULTY_WEIGHTS[this.difficulty];
      let totalWeight = 0;
      for (const idx of candidateIndices) {
        totalWeight += weights[this.puzzles[idx].tier];
      }
      let threshold = this.rng() * totalWeight;
      for (const idx of candidateIndices) {
        threshold -= weights[this.puzzles[idx].tier];
        if (threshold <= 0) {
          return idx;
        }
      }
      return candidateIndices[candidateIndices.length - 1];
    };

    const filterCandidates = (
      sourceIndices: number[],
      predicate?: (puzzle: FairPuzzle) => boolean,
    ): number[] => {
      const uniqueIdMatches = sourceIndices.filter(
        (idx) =>
          !selectedIndices.has(idx) &&
          !selectedIds.has(this.puzzles[idx].id) &&
          (!predicate || predicate(this.puzzles[idx])),
      );
      if (uniqueIdMatches.length > 0) {
        return uniqueIdMatches;
      }
      return sourceIndices.filter(
        (idx) => !selectedIndices.has(idx) && (!predicate || predicate(this.puzzles[idx])),
      );
    };

    const selectIndex = (idx: number | undefined): void => {
      if (idx === undefined) {
        return;
      }
      const puzzle = this.puzzles[idx];
      selectedEntries.push({ poolIndex: idx, puzzle });
      selectedIndices.add(idx);
      selectedIds.add(puzzle.id);
    };

    // Enforce Mixing Invariant: at least 1 high-tier (medium|large|jackpot)
    const highCandidates = filterCandidates(poolIndices, (p) => HIGH_TIERS.has(p.tier));
    selectIndex(pickWeightedIndex(highCandidates));

    // Enforce Mixing Invariant: at least 1 low-tier (quiet|small)
    const lowCandidates = filterCandidates(poolIndices, (p) => LOW_TIERS.has(p.tier));
    selectIndex(pickWeightedIndex(lowCandidates));

    // Fill remaining slots up to 4 from eligible pool
    while (selectedEntries.length < 4) {
      const remaining = filterCandidates(poolIndices);
      const nextIdx = pickWeightedIndex(remaining);
      if (nextIdx === undefined) {
        break;
      }
      selectIndex(nextIdx);
    }

    // Fallback safety if poolIndices somehow had < 4 distinct entries
    while (selectedEntries.length < 4) {
      const fallback = filterCandidates(allIndices);
      const nextIdx = pickWeightedIndex(fallback);
      if (nextIdx === undefined) {
        break;
      }
      selectIndex(nextIdx);
    }

    // Shuffle across the 4 board slots
    for (let i = selectedEntries.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const temp = selectedEntries[i];
      selectedEntries[i] = selectedEntries[j];
      selectedEntries[j] = temp;
    }

    // Update recent window
    if (this.recentWindowSize > 0) {
      for (const entry of selectedEntries) {
        this.recentIndices.push(entry.poolIndex);
      }
      while (this.recentIndices.length > this.recentWindowSize) {
        this.recentIndices.shift();
      }
    }

    return selectedEntries.map((entry, idx) => ({
      boardIndex: idx as BoardSlotIndex,
      puzzle: entry.puzzle,
    }));
  }
}
