import { describe, expect, it } from 'vitest';
import {
  computeGalleryComboMultiplier,
  createInitialGalleryState,
  GALLERY_BASE_POINTS,
  selectGalleryTarget,
  SHOOTING_GALLERY_META,
  stepGallery,
  summarizeGallery,
} from '../logic';
import type { MoveGrade, RoundOutcome } from '../../../types/game';

function makeOutcome(
  roundIndex: number,
  overrides: Partial<RoundOutcome> = {},
): RoundOutcome {
  return {
    roundIndex,
    selectedBoardIndex: 0,
    puzzleId: `gal-${roundIndex}`,
    playedMoveUci: 'e2e4',
    playedMoveSan: 'e4',
    bestMoveUci: 'e2e4',
    bestBoardIndex: 0,
    maxRoundGainCp: 400,
    rawGainCp: 400,
    power01: 0.85,
    boardChoiceRatio: 1,
    grade: 'brilliant' as MoveGrade,
    timeRemainingMs: 5000,
    roundDurationMs: 10000,
    speedBonus01: 0.5,
    timedOut: false,
    boardStates: [],
    ...overrides,
  };
}

describe('shooting-gallery logic', () => {
  it('exposes SHOOTING_GALLERY_META and initial empty state', () => {
    expect(SHOOTING_GALLERY_META.id).toBe('shooting-gallery');
    expect(SHOOTING_GALLERY_META.totalRounds).toBe(6);

    const initial = createInitialGalleryState();
    expect(initial.score).toBe(0);
    expect(initial.combo).toBe(0);
    expect(initial.maxCombo).toBe(0);
    expect(initial.hits).toBe(0);
    expect(initial.misses).toBe(0);
  });

  it('selects target tiers strictly at SPEC thresholds with expected base points', () => {
    expect(selectGalleryTarget(0.95, true)).toBe('miss');
    expect(selectGalleryTarget(0.249, false)).toBe('miss');

    expect(selectGalleryTarget(0.25, false)).toBe('duck');
    expect(selectGalleryTarget(0.549, false)).toBe('duck');

    expect(selectGalleryTarget(0.55, false)).toBe('knight');
    expect(selectGalleryTarget(0.799, false)).toBe('knight');

    expect(selectGalleryTarget(0.8, false)).toBe('queen');
    expect(selectGalleryTarget(1.0, false)).toBe('queen');

    expect(GALLERY_BASE_POINTS).toEqual({
      miss: 0,
      duck: 100,
      knight: 250,
      queen: 500,
    });
  });

  it('applies combo multiplier capped at 2.0x and resets combo on miss', () => {
    expect(computeGalleryComboMultiplier(1)).toBe(1.0);
    expect(computeGalleryComboMultiplier(2)).toBe(1.25);
    expect(computeGalleryComboMultiplier(3)).toBe(1.5);
    expect(computeGalleryComboMultiplier(4)).toBe(1.75);
    expect(computeGalleryComboMultiplier(5)).toBe(2.0);
    expect(computeGalleryComboMultiplier(6)).toBe(2.0);

    let state = createInitialGalleryState();
    // Hit 1: duck (100 * 1.0 = 100)
    state = stepGallery(state, makeOutcome(0, { power01: 0.3 }));
    expect(state.combo).toBe(1);
    expect(state.score).toBe(100);

    // Hit 2: knight (250 * 1.25 = 312.5 -> 313)
    state = stepGallery(state, makeOutcome(1, { power01: 0.6 }));
    expect(state.combo).toBe(2);
    expect(state.lastShot?.pointsAwarded).toBe(Math.round(250 * 1.25));

    // Miss resets combo to 0, preserves maxCombo = 2
    state = stepGallery(state, makeOutcome(2, { power01: 0.1 }));
    expect(state.combo).toBe(0);
    expect(state.maxCombo).toBe(2);
    expect(state.misses).toBe(1);
    expect(state.lastShot?.tier).toBe('miss');
    expect(state.lastShot?.pointsAwarded).toBe(0);

    // Next hit starts back at 1.0x multiplier
    state = stepGallery(state, makeOutcome(3, { power01: 0.9 }));
    expect(state.combo).toBe(1);
    expect(state.lastShot?.comboMultiplier).toBe(1.0);
    expect(state.lastShot?.pointsAwarded).toBe(500);
  });

  it('summarizes a 6-round perfect queen streak with combo bonus tickets and won=true', () => {
    let state = createInitialGalleryState();
    const history: RoundOutcome[] = [];

    for (let r = 0; r < SHOOTING_GALLERY_META.totalRounds; r++) {
      const outcome = makeOutcome(r, { power01: 0.9, grade: 'mate' });
      history.push(outcome);
      state = stepGallery(state, outcome);
    }

    // 500 + 625 + 750 + 875 + 1000 + 1000 = 4750
    expect(state.score).toBe(4750);
    expect(state.maxCombo).toBe(6);
    expect(state.tierCounts.queen).toBe(6);

    const summary = summarizeGallery(state, history);
    expect(summary.score).toBe(4750);
    expect(summary.maxPossibleScore).toBe(4750);
    expect(summary.won).toBe(true);
    expect(summary.rankLabel).toBe('Grandmaster Sharpshooter');
    // round(4750 / 95) + comboBonus (5) = 50 + 5 = 55
    expect(summary.ticketsEarned).toBe(55);
  });
});
