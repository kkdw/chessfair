import type { MiniGameId, MiniGameSummary } from '../games/types';
import type { BoardThemeId, DifficultyPreset } from '../types/game';

export const META_STORAGE_KEY = 'chessfair.meta.v1';

export interface PrizeDefinition {
  id: string;
  name: string;
  description: string;
  cost: number;
  category: 'trophy' | 'theme';
  icon: string;
  themeId?: BoardThemeId;
}

export const PRIZES: PrizeDefinition[] = [
  {
    id: 'golden-knight-plush',
    name: 'Golden Knight Plush',
    description: 'A velvety carnival trophy stitched with gold thread.',
    cost: 40,
    category: 'trophy',
    icon: '🐴',
  },
  {
    id: 'grandmaster-top-hat',
    name: 'Grandmaster Top Hat',
    description: 'Worn by the sharpest ringmasters on the boardwalk.',
    cost: 90,
    category: 'trophy',
    icon: '🎩',
  },
  {
    id: 'carnival-crown',
    name: 'Carnival Crown',
    description: 'The ultimate midway prize for tactical royalty.',
    cost: 180,
    category: 'trophy',
    icon: '👑',
  },
  {
    id: 'theme-midnight',
    name: 'Midnight Velvet Board',
    description: 'Deep twilight slate and starlight squares.',
    cost: 60,
    category: 'theme',
    icon: '🌙',
    themeId: 'midnight',
  },
  {
    id: 'theme-emerald',
    name: 'Emerald Felt Board',
    description: 'Classic tournament felt with crisp ivory squares.',
    cost: 100,
    category: 'theme',
    icon: '💎',
    themeId: 'emerald',
  },
  {
    id: 'theme-crimson',
    name: 'Crimson Big-Top Board',
    description: 'Bold marquee crimson and warm cream squares.',
    cost: 140,
    category: 'theme',
    icon: '🎪',
    themeId: 'crimson',
  },
];

export interface BoothStats {
  bestScore: number;
  gamesPlayed: number;
  wins: number;
}

export interface PlayerSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  difficulty: DifficultyPreset;
  autoQueen: boolean;
  boardTheme: BoardThemeId;
  activePuzzleSetId: string;
}

export interface PlayerMetaState {
  tickets: number;
  totalTicketsEarned: number;
  bestScores: Record<MiniGameId, BoothStats>;
  unlockedPrizes: string[];
  unlockedThemes: BoardThemeId[];
  settings: PlayerSettings;
}

const MINI_GAME_IDS: MiniGameId[] = [
  'horse-race',
  'hoops',
  'shooting-gallery',
  'high-striker',
];

const VALID_THEMES: BoardThemeId[] = ['brown', 'midnight', 'emerald', 'crimson'];
const VALID_DIFFICULTIES: DifficultyPreset[] = ['casual', 'classic', 'blitz'];

function getDefaultStorage(): Storage | undefined {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : undefined;
  } catch {
    return undefined;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNonNegativeInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

export function getDefaultMetaState(): PlayerMetaState {
  return {
    tickets: 0,
    totalTicketsEarned: 0,
    bestScores: {
      'horse-race': { bestScore: 0, gamesPlayed: 0, wins: 0 },
      hoops: { bestScore: 0, gamesPlayed: 0, wins: 0 },
      'shooting-gallery': { bestScore: 0, gamesPlayed: 0, wins: 0 },
      'high-striker': { bestScore: 0, gamesPlayed: 0, wins: 0 },
    },
    unlockedPrizes: [],
    unlockedThemes: ['brown'],
    settings: {
      soundEnabled: true,
      musicEnabled: true,
      difficulty: 'classic',
      autoQueen: true,
      boardTheme: 'brown',
      activePuzzleSetId: 'starter-fairground',
    },
  };
}

export function loadMeta(storage?: Storage): PlayerMetaState {
  const defaults = getDefaultMetaState();
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) return defaults;

  let raw: string | null = null;
  try {
    raw = targetStorage.getItem(META_STORAGE_KEY);
  } catch {
    return defaults;
  }
  if (!raw) return defaults;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaults;
  }
  if (!isPlainRecord(parsed)) return defaults;

  const tickets = toNonNegativeInt(parsed.tickets, defaults.tickets);
  const totalTicketsEarned = toNonNegativeInt(
    parsed.totalTicketsEarned,
    defaults.totalTicketsEarned,
  );

  const rawBestScores = isPlainRecord(parsed.bestScores) ? parsed.bestScores : {};
  const bestScores = { ...defaults.bestScores };
  for (const id of MINI_GAME_IDS) {
    const entry = rawBestScores[id];
    if (isPlainRecord(entry)) {
      bestScores[id] = {
        bestScore: toNonNegativeInt(entry.bestScore, 0),
        gamesPlayed: toNonNegativeInt(entry.gamesPlayed, 0),
        wins: toNonNegativeInt(entry.wins, 0),
      };
    }
  }

  const unlockedPrizes: string[] = Array.isArray(parsed.unlockedPrizes)
    ? Array.from(
        new Set(parsed.unlockedPrizes.filter((v): v is string => typeof v === 'string')),
      )
    : [];

  const themeSet = new Set<BoardThemeId>(['brown']);
  if (Array.isArray(parsed.unlockedThemes)) {
    for (const item of parsed.unlockedThemes) {
      if (typeof item === 'string' && VALID_THEMES.includes(item as BoardThemeId)) {
        themeSet.add(item as BoardThemeId);
      }
    }
  }
  // Ensure any unlocked theme prize also guarantees its themeId is present
  for (const prizeId of unlockedPrizes) {
    const prize = PRIZES.find((p) => p.id === prizeId);
    if (prize?.category === 'theme' && prize.themeId) {
      themeSet.add(prize.themeId);
    }
  }
  const unlockedThemes = Array.from(themeSet);

  const rawSettings = isPlainRecord(parsed.settings) ? parsed.settings : {};
  const candidateTheme =
    typeof rawSettings.boardTheme === 'string' &&
    unlockedThemes.includes(rawSettings.boardTheme as BoardThemeId)
      ? (rawSettings.boardTheme as BoardThemeId)
      : defaults.settings.boardTheme;

  const settings: PlayerSettings = {
    soundEnabled:
      typeof rawSettings.soundEnabled === 'boolean'
        ? rawSettings.soundEnabled
        : defaults.settings.soundEnabled,
    musicEnabled:
      typeof rawSettings.musicEnabled === 'boolean'
        ? rawSettings.musicEnabled
        : defaults.settings.musicEnabled,
    difficulty:
      typeof rawSettings.difficulty === 'string' &&
      VALID_DIFFICULTIES.includes(rawSettings.difficulty as DifficultyPreset)
        ? (rawSettings.difficulty as DifficultyPreset)
        : defaults.settings.difficulty,
    autoQueen:
      typeof rawSettings.autoQueen === 'boolean'
        ? rawSettings.autoQueen
        : defaults.settings.autoQueen,
    boardTheme: candidateTheme,
    activePuzzleSetId:
      typeof rawSettings.activePuzzleSetId === 'string' &&
      rawSettings.activePuzzleSetId.trim().length > 0
        ? rawSettings.activePuzzleSetId
        : defaults.settings.activePuzzleSetId,
  };

  return {
    tickets,
    totalTicketsEarned,
    bestScores,
    unlockedPrizes,
    unlockedThemes,
    settings,
  };
}

export function saveMeta(state: PlayerMetaState, storage?: Storage): void {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) return;
  targetStorage.setItem(META_STORAGE_KEY, JSON.stringify(state));
}

export function addTickets(amount: number, storage?: Storage): PlayerMetaState {
  const state = loadMeta(storage);
  const delta = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  const next: PlayerMetaState = {
    ...state,
    tickets: state.tickets + delta,
    totalTicketsEarned: state.totalTicketsEarned + delta,
  };
  saveMeta(next, storage);
  return next;
}

export function recordGameResult(
  gameId: MiniGameId,
  summary: MiniGameSummary,
  storage?: Storage,
): PlayerMetaState {
  const state = loadMeta(storage);
  const prevStats = state.bestScores[gameId];
  const earned = Number.isFinite(summary.ticketsEarned)
    ? Math.max(0, Math.floor(summary.ticketsEarned))
    : 0;
  const score = Number.isFinite(summary.score) ? Math.max(0, Math.floor(summary.score)) : 0;

  const next: PlayerMetaState = {
    ...state,
    tickets: state.tickets + earned,
    totalTicketsEarned: state.totalTicketsEarned + earned,
    bestScores: {
      ...state.bestScores,
      [gameId]: {
        bestScore: Math.max(prevStats.bestScore, score),
        gamesPlayed: prevStats.gamesPlayed + 1,
        wins: prevStats.wins + (summary.won ? 1 : 0),
      },
    },
  };
  saveMeta(next, storage);
  return next;
}

export function unlockPrize(
  prizeId: string,
  storage?: Storage,
): {
  success: boolean;
  reason?: 'not-found' | 'already-unlocked' | 'insufficient-tickets';
  state: PlayerMetaState;
} {
  const state = loadMeta(storage);
  const prize = PRIZES.find((p) => p.id === prizeId);
  if (!prize) {
    return { success: false, reason: 'not-found', state };
  }
  if (state.unlockedPrizes.includes(prize.id)) {
    return { success: false, reason: 'already-unlocked', state };
  }
  if (state.tickets < prize.cost) {
    return { success: false, reason: 'insufficient-tickets', state };
  }

  const unlockedThemes =
    prize.category === 'theme' &&
    prize.themeId &&
    !state.unlockedThemes.includes(prize.themeId)
      ? [...state.unlockedThemes, prize.themeId]
      : [...state.unlockedThemes];

  const next: PlayerMetaState = {
    ...state,
    tickets: state.tickets - prize.cost,
    unlockedPrizes: [...state.unlockedPrizes, prize.id],
    unlockedThemes,
  };
  saveMeta(next, storage);
  return { success: true, state: next };
}

export function updateSettings(
  patch: Partial<PlayerSettings>,
  storage?: Storage,
): PlayerMetaState {
  const state = loadMeta(storage);
  const nextSettings: PlayerSettings = {
    ...state.settings,
    ...patch,
  };

  if (
    patch.boardTheme !== undefined &&
    !state.unlockedThemes.includes(patch.boardTheme)
  ) {
    nextSettings.boardTheme = state.settings.boardTheme;
  }

  const next: PlayerMetaState = {
    ...state,
    settings: nextSettings,
  };
  saveMeta(next, storage);
  return next;
}

export function resetMeta(storage?: Storage): PlayerMetaState {
  const fresh = getDefaultMetaState();
  saveMeta(fresh, storage);
  return fresh;
}
