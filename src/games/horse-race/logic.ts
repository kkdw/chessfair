import type { RoundOutcome } from '../../types/game';
import type { MiniGameMeta, MiniGameSummary } from '../types';

export const HORSE_RACE_META: MiniGameMeta = {
  id: 'horse-race',
  name: 'Derby Downs',
  tagline: 'Spot the sharpest board fast to gallop Pawn Star past the rivals!',
  icon: '🐎',
  accentColor: '#ffd166',
  totalRounds: 6,
  defaultTimeLimitMs: 10000,
  howToPlay:
    'Find the strongest move among the 4 boards before time runs out. Higher gain + fast thinking propel Pawn Star forward; 90%+ power triggers a Turbo Gallop, while blunders or timeouts cause a stumble!',
};

export type HorseRank = 1 | 2 | 3 | 4;

export interface HorseRunner {
  id: 'pawn-star' | 'knight-mare' | 'bishop-bolt' | 'rook-rocket';
  name: string;
  lane: 0 | 1 | 2 | 3;
  isPlayer: boolean;
  color: string;
  jockeyColor: string;
  /** Visual track progress clamped to [0, 1]. */
  progress01: number;
  /** Unclamped cumulative distance along the track (finish line = 1.0). */
  distance: number;
  /** Stride gained on the most recent round. */
  lastStride: number;
  /** Whether this runner hit Turbo Gallop on the most recent round. */
  turboGallop: boolean;
  /** Whether this runner stumbled on the most recent round. */
  stumbled: boolean;
}

export interface HorseRaceState {
  round: number;
  totalRounds: number;
  runners: HorseRunner[];
  playerRank: HorseRank;
  turboCount: number;
  stumbleCount: number;
  lastPlayerStride: number;
  lastPlayerTurbo: boolean;
  lastPlayerStumbled: boolean;
  finished: boolean;
}

/**
 * Distinct per-round pacing curves for the 3 AI rivals over 6 furlongs:
 * - Knight Mare: Front-runner / early sprinter (sum = 0.76)
 * - Bishop Bolt: Steady metronome (sum = 0.82)
 * - Rook Rocket: Slow starter, ferocious closer (sum = 0.88)
 */
const AI_PACING_CURVES: Record<
  'knight-mare' | 'bishop-bolt' | 'rook-rocket',
  readonly number[]
> = {
  'knight-mare': [0.18, 0.17, 0.13, 0.1, 0.09, 0.09],
  'bishop-bolt': [0.13, 0.13, 0.14, 0.14, 0.14, 0.14],
  'rook-rocket': [0.08, 0.1, 0.13, 0.17, 0.19, 0.21],
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function getAiStride(
  runnerId: 'knight-mare' | 'bishop-bolt' | 'rook-rocket',
  roundIdx: number,
): number {
  const curve = AI_PACING_CURVES[runnerId];
  const clampedIdx = Math.max(0, Math.min(curve.length - 1, roundIdx));
  return curve[clampedIdx];
}

function computePlayerStride(outcome: RoundOutcome): {
  stride: number;
  turboGallop: boolean;
  stumbled: boolean;
} {
  const power = clamp01(outcome.power01);
  const speed = clamp01(outcome.speedBonus01);

  if (outcome.timedOut || outcome.grade === 'blunder' || power <= 0) {
    return {
      stride: 0,
      turboGallop: false,
      stumbled: true,
    };
  }

  const turboGallop = power >= 0.9;
  const stride =
    0.03 + power * 0.125 + speed * 0.04 + (turboGallop ? 0.025 : 0);

  return {
    stride,
    turboGallop,
    stumbled: false,
  };
}

function computePlayerRank(runners: HorseRunner[]): HorseRank {
  const sorted = [...runners].sort((a, b) => {
    const diff = b.distance - a.distance;
    if (Math.abs(diff) > 1e-9) return diff;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.lane - b.lane;
  });
  const idx = sorted.findIndex((r) => r.isPlayer);
  return ((idx >= 0 ? idx : 3) + 1) as HorseRank;
}

export function createInitialRaceState(): HorseRaceState {
  const runners: HorseRunner[] = [
    {
      id: 'pawn-star',
      name: 'Pawn Star',
      lane: 0,
      isPlayer: true,
      color: '#ffd166',
      jockeyColor: '#ef476f',
      progress01: 0,
      distance: 0,
      lastStride: 0,
      turboGallop: false,
      stumbled: false,
    },
    {
      id: 'knight-mare',
      name: 'Knight Mare',
      lane: 1,
      isPlayer: false,
      color: '#4cc9f0',
      jockeyColor: '#25304d',
      progress01: 0,
      distance: 0,
      lastStride: 0,
      turboGallop: false,
      stumbled: false,
    },
    {
      id: 'bishop-bolt',
      name: 'Bishop Bolt',
      lane: 2,
      isPlayer: false,
      color: '#06d6a0',
      jockeyColor: '#1b4332',
      progress01: 0,
      distance: 0,
      lastStride: 0,
      turboGallop: false,
      stumbled: false,
    },
    {
      id: 'rook-rocket',
      name: 'Rook Rocket',
      lane: 3,
      isPlayer: false,
      color: '#ff6b6b',
      jockeyColor: '#5c162e',
      progress01: 0,
      distance: 0,
      lastStride: 0,
      turboGallop: false,
      stumbled: false,
    },
  ];

  return {
    round: 0,
    totalRounds: HORSE_RACE_META.totalRounds,
    runners,
    playerRank: 1,
    turboCount: 0,
    stumbleCount: 0,
    lastPlayerStride: 0,
    lastPlayerTurbo: false,
    lastPlayerStumbled: false,
    finished: false,
  };
}

export function stepHorseRace(
  state: HorseRaceState,
  outcome: RoundOutcome,
): HorseRaceState {
  if (state.round >= state.totalRounds) {
    return state;
  }

  const roundIdx = state.round;
  const playerStep = computePlayerStride(outcome);

  const nextRunners: HorseRunner[] = state.runners.map((runner) => {
    if (runner.isPlayer) {
      const nextDistance = runner.distance + playerStep.stride;
      return {
        ...runner,
        distance: nextDistance,
        progress01: clamp01(nextDistance),
        lastStride: playerStep.stride,
        turboGallop: playerStep.turboGallop,
        stumbled: playerStep.stumbled,
      };
    }

    const aiStride = getAiStride(
      runner.id as 'knight-mare' | 'bishop-bolt' | 'rook-rocket',
      roundIdx,
    );
    const nextDistance = runner.distance + aiStride;
    return {
      ...runner,
      distance: nextDistance,
      progress01: clamp01(nextDistance),
      lastStride: aiStride,
      turboGallop: aiStride >= 0.19,
      stumbled: false,
    };
  });

  const nextRound = roundIdx + 1;
  const playerRank = computePlayerRank(nextRunners);

  return {
    round: nextRound,
    totalRounds: state.totalRounds,
    runners: nextRunners,
    playerRank,
    turboCount: state.turboCount + (playerStep.turboGallop ? 1 : 0),
    stumbleCount: state.stumbleCount + (playerStep.stumbled ? 1 : 0),
    lastPlayerStride: playerStep.stride,
    lastPlayerTurbo: playerStep.turboGallop,
    lastPlayerStumbled: playerStep.stumbled,
    finished: nextRound >= state.totalRounds,
  };
}

const RANK_TICKETS: Record<HorseRank, number> = {
  1: 50,
  2: 30,
  3: 15,
  4: 5,
};

const RANK_LABELS: Record<HorseRank, string> = {
  1: '1st Place',
  2: '2nd Place',
  3: '3rd Place',
  4: '4th Place',
};

const RANK_SCORE_BONUS: Record<HorseRank, number> = {
  1: 500,
  2: 320,
  3: 180,
  4: 60,
};

export function summarizeHorseRace(
  state: HorseRaceState,
  history: RoundOutcome[],
): MiniGameSummary {
  const playerRunner =
    state.runners.find((r) => r.isPlayer) ?? state.runners[0];
  const playerRank = state.playerRank;
  const rankLabel = RANK_LABELS[playerRank];

  let bestBoardPicks = 0;
  let strongMoveCount = 0;
  let totalPower = 0;

  for (const item of history) {
    totalPower += clamp01(item.power01);
    if (
      item.selectedBoardIndex !== null &&
      item.selectedBoardIndex === item.bestBoardIndex
    ) {
      bestBoardPicks++;
    }
    if (
      item.grade === 'mate' ||
      item.grade === 'brilliant' ||
      item.grade === 'great'
    ) {
      strongMoveCount++;
    }
  }

  const avgPowerPct =
    history.length > 0 ? Math.round((totalPower / history.length) * 100) : 0;

  const baseTickets = RANK_TICKETS[playerRank];
  const accuracyTickets =
    strongMoveCount * 2 +
    state.turboCount * 2 +
    (state.stumbleCount === 0 && history.length > 0 ? 5 : 0);
  const ticketsEarned = baseTickets + accuracyTickets;

  const placementScore = RANK_SCORE_BONUS[playerRank];
  const distanceScore = Math.round(playerRunner.progress01 * 300);
  const accuracyScore = Math.min(
    200,
    strongMoveCount * 20 +
      state.turboCount * 10 +
      (state.stumbleCount === 0 && history.length > 0 ? 20 : 0),
  );
  const maxPossibleScore = 1000;
  const score = Math.min(
    maxPossibleScore,
    placementScore + distanceScore + accuracyScore,
  );

  return {
    score,
    maxPossibleScore,
    rankLabel,
    ticketsEarned,
    won: playerRank === 1,
    stats: [
      { label: 'Finish Rank', value: rankLabel },
      {
        label: 'Track Progress',
        value: `${Math.round(playerRunner.progress01 * 100)}%`,
      },
      { label: 'Avg Power', value: `${avgPowerPct}%` },
      { label: 'Turbo Gallops', value: String(state.turboCount) },
      { label: 'Stumbles', value: String(state.stumbleCount) },
      {
        label: 'Best-Board Picks',
        value: `${bestBoardPicks}/${history.length}`,
      },
    ],
  };
}
