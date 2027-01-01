import type { RoundOutcome } from '../types/game';

export type MiniGameId = 'horse-race' | 'hoops' | 'shooting-gallery' | 'high-striker';

export type MiniGamePhase = 'intro' | 'solving' | 'animating' | 'finished';

export interface MiniGameMeta {
  id: MiniGameId;
  name: string;
  tagline: string;
  icon: string;
  accentColor: string;
  totalRounds: number;
  defaultTimeLimitMs: number;
  howToPlay: string;
}

export interface MiniGameSummary {
  score: number;
  maxPossibleScore: number;
  rankLabel: string;
  ticketsEarned: number;
  stats: { label: string; value: string }[];
  won: boolean;
}

export interface MiniGameProps {
  roundIndex: number;
  totalRounds: number;
  phase: MiniGamePhase;
  lastOutcome: RoundOutcome | null;
  history: RoundOutcome[];
  onAnimationComplete: () => void;
  onFinishSummary: (summary: MiniGameSummary) => void;
}
