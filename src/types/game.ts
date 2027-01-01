import type { AdvantageTier, FairPuzzle } from './puzzle';

export type DifficultyPreset = 'casual' | 'classic' | 'blitz';

export const DIFFICULTY_TIME_MS: Record<DifficultyPreset, number> = {
  casual: 15000,
  classic: 10000,
  blitz: 7000,
};

export type BoardThemeId = 'brown' | 'midnight' | 'emerald' | 'crimson';

export type MoveGrade =
  | 'mate'
  | 'brilliant'
  | 'great'
  | 'good'
  | 'weak'
  | 'blunder'
  | 'timeout';

export type BoardSlotIndex = 0 | 1 | 2 | 3;

export interface DealtBoard {
  boardIndex: BoardSlotIndex;
  puzzle: FairPuzzle;
}

export interface BoardState {
  boardIndex: BoardSlotIndex;
  puzzle: FairPuzzle;
  fen: string;
  turnColor: 'white' | 'black';
  lastMove?: [string, string];
  locked: boolean;
}

export interface RoundBoardSummary {
  boardIndex: BoardSlotIndex;
  puzzleId: string;
  tier: AdvantageTier;
  bestMoveUci: string;
  bestGainCp: number;
  wasBestBoard: boolean;
  wasSelected: boolean;
  playedMoveUci: string | null;
  note?: string;
}

export interface RoundOutcome {
  roundIndex: number;
  selectedBoardIndex: BoardSlotIndex | null;
  puzzleId: string | null;
  playedMoveUci: string | null;
  playedMoveSan: string | null;
  bestMoveUci: string;
  bestBoardIndex: BoardSlotIndex;
  maxRoundGainCp: number;
  rawGainCp: number;
  power01: number;
  boardChoiceRatio: number;
  grade: MoveGrade;
  timeRemainingMs: number;
  roundDurationMs: number;
  speedBonus01: number;
  note?: string;
  timedOut: boolean;
  boardStates: RoundBoardSummary[];
}
