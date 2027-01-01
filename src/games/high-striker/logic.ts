import type { MoveGrade, RoundOutcome } from '../../types/game';
import type { MiniGameMeta, MiniGameSummary } from '../types';

export const HIGH_STRIKER_META: MiniGameMeta = {
  id: 'high-striker',
  name: 'High Striker',
  tagline: 'Slam the anvil with your best move and ring the Grandmaster Bell!',
  icon: '🔨',
  accentColor: '#ffd166',
  totalRounds: 3,
  defaultTimeLimitMs: 10000,
  howToPlay:
    'Spot the strongest tactic across 4 boards fast. Move quality + speed drive the puck up the tower — hit 88%+ power to ring the GM BELL!',
};

export type StrikerRung =
  | 'Pawn'
  | 'Knight'
  | 'Bishop'
  | 'Rook'
  | 'Queen'
  | 'GM BELL!';

export interface StrikerRungSpec {
  rung: StrikerRung;
  minHeight01: number;
  color: string;
}

export const BELL_HEIGHT_THRESHOLD = 0.88;
export const HIGH_SCORE_WIN_THRESHOLD = 210;

export const STRIKER_RUNGS: readonly StrikerRungSpec[] = [
  { rung: 'Pawn', minHeight01: 0, color: '#94a3b8' },
  { rung: 'Knight', minHeight01: 0.22, color: '#4cc9f0' },
  { rung: 'Bishop', minHeight01: 0.4, color: '#06d6a0' },
  { rung: 'Rook', minHeight01: 0.56, color: '#f77f00' },
  { rung: 'Queen', minHeight01: 0.72, color: '#ef476f' },
  { rung: 'GM BELL!', minHeight01: BELL_HEIGHT_THRESHOLD, color: '#ffd166' },
] as const;

export interface StrikerSwing {
  roundIndex: number;
  height01: number;
  rung: StrikerRung;
  rangBell: boolean;
  powerScore: number;
  grade: MoveGrade;
  timedOut: boolean;
}

export interface HighStrikerState {
  swings: StrikerSwing[];
  bestHeight01: number;
  bestRung: StrikerRung;
  cumulativePower: number;
  bellRang: boolean;
  bellCount: number;
  lastSwing: StrikerSwing | null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function createInitialStrikerState(): HighStrikerState {
  return {
    swings: [],
    bestHeight01: 0,
    bestRung: 'Pawn',
    cumulativePower: 0,
    bellRang: false,
    bellCount: 0,
    lastSwing: null,
  };
}

export function computeSwingHeight01(outcome: RoundOutcome): number {
  if (outcome.timedOut || outcome.grade === 'blunder' || outcome.grade === 'timeout') {
    return 0;
  }
  const power = clamp01(outcome.power01);
  if (power <= 0) {
    return 0;
  }
  const speed = clamp01(outcome.speedBonus01);
  return clamp01(power * 0.85 + speed * 0.15);
}

export function getRungForHeight(height01: number): StrikerRung {
  const h = clamp01(height01);
  for (let i = STRIKER_RUNGS.length - 1; i >= 0; i--) {
    if (h >= STRIKER_RUNGS[i].minHeight01) {
      return STRIKER_RUNGS[i].rung;
    }
  }
  return 'Pawn';
}

export function stepHighStriker(
  state: HighStrikerState,
  outcome: RoundOutcome,
): HighStrikerState {
  const height01 = computeSwingHeight01(outcome);
  const rung = getRungForHeight(height01);
  const rangBell = height01 >= BELL_HEIGHT_THRESHOLD;
  const powerScore = Math.round(height01 * 100);

  const swing: StrikerSwing = {
    roundIndex: outcome.roundIndex,
    height01,
    rung,
    rangBell,
    powerScore,
    grade: outcome.grade,
    timedOut: outcome.timedOut,
  };

  const bestHeight01 = Math.max(state.bestHeight01, height01);
  const bestRung = getRungForHeight(bestHeight01);
  const cumulativePower = state.cumulativePower + powerScore;
  const bellRang = state.bellRang || rangBell;
  const bellCount = state.bellCount + (rangBell ? 1 : 0);

  return {
    swings: [...state.swings, swing],
    bestHeight01,
    bestRung,
    cumulativePower,
    bellRang,
    bellCount,
    lastSwing: swing,
  };
}

function getRankLabel(state: HighStrikerState): string {
  if (state.bellCount >= 2) return 'Grandmaster Titan';
  if (state.bellRang) return 'Bell Ringer!';
  switch (state.bestRung) {
    case 'Queen':
      return 'Queen Crusher';
    case 'Rook':
      return 'Tower Heavyweight';
    case 'Bishop':
      return 'Sharp Striker';
    case 'Knight':
      return 'Apprentice Swinger';
    default:
      return 'Carnival Rookie';
  }
}

export function summarizeHighStriker(
  state: HighStrikerState,
  history: RoundOutcome[],
): MiniGameSummary {
  const totalRounds = Math.max(HIGH_STRIKER_META.totalRounds, state.swings.length);
  const maxPossibleScore = totalRounds * 100;
  const score = state.cumulativePower;
  const won = state.bellRang || score >= HIGH_SCORE_WIN_THRESHOLD;

  let ticketsEarned = 0;
  if (score > 0 || state.bellRang) {
    const baseTickets = Math.round(score / 10);
    const jackpotBonus = state.bellRang ? 30 + Math.max(0, state.bellCount - 1) * 10 : 0;
    ticketsEarned = Math.max(5, baseTickets + jackpotBonus);
  }

  const avgSpeedPct =
    history.length > 0
      ? Math.round(
          (history.reduce((sum, r) => sum + (r.timedOut ? 0 : clamp01(r.speedBonus01)), 0) /
            history.length) *
            100,
        )
      : 0;

  return {
    score,
    maxPossibleScore,
    rankLabel: getRankLabel(state),
    ticketsEarned,
    won,
    stats: [
      {
        label: 'Best Swing',
        value: `${Math.round(state.bestHeight01 * 100)}% (${state.bestRung})`,
      },
      {
        label: '3-Swing Power',
        value: `${score} / ${maxPossibleScore}`,
      },
      {
        label: 'Bell Rings',
        value: `${state.bellCount}`,
      },
      {
        label: 'Avg Speed',
        value: `${avgSpeedPct}%`,
      },
    ],
  };
}
