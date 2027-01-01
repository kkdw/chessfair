import { describe, expect, it } from 'vitest';
import {
  classifyShot,
  createInitialHoopsState,
  HOOPS_MAX_POSSIBLE_SCORE,
  HOOPS_META,
  stepHoops,
  summarizeHoops,
} from '../logic';
import type { MoveGrade, RoundOutcome } from '../../../types/game';

function makeOutcome(
  roundIndex: number,
  overrides: Partial<RoundOutcome> = {},
): RoundOutcome {
  return {
    roundIndex,
    selectedBoardIndex: 0,
    puzzleId: `hoops-${roundIndex}`,
    playedMoveUci: 'e2e4',
    playedMoveSan: 'e4',
    bestMoveUci: 'e2e4',
    bestBoardIndex: 0,
    maxRoundGainCp: 400,
    rawGainCp: 400,
    power01: 0.8,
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

describe('hoops logic', () => {
  it('exposes HOOPS_META and HOOPS_MAX_POSSIBLE_SCORE === 23', () => {
    expect(HOOPS_META.id).toBe('hoops');
    expect(HOOPS_META.totalRounds).toBe(5);
    expect(HOOPS_MAX_POSSIBLE_SCORE).toBe(23);

    const initial = createInitialHoopsState();
    expect(initial.score).toBe(0);
    expect(initial.maxPossibleScore).toBe(23);
    expect(initial.streak).toBe(0);
    expect(initial.shots).toEqual([]);
  });

  it('classifies shots strictly at SPEC boundary thresholds', () => {
    expect(classifyShot(0.95, true)).toBe('airball');
    expect(classifyShot(0, false)).toBe('airball');
    expect(classifyShot(0.149, false)).toBe('airball');

    expect(classifyShot(0.15, false)).toBe('rim-out');
    expect(classifyShot(0.379, false)).toBe('rim-out');

    expect(classifyShot(0.38, false)).toBe('bank');
    expect(classifyShot(0.719, false)).toBe('bank');

    expect(classifyShot(0.72, false)).toBe('swish');
    expect(classifyShot(1.0, false)).toBe('swish');
  });

  it('scores swishes (+3, +1 streak bonus when streakAfter >= 2), banks (+2 keeping streak), misses, and 2x Moneyball', () => {
    let state = createInitialHoopsState();

    // Round 0: swish -> +3, streak 1
    state = stepHoops(state, makeOutcome(0, { power01: 0.75 }));
    expect(state.score).toBe(3);
    expect(state.streak).toBe(1);
    expect(state.shots[0].streakBonus).toBe(0);

    // Round 1: bank -> +2, streak preserved at 1
    state = stepHoops(state, makeOutcome(1, { power01: 0.5 }));
    expect(state.score).toBe(5);
    expect(state.streak).toBe(1);
    expect(state.banks).toBe(1);

    // Round 2: swish -> +3 + 1 streak bonus (streakAfter = 2) = +4 -> total 9
    state = stepHoops(state, makeOutcome(2, { power01: 0.8 }));
    expect(state.score).toBe(9);
    expect(state.streak).toBe(2);
    expect(state.shots[2].streakBonus).toBe(1);

    // Round 3: rim-out -> 0, resets streak to 0 (bestStreak stays 2)
    state = stepHoops(state, makeOutcome(3, { power01: 0.25 }));
    expect(state.score).toBe(9);
    expect(state.streak).toBe(0);
    expect(state.bestStreak).toBe(2);
    expect(state.rimOuts).toBe(1);

    // Round 4 (final round = totalRounds - 1): Moneyball swish -> (3 + 0) * 2 = +6 -> total 15
    state = stepHoops(state, makeOutcome(4, { power01: 0.9 }));
    expect(state.score).toBe(15);
    expect(state.shots[4].isMoneyball).toBe(true);
    expect(state.shots[4].multiplier).toBe(2);
    expect(state.shots[4].pointsEarned).toBe(6);
  });

  it('reaches exact maxPossibleScore (23) on 5 consecutive swishes', () => {
    let state = createInitialHoopsState();
    const history: RoundOutcome[] = [];

    for (let r = 0; r < HOOPS_META.totalRounds; r++) {
      const outcome = makeOutcome(r, { power01: 0.95, grade: 'mate' });
      history.push(outcome);
      state = stepHoops(state, outcome);
    }

    // 3 + 4 + 4 + 4 + (4 * 2) = 23
    expect(state.score).toBe(23);
    expect(state.bestStreak).toBe(5);

    const summary = summarizeHoops(state, history);
    expect(summary.score).toBe(23);
    expect(summary.maxPossibleScore).toBe(23);
    expect(summary.won).toBe(true);
    expect(summary.rankLabel).toBe('Midway Legend');
    // round(1 * 45) + won (10) + moneyballMade (5) = 60
    expect(summary.ticketsEarned).toBe(60);
  });

  it('summarizes losing/low-scoring sessions accurately', () => {
    let state = createInitialHoopsState();
    const history: RoundOutcome[] = [];

    for (let r = 0; r < HOOPS_META.totalRounds; r++) {
      const outcome = makeOutcome(r, { power01: 0.1, timedOut: true, grade: 'timeout' });
      history.push(outcome);
      state = stepHoops(state, outcome);
    }

    expect(state.airballs).toBe(5);
    const summary = summarizeHoops(state, history);
    expect(summary.score).toBe(0);
    expect(summary.won).toBe(false);
    expect(summary.ticketsEarned).toBe(4);
  });
});
