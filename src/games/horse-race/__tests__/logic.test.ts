import { describe, expect, it } from 'vitest';
import {
  createInitialRaceState,
  HORSE_RACE_META,
  stepHorseRace,
  summarizeHorseRace,
} from '../logic';
import type { MoveGrade, RoundOutcome } from '../../../types/game';

function makeOutcome(
  roundIndex: number,
  overrides: Partial<RoundOutcome> = {},
): RoundOutcome {
  return {
    roundIndex,
    selectedBoardIndex: 0,
    puzzleId: `p-${roundIndex}`,
    playedMoveUci: 'e2e4',
    playedMoveSan: 'e4',
    bestMoveUci: 'e2e4',
    bestBoardIndex: 0,
    maxRoundGainCp: 400,
    rawGainCp: 400,
    power01: 0.75,
    boardChoiceRatio: 1,
    grade: 'great' as MoveGrade,
    timeRemainingMs: 6000,
    roundDurationMs: 10000,
    speedBonus01: 0.6,
    timedOut: false,
    boardStates: [],
    ...overrides,
  };
}

describe('horse-race logic', () => {
  it('exposes HORSE_RACE_META and initializes 4 named runners at progress 0', () => {
    expect(HORSE_RACE_META.id).toBe('horse-race');
    expect(HORSE_RACE_META.totalRounds).toBe(6);

    const initial = createInitialRaceState();
    expect(initial.round).toBe(0);
    expect(initial.totalRounds).toBe(6);
    expect(initial.finished).toBe(false);
    expect(initial.runners.map((r) => r.name)).toEqual([
      'Pawn Star',
      'Knight Mare',
      'Bishop Bolt',
      'Rook Rocket',
    ]);
    expect(initial.runners.filter((r) => r.isPlayer)).toHaveLength(1);
    for (const r of initial.runners) {
      expect(r.progress01).toBe(0);
      expect(r.distance).toBe(0);
    }
  });

  it('triggers turbo gallop on power01 >= 0.9 and stumble/zero stride on blunder or timeout', () => {
    const s0 = createInitialRaceState();

    const s1 = stepHorseRace(
      s0,
      makeOutcome(0, { power01: 0.9, speedBonus01: 0.8, grade: 'brilliant' }),
    );
    expect(s1.round).toBe(1);
    expect(s1.lastPlayerTurbo).toBe(true);
    expect(s1.lastPlayerStumbled).toBe(false);
    expect(s1.turboCount).toBe(1);
    expect(s1.stumbleCount).toBe(0);
    expect(s1.lastPlayerStride).toBeGreaterThan(0.15);
    const pawnAfterTurbo = s1.runners.find((r) => r.isPlayer)!;
    expect(pawnAfterTurbo.turboGallop).toBe(true);
    expect(pawnAfterTurbo.distance).toBe(s1.lastPlayerStride);

    const s2 = stepHorseRace(
      s1,
      makeOutcome(1, { power01: 0, speedBonus01: 0, grade: 'blunder' }),
    );
    expect(s2.lastPlayerTurbo).toBe(false);
    expect(s2.lastPlayerStumbled).toBe(true);
    expect(s2.lastPlayerStride).toBe(0);
    expect(s2.stumbleCount).toBe(1);
    expect(s2.runners.find((r) => r.isPlayer)!.distance).toBe(pawnAfterTurbo.distance);

    const s3 = stepHorseRace(
      s2,
      makeOutcome(2, { power01: 0.5, grade: 'timeout', timedOut: true }),
    );
    expect(s3.lastPlayerStumbled).toBe(true);
    expect(s3.lastPlayerStride).toBe(0);
    expect(s3.stumbleCount).toBe(2);
  });

  it('computes 1st place win, podium payouts, and accuracy bonuses over 6 rounds', () => {
    let state = createInitialRaceState();
    const history: RoundOutcome[] = [];

    for (let r = 0; r < HORSE_RACE_META.totalRounds; r++) {
      const outcome = makeOutcome(r, {
        power01: 1.0,
        speedBonus01: 0.9,
        grade: 'mate',
        selectedBoardIndex: 0,
        bestBoardIndex: 0,
      });
      history.push(outcome);
      state = stepHorseRace(state, outcome);
    }

    expect(state.finished).toBe(true);
    expect(state.playerRank).toBe(1);
    expect(state.turboCount).toBe(6);
    expect(state.stumbleCount).toBe(0);

    const summary = summarizeHorseRace(state, history);
    expect(summary.won).toBe(true);
    expect(summary.rankLabel).toBe('1st Place');
    // 1st (50) + 6 strong moves * 2 (12) + 6 turbos * 2 (12) + no stumble (5) = 79
    expect(summary.ticketsEarned).toBe(79);
    expect(summary.score).toBe(1000);
  });

  it('computes lower podium ranks (4th/3rd/2nd) and non-win payouts accurately', () => {
    // All timeouts -> 0 distance -> 4th place (base 5 tickets, 0 accuracy bonuses)
    let state4th = createInitialRaceState();
    const history4th: RoundOutcome[] = [];
    for (let r = 0; r < HORSE_RACE_META.totalRounds; r++) {
      const outcome = makeOutcome(r, {
        power01: 0,
        speedBonus01: 0,
        grade: 'timeout',
        timedOut: true,
        selectedBoardIndex: null,
      });
      history4th.push(outcome);
      state4th = stepHorseRace(state4th, outcome);
    }
    expect(state4th.playerRank).toBe(4);
    const summary4th = summarizeHorseRace(state4th, history4th);
    expect(summary4th.won).toBe(false);
    expect(summary4th.rankLabel).toBe('4th Place');
    expect(summary4th.ticketsEarned).toBe(5);

    // Total AI distances after 6 rounds: Knight Mare = 0.76, Bishop Bolt = 0.82, Rook Rocket = 0.88.
    // Target player distance between 0.76 and 0.82 -> 3rd place, and between 0.82 and 0.88 -> 2nd place.
    // Per round with power01=0.68, speed=0.3 -> stride = 0.03 + 0.68*0.125 + 0.3*0.04 = 0.127 -> 6*0.127 = 0.762 (3rd!)
    let state3rd = createInitialRaceState();
    const history3rd: RoundOutcome[] = [];
    for (let r = 0; r < HORSE_RACE_META.totalRounds; r++) {
      const outcome = makeOutcome(r, {
        power01: 0.68,
        speedBonus01: 0.3,
        grade: 'good',
      });
      history3rd.push(outcome);
      state3rd = stepHorseRace(state3rd, outcome);
    }
    expect(state3rd.playerRank).toBe(3);
    const summary3rd = summarizeHorseRace(state3rd, history3rd);
    expect(summary3rd.won).toBe(false);
    expect(summary3rd.rankLabel).toBe('3rd Place');
    // 3rd (15) + 0 strong + 0 turbo + no stumble (5) = 20
    expect(summary3rd.ticketsEarned).toBe(20);

    // Per round with power01=0.76, speed=0.4 -> stride = 0.03 + 0.095 + 0.016 = 0.141 -> 6*0.141 = 0.846 (2nd!)
    let state2nd = createInitialRaceState();
    const history2nd: RoundOutcome[] = [];
    for (let r = 0; r < HORSE_RACE_META.totalRounds; r++) {
      const outcome = makeOutcome(r, {
        power01: 0.76,
        speedBonus01: 0.4,
        grade: 'great',
      });
      history2nd.push(outcome);
      state2nd = stepHorseRace(state2nd, outcome);
    }
    expect(state2nd.playerRank).toBe(2);
    const summary2nd = summarizeHorseRace(state2nd, history2nd);
    expect(summary2nd.won).toBe(false);
    expect(summary2nd.rankLabel).toBe('2nd Place');
    // 2nd (30) + 6 strong * 2 (12) + 0 turbo + no stumble (5) = 47
    expect(summary2nd.ticketsEarned).toBe(47);
  });
});
