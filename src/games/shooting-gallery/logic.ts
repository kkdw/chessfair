import type { MoveGrade, RoundOutcome } from '../../types/game';
import type { MiniGameMeta, MiniGameSummary } from '../types';

export const SHOOTING_GALLERY_META: MiniGameMeta = {
  id: 'shooting-gallery',
  name: 'Duck & Rook Gallery',
  tagline: 'Line up your cork rifle on ducks, tin knights, and golden queens!',
  icon: '🎯',
  accentColor: '#f77f00',
  totalRounds: 6,
  defaultTimeLimitMs: 10000,
  howToPlay:
    'Find the sharpest tactic across all four boards! Better tactics lock onto higher-tier targets: Wooden Ducks (100 pts), Tin Knights (250 pts), and Golden Queens (500 pts). Chain consecutive hits to build up to a 2.0x combo multiplier!',
};

export type GalleryTargetTier = 'miss' | 'duck' | 'knight' | 'queen';

export const GALLERY_BASE_POINTS: Record<GalleryTargetTier, number> = {
  miss: 0,
  duck: 100,
  knight: 250,
  queen: 500,
};

export interface GalleryShotResult {
  roundIndex: number;
  tier: GalleryTargetTier;
  basePoints: number;
  comboBefore: number;
  comboAfter: number;
  comboMultiplier: number;
  pointsAwarded: number;
  power01: number;
  timedOut: boolean;
  grade: MoveGrade;
}

export interface GalleryState {
  score: number;
  combo: number;
  maxCombo: number;
  hits: number;
  misses: number;
  shots: GalleryShotResult[];
  tierCounts: Record<GalleryTargetTier, number>;
  lastShot: GalleryShotResult | null;
}

export function createInitialGalleryState(): GalleryState {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    misses: 0,
    shots: [],
    tierCounts: {
      miss: 0,
      duck: 0,
      knight: 0,
      queen: 0,
    },
    lastShot: null,
  };
}

export function selectGalleryTarget(power01: number, timedOut: boolean): GalleryTargetTier {
  if (timedOut || !Number.isFinite(power01) || power01 < 0.25) {
    return 'miss';
  }
  if (power01 < 0.55) {
    return 'duck';
  }
  if (power01 < 0.8) {
    return 'knight';
  }
  return 'queen';
}

export function getGalleryBasePoints(tier: GalleryTargetTier): number {
  return GALLERY_BASE_POINTS[tier];
}

export function computeGalleryComboMultiplier(combo: number): number {
  if (combo <= 0) {
    return 1;
  }
  return 1 + Math.min(4, Math.max(0, combo - 1)) * 0.25;
}

export function stepGallery(state: GalleryState, outcome: RoundOutcome): GalleryState {
  const tier = selectGalleryTarget(outcome.power01, outcome.timedOut);
  const basePoints = GALLERY_BASE_POINTS[tier];
  const isHit = tier !== 'miss';
  const newCombo = isHit ? state.combo + 1 : 0;
  const comboMultiplier = isHit ? computeGalleryComboMultiplier(newCombo) : 1;
  const pointsAwarded = Math.round(basePoints * comboMultiplier);

  const shot: GalleryShotResult = {
    roundIndex: outcome.roundIndex,
    tier,
    basePoints,
    comboBefore: state.combo,
    comboAfter: newCombo,
    comboMultiplier,
    pointsAwarded,
    power01: outcome.power01,
    timedOut: outcome.timedOut,
    grade: outcome.grade,
  };

  return {
    score: state.score + pointsAwarded,
    combo: newCombo,
    maxCombo: Math.max(state.maxCombo, newCombo),
    hits: state.hits + (isHit ? 1 : 0),
    misses: state.misses + (isHit ? 0 : 1),
    shots: [...state.shots, shot],
    tierCounts: {
      ...state.tierCounts,
      [tier]: state.tierCounts[tier] + 1,
    },
    lastShot: shot,
  };
}

export function computeMaxGalleryScore(rounds: number): number {
  let total = 0;
  const count = Math.max(0, Math.floor(rounds));
  for (let i = 0; i < count; i++) {
    const combo = i + 1;
    const multiplier = computeGalleryComboMultiplier(combo);
    total += Math.round(GALLERY_BASE_POINTS.queen * multiplier);
  }
  return total;
}

function getGalleryRankLabel(score: number): string {
  if (score >= 3800) return 'Grandmaster Sharpshooter';
  if (score >= 2600) return 'Golden Eagle Eye';
  if (score >= 1600) return 'Carnival Marksman';
  if (score >= 700) return 'Gallery Plinker';
  return 'Rook-ie Shooter';
}

export function summarizeGallery(
  state: GalleryState,
  history: RoundOutcome[],
): MiniGameSummary {
  const roundsCount =
    history.length > 0
      ? history.length
      : Math.max(state.shots.length, SHOOTING_GALLERY_META.totalRounds);
  const maxPossibleScore = computeMaxGalleryScore(roundsCount);
  const accuracyPct = roundsCount > 0 ? Math.round((state.hits / roundsCount) * 100) : 0;

  const comboBonusTickets = state.maxCombo >= 3 ? 5 : 0;
  const ticketsEarned = Math.max(5, Math.round(state.score / 95) + comboBonusTickets);
  const won = state.score >= 1500 && state.hits >= 3;

  return {
    score: state.score,
    maxPossibleScore,
    rankLabel: getGalleryRankLabel(state.score),
    ticketsEarned,
    won,
    stats: [
      { label: 'Final Score', value: state.score.toLocaleString() },
      { label: 'Targets Hit', value: `${state.hits} / ${roundsCount} (${accuracyPct}%)` },
      { label: 'Golden Queens', value: String(state.tierCounts.queen) },
      { label: 'Tin Knights / Ducks', value: `${state.tierCounts.knight} / ${state.tierCounts.duck}` },
      { label: 'Best Combo', value: `${state.maxCombo}x` },
    ],
  };
}
