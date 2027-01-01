import { describe, expect, it } from 'vitest';
import {
  BELL_HEIGHT_THRESHOLD,
  computeSwingHeight01,
  createInitialStrikerState,
  getRungForHeight,
  HIGH_STRIKER_META,
  stepHighStriker,
  summarizeHighStriker,
} from '../logic';
import type { MoveGrade, RoundOutcome } from '../../../types/game';

function makeOutcome(
  roundIndex: number,
  overrides: Partial<RoundOutcome> = {},
): RoundOutcome {
  return {
    roundIndex,
    selectedBoardIndex: 0,
    puzzleId: `hs-${roundIndex}`,
    playedMoveUci: 'e2e4',
    playedMoveSan: 'e4',
    bestMoveUci: 'e2e4',
    bestBoardIndex: 0,
    maxRoundGainCp: 400,
    rawGainCp: 400,
    power01: 0.9,
    boardChoiceRatio: 1,
    grade: 'brilliant' as MoveGrade,
    timeRemainingMs: 8000,
    roundDurationMs: 10000,
    speedBonus01: 0.8,
    timedOut: false,
    boardStates: [],
    ...overrides,
  };
}

describe('high-striker logic', () => {
  it('exposes HIGH_STRIKER_META and BELL_HEIGHT_THRESHOLD === 0.88', () => {
    expect(HIGH_STRIKER_META.id).toBe('high-striker');
    expect(HIGH_STRIKER_META.totalRounds).toBe(3);
    expect(BELL_HEIGHT_THRESHOLD).toBe(0.88);

    const initial = createInitialStrikerState();
    expect(initial.swings).toEqual([]);
    expect(initial.bestHeight01).toBe(0);
    expect(initial.bestRung).toBe('Pawn');
    expect(initial.cumulativePower).toBe(0);
    expect(initial.bellRang).toBe(false);
    expect(initial.bellCount).toBe(0);
  });

  it('computes swing height as 0 on blunder/timeout and high on mate/brilliant + speed', () => {
    expect(computeSwingHeight01(makeOutcome(0, { timedOut: true, grade: 'timeout' }))).toBe(0);
    expect(computeSwingHeight01(makeOutcome(0, { grade: 'blunder', power01: 0 }))).toBe(0);
    expect(computeSwingHeight01(makeOutcome(0, { power01: 0, speedBonus01: 1 }))).toBe(0);

    const mateFast = computeSwingHeight01(
      makeOutcome(0, { grade: 'mate', power01: 1.0, speedBonus01: 1.0 }),
    );
    expect(mateFast).toBeCloseTo(1.0, 5);

    const brilliantFast = computeSwingHeight01(
      makeOutcome(0, { grade: 'brilliant', power01: 0.9, speedBonus01: 0.8 }),
    );
    expect(brilliantFast).toBeCloseTo(0.9 * 0.85 + 0.8 * 0.15, 5);
    expect(brilliantFast).toBeGreaterThanOrEqual(BELL_HEIGHT_THRESHOLD);
  });

  it('maps height01 to rungs from Pawn up to GM BELL! at >= 0.88', () => {
    expect(getRungForHeight(0)).toBe('Pawn');
    expect(getRungForHeight(0.219)).toBe('Pawn');
    expect(getRungForHeight(0.22)).toBe('Knight');
    expect(getRungForHeight(0.4)).toBe('Bishop');
    expect(getRungForHeight(0.56)).toBe('Rook');
    expect(getRungForHeight(0.72)).toBe('Queen');
    expect(getRungForHeight(0.879)).toBe('Queen');
    expect(getRungForHeight(0.88)).toBe('GM BELL!');
    expect(getRungForHeight(1.0)).toBe('GM BELL!');
  });

  it('tracks bestHeight01, bestRung, cumulativePower, and bellCount across 3 swings', () => {
    let state = createInitialStrikerState();
    const history: RoundOutcome[] = [];

    // Swing 0: weak/moderate (~0.51 -> Bishop)
    const o0 = makeOutcome(0, { power01: 0.5, speedBonus01: 0.6, grade: 'good' });
    history.push(o0);
    state = stepHighStriker(state, o0);
    expect(state.bestRung).toBe('Bishop');
    expect(state.bellRang).toBe(false);

    // Swing 1: mate + fast -> 1.0 (GM BELL!)
    const o1 = makeOutcome(1, { power01: 1.0, speedBonus01: 1.0, grade: 'mate' });
    history.push(o1);
    state = stepHighStriker(state, o1);
    expect(state.bestRung).toBe('GM BELL!');
    expect(state.bellRang).toBe(true);
    expect(state.bellCount).toBe(1);

    // Swing 2: another bell ring (0.9 * 0.85 + 0.8 * 0.15 = 0.885 -> powerScore 89)
    const o2 = makeOutcome(2, { power01: 0.9, speedBonus01: 0.8, grade: 'brilliant' });
    history.push(o2);
    state = stepHighStriker(state, o2);
    expect(state.bellCount).toBe(2);
    expect(state.cumulativePower).toBe(Math.round((0.5 * 0.85 + 0.6 * 0.15) * 100) + 100 + 89);

    const summary = summarizeHighStriker(state, history);
    expect(summary.won).toBe(true);
    expect(summary.maxPossibleScore).toBe(300);
    expect(summary.rankLabel).toBe('Grandmaster Titan');
    // base round(241 / 10) = 24 + jackpotBonus (30 + 1*10 = 40) = 64
    expect(summary.ticketsEarned).toBe(64);
  });

  it('summarizes zero-score timeout runs as lost with 0 tickets', () => {
    let state = createInitialStrikerState();
    const history: RoundOutcome[] = [];
    for (let r = 0; r < HIGH_STRIKER_META.totalRounds; r++) {
      const o = makeOutcome(r, { timedOut: true, grade: 'timeout', power01: 0, speedBonus01: 0 });
      history.push(o);
      state = stepHighStriker(state, o);
    }

    const summary = summarizeHighStriker(state, history);
    expect(summary.score).toBe(0);
    expect(summary.won).toBe(false);
    expect(summary.ticketsEarned).toBe(0);
    expect(summary.rankLabel).toBe('Carnival Rookie');
  });
});
