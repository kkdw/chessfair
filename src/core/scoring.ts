import type {
  BoardSlotIndex,
  MoveGrade,
  RoundBoardSummary,
  RoundOutcome,
} from '../types/game';
import type { FairPuzzle } from '../types/puzzle';

export const MATE_EQUIV_CP = 1200;
export const MAX_POWER_CP = 1000;

export interface MoveGainResult {
  evalCp: number;
  mateIn?: number;
  rawGainCp: number;
  isWinningMate: boolean;
  note?: string;
}

export function computeMoveGainCp(puzzle: FairPuzzle, uciMove: string): MoveGainResult {
  const hasEntry = Object.prototype.hasOwnProperty.call(puzzle.moves, uciMove);
  const entry = hasEntry ? puzzle.moves[uciMove] : undefined;

  const evalCp = entry ? entry.evalCp : puzzle.fallbackEvalCp;
  const mateIn = entry?.mateIn;
  const note = entry?.note;
  const isWinningMate = mateIn !== undefined && mateIn > 0;
  const effectiveEval = isWinningMate ? Math.max(MATE_EQUIV_CP, evalCp) : evalCp;
  const rawGainCp = effectiveEval - puzzle.baselineEvalCp;

  return {
    evalCp,
    ...(mateIn !== undefined ? { mateIn } : {}),
    rawGainCp,
    isWinningMate,
    ...(note !== undefined ? { note } : {}),
  };
}

export function computePower01(rawGainCp: number, isWinningMate: boolean): number {
  if (rawGainCp <= -100) {
    return 0;
  }
  if (isWinningMate) {
    return 1.0;
  }
  return Math.min(0.96, 1 - Math.exp(-Math.max(0, rawGainCp) / 400));
}

export function assignMoveGrade(
  rawGainCp: number,
  isWinningMate: boolean,
  isBestMove: boolean,
  timedOut: boolean,
): MoveGrade {
  if (timedOut) {
    return 'timeout';
  }
  if (isWinningMate) {
    return 'mate';
  }
  if (rawGainCp <= -100) {
    return 'blunder';
  }
  if (isBestMove && rawGainCp >= 280) {
    return 'brilliant';
  }
  if (rawGainCp >= 200) {
    return 'great';
  }
  if (rawGainCp >= 50) {
    return 'good';
  }
  return 'weak';
}

function findBestBoardIndex(roundBoards: FairPuzzle[]): BoardSlotIndex {
  if (roundBoards.length === 0) {
    throw new Error('roundBoards must contain at least one board');
  }
  let bestIndex = 0;
  let bestGain = roundBoards[0].bestGainCp;
  for (let i = 1; i < roundBoards.length; i++) {
    if (roundBoards[i].bestGainCp > bestGain) {
      bestGain = roundBoards[i].bestGainCp;
      bestIndex = i;
    }
  }
  return bestIndex as BoardSlotIndex;
}

export function evaluateMove(
  roundIndex: number,
  puzzle: FairPuzzle,
  uciMove: string,
  playedSan: string | null,
  selectedBoardIndex: BoardSlotIndex,
  roundBoards: FairPuzzle[],
  timeRemainingMs: number,
  roundDurationMs: number,
): RoundOutcome {
  const moveGain = computeMoveGainCp(puzzle, uciMove);
  const isBestMove = uciMove === puzzle.bestMove;
  const power01 = computePower01(moveGain.rawGainCp, moveGain.isWinningMate);
  const grade = assignMoveGrade(moveGain.rawGainCp, moveGain.isWinningMate, isBestMove, false);

  const bestBoardIndex = findBestBoardIndex(roundBoards);
  const maxRoundGainCp = roundBoards[bestBoardIndex].bestGainCp;
  const boardChoiceRatio = Math.min(
    1,
    Math.max(0, moveGain.rawGainCp) / Math.max(100, maxRoundGainCp),
  );
  const speedBonus01 =
    roundDurationMs > 0 ? Math.min(1, Math.max(0, timeRemainingMs / roundDurationMs)) : 0;

  const boardStates: RoundBoardSummary[] = roundBoards.map((boardPuzzle, idx) => {
    const boardIndex = idx as BoardSlotIndex;
    const wasSelected = boardIndex === selectedBoardIndex;
    const bestNote = boardPuzzle.moves[boardPuzzle.bestMove]?.note;
    const note = wasSelected ? (moveGain.note ?? bestNote) : bestNote;

    return {
      boardIndex,
      puzzleId: boardPuzzle.id,
      tier: boardPuzzle.tier,
      bestMoveUci: boardPuzzle.bestMove,
      bestGainCp: boardPuzzle.bestGainCp,
      wasBestBoard: boardIndex === bestBoardIndex,
      wasSelected,
      playedMoveUci: wasSelected ? uciMove : null,
      ...(note !== undefined ? { note } : {}),
    };
  });

  return {
    roundIndex,
    selectedBoardIndex,
    puzzleId: puzzle.id,
    playedMoveUci: uciMove,
    playedMoveSan: playedSan,
    bestMoveUci: puzzle.bestMove,
    bestBoardIndex,
    maxRoundGainCp,
    rawGainCp: moveGain.rawGainCp,
    power01,
    boardChoiceRatio,
    grade,
    timeRemainingMs,
    roundDurationMs,
    speedBonus01,
    ...(moveGain.note !== undefined ? { note: moveGain.note } : {}),
    timedOut: false,
    boardStates,
  };
}

export function evaluateTimeout(
  roundIndex: number,
  roundBoards: FairPuzzle[],
  roundDurationMs: number,
): RoundOutcome {
  const bestBoardIndex = findBestBoardIndex(roundBoards);
  const bestPuzzle = roundBoards[bestBoardIndex];
  const maxRoundGainCp = bestPuzzle.bestGainCp;

  const boardStates: RoundBoardSummary[] = roundBoards.map((boardPuzzle, idx) => {
    const boardIndex = idx as BoardSlotIndex;
    const bestNote = boardPuzzle.moves[boardPuzzle.bestMove]?.note;

    return {
      boardIndex,
      puzzleId: boardPuzzle.id,
      tier: boardPuzzle.tier,
      bestMoveUci: boardPuzzle.bestMove,
      bestGainCp: boardPuzzle.bestGainCp,
      wasBestBoard: boardIndex === bestBoardIndex,
      wasSelected: false,
      playedMoveUci: null,
      ...(bestNote !== undefined ? { note: bestNote } : {}),
    };
  });

  return {
    roundIndex,
    selectedBoardIndex: null,
    puzzleId: null,
    playedMoveUci: null,
    playedMoveSan: null,
    bestMoveUci: bestPuzzle.bestMove,
    bestBoardIndex,
    maxRoundGainCp,
    rawGainCp: 0,
    power01: 0,
    boardChoiceRatio: 0,
    grade: 'timeout',
    timeRemainingMs: 0,
    roundDurationMs,
    speedBonus01: 0,
    timedOut: true,
    boardStates,
  };
}
