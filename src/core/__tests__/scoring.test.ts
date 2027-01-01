import { describe, expect, it } from 'vitest';
import {
  assignMoveGrade,
  computeMoveGainCp,
  computePower01,
  evaluateMove,
  evaluateTimeout,
  MATE_EQUIV_CP,
} from '../scoring';
import type { FairPuzzle } from '../../types/puzzle';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function makePuzzle(overrides: Partial<FairPuzzle> = {}): FairPuzzle {
  return {
    id: 'p1',
    fen: START_FEN,
    sideToMove: 'white',
    baselineEvalCp: 100,
    bestMove: 'e2e4',
    bestGainCp: 350,
    tier: 'medium',
    moves: {
      e2e4: { evalCp: 450, note: 'Sharp central strike' },
      d2d4: { evalCp: 220, note: 'Solid alternative' },
      a2a3: { evalCp: 110 },
      h2h4: { evalCp: -50, note: 'Weakens kingside' },
    },
    fallbackEvalCp: -100,
    themes: ['tactics'],
    source: {
      provider: 'original',
      license: 'CC0-1.0',
    },
    ...overrides,
  };
}

describe('scoring', () => {
  describe('computeMoveGainCp', () => {
    it('computes gain from moves map and uses fallbackEvalCp for unmapped moves', () => {
      const puzzle = makePuzzle({ baselineEvalCp: 100, fallbackEvalCp: -100 });

      const best = computeMoveGainCp(puzzle, 'e2e4');
      expect(best.evalCp).toBe(450);
      expect(best.rawGainCp).toBe(350);
      expect(best.isWinningMate).toBe(false);
      expect(best.note).toBe('Sharp central strike');

      const fallback = computeMoveGainCp(puzzle, 'g1f3');
      expect(fallback.evalCp).toBe(-100);
      expect(fallback.rawGainCp).toBe(-200);
      expect(fallback.isWinningMate).toBe(false);
      expect(fallback.note).toBeUndefined();
    });

    it('maps winning mateIn > 0 to at least MATE_EQUIV_CP and does not treat negative mateIn as winning', () => {
      const puzzle = makePuzzle({
        baselineEvalCp: 50,
        bestMove: 'e2e4',
        bestGainCp: 1150,
        tier: 'jackpot',
        moves: {
          e2e4: { evalCp: 900, mateIn: 2, note: 'Forced mate in 2' },
          d2d4: { evalCp: 1500, mateIn: 1 },
          c2c4: { evalCp: -800, mateIn: -2 },
        },
      });

      const mateWithLowerEval = computeMoveGainCp(puzzle, 'e2e4');
      expect(mateWithLowerEval.isWinningMate).toBe(true);
      expect(mateWithLowerEval.mateIn).toBe(2);
      expect(mateWithLowerEval.rawGainCp).toBe(MATE_EQUIV_CP - 50);

      const mateWithHigherEval = computeMoveGainCp(puzzle, 'd2d4');
      expect(mateWithHigherEval.isWinningMate).toBe(true);
      expect(mateWithHigherEval.rawGainCp).toBe(1500 - 50);

      const gettingMated = computeMoveGainCp(puzzle, 'c2c4');
      expect(gettingMated.isWinningMate).toBe(false);
      expect(gettingMated.rawGainCp).toBe(-850);
    });
  });

  describe('computePower01', () => {
    it('maps gains across blunder, neutral, positive exponential curve, cap, and winning mate', () => {
      expect(computePower01(-100, false)).toBe(0);
      expect(computePower01(-450, false)).toBe(0);
      expect(computePower01(0, false)).toBe(0);

      expect(computePower01(150, false)).toBeCloseTo(0.3127, 2);
      expect(computePower01(350, false)).toBeCloseTo(0.5831, 2);
      expect(computePower01(700, false)).toBeCloseTo(0.8262, 2);

      // Capped at 0.96 for non-mate huge gains
      expect(computePower01(5000, false)).toBe(0.96);

      // Winning mate is always 1.0 unless blunder (rawGainCp <= -100 is handled first, though winning mate has positive gain)
      expect(computePower01(1200, true)).toBe(1.0);
    });
  });

  describe('assignMoveGrade', () => {
    it('assigns every MoveGrade category according to SPEC thresholds', () => {
      expect(assignMoveGrade(500, true, true, true)).toBe('timeout');
      expect(assignMoveGrade(500, true, false, false)).toBe('mate');
      expect(assignMoveGrade(-100, false, false, false)).toBe('blunder');
      expect(assignMoveGrade(-250, false, false, false)).toBe('blunder');

      // brilliant requires both isBestMove and rawGainCp >= 280
      expect(assignMoveGrade(280, false, true, false)).toBe('brilliant');
      expect(assignMoveGrade(280, false, false, false)).toBe('great');
      expect(assignMoveGrade(279, false, true, false)).toBe('great');

      expect(assignMoveGrade(200, false, false, false)).toBe('great');
      expect(assignMoveGrade(199, false, false, false)).toBe('good');
      expect(assignMoveGrade(50, false, false, false)).toBe('good');
      expect(assignMoveGrade(49, false, true, false)).toBe('weak');
      expect(assignMoveGrade(-99, false, false, false)).toBe('weak');
    });
  });

  describe('evaluateMove', () => {
    it('uses lowest-index tie-breaker for bestBoardIndex and computes ratios and boardStates', () => {
      const b0 = makePuzzle({ id: 'b0', bestMove: 'e2e4', bestGainCp: 80, tier: 'quiet' });
      const b1 = makePuzzle({ id: 'b1', bestMove: 'd2d4', bestGainCp: 500, tier: 'large' });
      const b2 = makePuzzle({ id: 'b2', bestMove: 'c2c4', bestGainCp: 500, tier: 'large' });
      const b3 = makePuzzle({ id: 'b3', bestMove: 'g1f3', bestGainCp: 250, tier: 'small' });

      const roundBoards = [b0, b1, b2, b3];
      const playedPuzzle = makePuzzle({
        id: 'b2',
        baselineEvalCp: 0,
        bestMove: 'c2c4',
        bestGainCp: 500,
        tier: 'large',
        moves: {
          c2c4: { evalCp: 500, note: 'Best move on b2' },
          e2e4: { evalCp: 250, note: 'Decent alternative' },
        },
      });
      roundBoards[2] = playedPuzzle;

      const outcome = evaluateMove(
        3,
        playedPuzzle,
        'e2e4',
        'e4',
        2,
        roundBoards,
        4000,
        10000,
      );

      expect(outcome.roundIndex).toBe(3);
      expect(outcome.selectedBoardIndex).toBe(2);
      expect(outcome.puzzleId).toBe('b2');
      expect(outcome.playedMoveUci).toBe('e2e4');
      expect(outcome.playedMoveSan).toBe('e4');
      expect(outcome.bestMoveUci).toBe('c2c4');
      // b1 and b2 tie at 500 -> lowest index 1 wins
      expect(outcome.bestBoardIndex).toBe(1);
      expect(outcome.maxRoundGainCp).toBe(500);
      expect(outcome.rawGainCp).toBe(250);
      expect(outcome.boardChoiceRatio).toBeCloseTo(0.5, 5);
      expect(outcome.speedBonus01).toBeCloseTo(0.4, 5);
      expect(outcome.grade).toBe('great');
      expect(outcome.note).toBe('Decent alternative');
      expect(outcome.timedOut).toBe(false);

      expect(outcome.boardStates).toHaveLength(4);
      expect(outcome.boardStates[1].wasBestBoard).toBe(true);
      expect(outcome.boardStates[2].wasBestBoard).toBe(false);
      expect(outcome.boardStates[2].wasSelected).toBe(true);
      expect(outcome.boardStates[2].playedMoveUci).toBe('e2e4');
      expect(outcome.boardStates[2].note).toBe('Decent alternative');
      expect(outcome.boardStates[0].wasSelected).toBe(false);
      expect(outcome.boardStates[0].playedMoveUci).toBeNull();
    });

    it('clamps boardChoiceRatio and speedBonus01 to [0, 1]', () => {
      const b0 = makePuzzle({
        id: 'b0',
        baselineEvalCp: 0,
        bestMove: 'e2e4',
        bestGainCp: 40,
        tier: 'quiet',
        moves: { e2e4: { evalCp: 150 } },
      });
      const b1 = makePuzzle({ id: 'b1', bestGainCp: 20, tier: 'quiet' });
      const b2 = makePuzzle({ id: 'b2', bestGainCp: 10, tier: 'quiet' });
      const b3 = makePuzzle({ id: 'b3', bestGainCp: 10, tier: 'quiet' });

      const outcome = evaluateMove(0, b0, 'e2e4', 'e4', 0, [b0, b1, b2, b3], 15000, 10000);
      expect(outcome.boardChoiceRatio).toBe(1);
      expect(outcome.speedBonus01).toBe(1);

      const zeroDur = evaluateMove(0, b0, 'g1f3', 'Nf3', 0, [b0, b1, b2, b3], -50, 0);
      expect(zeroDur.boardChoiceRatio).toBe(0);
      expect(zeroDur.speedBonus01).toBe(0);
    });
  });

  describe('evaluateTimeout', () => {
    it('returns a timeout outcome with zeroed scores and unselected boardStates', () => {
      const b0 = makePuzzle({ id: 'b0', bestMove: 'e2e4', bestGainCp: 120, tier: 'small' });
      const b1 = makePuzzle({ id: 'b1', bestMove: 'd2d4', bestGainCp: 700, tier: 'large' });
      const b2 = makePuzzle({ id: 'b2', bestMove: 'c2c4', bestGainCp: 700, tier: 'large' });
      const b3 = makePuzzle({ id: 'b3', bestMove: 'g1f3', bestGainCp: 30, tier: 'quiet' });

      const outcome = evaluateTimeout(2, [b0, b1, b2, b3], 10000);

      expect(outcome.roundIndex).toBe(2);
      expect(outcome.selectedBoardIndex).toBeNull();
      expect(outcome.puzzleId).toBeNull();
      expect(outcome.playedMoveUci).toBeNull();
      expect(outcome.playedMoveSan).toBeNull();
      expect(outcome.bestBoardIndex).toBe(1);
      expect(outcome.bestMoveUci).toBe('d2d4');
      expect(outcome.maxRoundGainCp).toBe(700);
      expect(outcome.rawGainCp).toBe(0);
      expect(outcome.power01).toBe(0);
      expect(outcome.boardChoiceRatio).toBe(0);
      expect(outcome.grade).toBe('timeout');
      expect(outcome.timeRemainingMs).toBe(0);
      expect(outcome.roundDurationMs).toBe(10000);
      expect(outcome.speedBonus01).toBe(0);
      expect(outcome.timedOut).toBe(true);

      expect(outcome.boardStates).toHaveLength(4);
      for (const bs of outcome.boardStates) {
        expect(bs.wasSelected).toBe(false);
        expect(bs.playedMoveUci).toBeNull();
      }
      expect(outcome.boardStates[1].wasBestBoard).toBe(true);
      expect(outcome.boardStates[2].wasBestBoard).toBe(false);
    });
  });
});
