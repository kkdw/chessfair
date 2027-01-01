import type { MoveGrade, RoundOutcome } from '../../types/game';
import type { MiniGameMeta, MiniGameSummary } from '../types';

export const HOOPS_META: MiniGameMeta = {
  id: 'hoops',
  name: 'Midway Hoops',
  tagline: 'Sink swishes, bank shots, and double-value Moneyballs!',
  icon: '🏀',
  accentColor: '#f77f00',
  totalRounds: 5,
  defaultTimeLimitMs: 10000,
  howToPlay:
    'Find the sharpest chess tactic across the 4 boards to power your shot. Strong moves drain 3-point swishes and build a hot-hand streak bonus; the final shot is a 2x Moneyball!',
};

export type ShotOutcomeType = 'swish' | 'bank' | 'rim-out' | 'airball';

export interface HoopsShotResult {
  roundIndex: number;
  shotType: ShotOutcomeType;
  power01: number;
  isMoneyball: boolean;
  basePoints: number;
  streakBonus: number;
  multiplier: number;
  pointsEarned: number;
  streakAfter: number;
  grade: MoveGrade;
  note?: string;
}

export interface HoopsState {
  score: number;
  maxPossibleScore: number;
  streak: number;
  bestStreak: number;
  swishes: number;
  banks: number;
  rimOuts: number;
  airballs: number;
  shots: HoopsShotResult[];
}

export const HOOPS_MAX_POSSIBLE_SCORE = 23;

export function createInitialHoopsState(): HoopsState {
  return {
    score: 0,
    maxPossibleScore: HOOPS_MAX_POSSIBLE_SCORE,
    streak: 0,
    bestStreak: 0,
    swishes: 0,
    banks: 0,
    rimOuts: 0,
    airballs: 0,
    shots: [],
  };
}

export function classifyShot(power01: number, timedOut: boolean): ShotOutcomeType {
  if (timedOut || !Number.isFinite(power01) || power01 < 0.15) {
    return 'airball';
  }
  if (power01 < 0.38) {
    return 'rim-out';
  }
  if (power01 < 0.72) {
    return 'bank';
  }
  return 'swish';
}

export function stepHoops(
  state: HoopsState,
  outcome: RoundOutcome,
  totalRounds = HOOPS_META.totalRounds,
): HoopsState {
  const effectiveTotalRounds = Math.max(1, Math.floor(totalRounds));
  const clampedPower = Math.max(0, Math.min(1, Number.isFinite(outcome.power01) ? outcome.power01 : 0));
  const shotType = classifyShot(clampedPower, outcome.timedOut);
  const isMoneyball = outcome.roundIndex === effectiveTotalRounds - 1;
  const multiplier = isMoneyball ? 2 : 1;

  let basePoints = 0;
  let streakAfter = state.streak;
  let streakBonus = 0;

  if (shotType === 'swish') {
    basePoints = 3;
    streakAfter = state.streak + 1;
    if (streakAfter >= 2) {
      streakBonus = 1;
    }
  } else if (shotType === 'bank') {
    basePoints = 2;
    streakAfter = state.streak;
  } else {
    basePoints = 0;
    streakAfter = 0;
  }

  const pointsEarned = (basePoints + streakBonus) * multiplier;
  const bestStreak = Math.max(state.bestStreak, streakAfter);

  const shotResult: HoopsShotResult = {
    roundIndex: outcome.roundIndex,
    shotType,
    power01: clampedPower,
    isMoneyball,
    basePoints,
    streakBonus,
    multiplier,
    pointsEarned,
    streakAfter,
    grade: outcome.grade,
    note: outcome.note,
  };

  return {
    score: state.score + pointsEarned,
    maxPossibleScore: state.maxPossibleScore,
    streak: streakAfter,
    bestStreak,
    swishes: state.swishes + (shotType === 'swish' ? 1 : 0),
    banks: state.banks + (shotType === 'bank' ? 1 : 0),
    rimOuts: state.rimOuts + (shotType === 'rim-out' ? 1 : 0),
    airballs: state.airballs + (shotType === 'airball' ? 1 : 0),
    shots: [...state.shots, shotResult],
  };
}

function getRankLabel(score: number, maxPossibleScore: number): string {
  const ratio = maxPossibleScore > 0 ? score / maxPossibleScore : 0;
  if (ratio >= 0.85) return 'Midway Legend';
  if (ratio >= 0.65) return 'Sharpshooter';
  if (ratio >= 0.45) return 'Hot Hand';
  if (ratio >= 0.25) return 'Rim Rattler';
  return 'Benchwarmer';
}

export function summarizeHoops(
  state: HoopsState,
  history: RoundOutcome[],
): MiniGameSummary {
  const maxPossibleScore = state.maxPossibleScore > 0 ? state.maxPossibleScore : HOOPS_MAX_POSSIBLE_SCORE;
  const madeShots = state.swishes + state.banks;
  const totalShots = Math.max(state.shots.length, history.length);
  const moneyballShot = state.shots.find((s) => s.isMoneyball);
  const moneyballMade = moneyballShot
    ? moneyballShot.shotType === 'swish' || moneyballShot.shotType === 'bank'
    : false;

  const won = state.score >= 12 || (madeShots >= 3 && state.score >= 10);
  const ratio = Math.min(1, Math.max(0, state.score / maxPossibleScore));
  const ticketsEarned = Math.max(
    4,
    Math.round(ratio * 45) + (won ? 10 : 0) + (moneyballMade ? 5 : 0),
  );

  const accuracyPct =
    totalShots > 0 ? Math.round((madeShots / totalShots) * 100) : 0;

  return {
    score: state.score,
    maxPossibleScore,
    rankLabel: getRankLabel(state.score, maxPossibleScore),
    ticketsEarned,
    won,
    stats: [
      { label: 'Final Score', value: `${state.score} / ${maxPossibleScore}` },
      { label: 'Swishes / Banks', value: `${state.swishes} / ${state.banks}` },
      { label: 'Best Streak', value: `${state.bestStreak}` },
      { label: 'Shot Accuracy', value: `${accuracyPct}%` },
      { label: 'Moneyball', value: moneyballMade ? 'Sunk (2x)!' : 'Missed' },
    ],
  };
}
