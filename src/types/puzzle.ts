import { z } from 'zod';

export type AdvantageTier = 'quiet' | 'small' | 'medium' | 'large' | 'jackpot';

export const AdvantageTierSchema = z.enum(['quiet', 'small', 'medium', 'large', 'jackpot']);

export interface MoveEvaluation {
  evalCp: number;
  mateIn?: number;
  note?: string;
}

export const MoveEvaluationSchema = z.object({
  evalCp: z.number().int(),
  mateIn: z.number().int().optional(),
  note: z.string().optional(),
});

export const PuzzleSourceSchema = z.object({
  provider: z.enum(['lichess', 'chesscom', 'original', 'custom']),
  sourceId: z.string().optional(),
  url: z.string().optional(),
  license: z.enum(['CC0-1.0', 'custom']),
});

export interface FairPuzzle {
  id: string;
  fen: string;
  setupMove?: string;
  sideToMove: 'white' | 'black';
  baselineEvalCp: number;
  bestMove: string;
  bestGainCp: number;
  tier: AdvantageTier;
  moves: Record<string, MoveEvaluation>;
  fallbackEvalCp: number;
  continuation?: string[];
  rating?: number;
  themes: string[];
  source: {
    provider: 'lichess' | 'chesscom' | 'original' | 'custom';
    sourceId?: string;
    url?: string;
    license: 'CC0-1.0' | 'custom';
  };
}

export const FairPuzzleSchema = z.object({
  id: z.string().min(1),
  fen: z.string().min(1),
  setupMove: z.string().min(4).optional(),
  sideToMove: z.enum(['white', 'black']),
  baselineEvalCp: z.number().int(),
  bestMove: z.string().min(4),
  bestGainCp: z.number().int(),
  tier: AdvantageTierSchema,
  moves: z.record(z.string().min(4), MoveEvaluationSchema),
  fallbackEvalCp: z.number().int(),
  continuation: z.array(z.string().min(4)).optional(),
  rating: z.number().int().optional(),
  themes: z.array(z.string()),
  source: PuzzleSourceSchema,
}).refine((p) => Object.prototype.hasOwnProperty.call(p.moves, p.bestMove), {
  message: 'moves must include bestMove',
  path: ['moves'],
});

export interface PuzzleSetV1 {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  author: string;
  license: string;
  createdAt: string;
  tags: string[];
  puzzles: FairPuzzle[];
}

export const PuzzleSetV1Schema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  author: z.string().min(1),
  license: z.string().min(1),
  createdAt: z.string().min(1),
  tags: z.array(z.string()),
  puzzles: z.array(FairPuzzleSchema).min(4, 'Puzzle set must contain at least 4 puzzles'),
});

export interface BuiltInPuzzleIndexEntry {
  id: string;
  name: string;
  description: string;
  file: string;
  count: number;
  license: string;
}

export const BuiltInPuzzleIndexSchema = z.object({
  sets: z.array(z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string(),
    file: z.string().min(1),
    count: z.number().int().positive(),
    license: z.string().min(1),
  })),
});
