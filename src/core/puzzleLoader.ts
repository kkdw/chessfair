import { Chess, parseUci } from 'chessops';
import { parseFen } from 'chessops/fen';
import {
  BuiltInPuzzleIndexSchema,
  PuzzleSetV1Schema,
  type BuiltInPuzzleIndexEntry,
  type FairPuzzle,
  type PuzzleSetV1,
} from '../types/puzzle';

export const CUSTOM_PUZZLE_SETS_STORAGE_KEY = 'chessfair.customPuzzleSets.v1';

export type PuzzleValidationResult =
  | { ok: true; puzzleSet: PuzzleSetV1 }
  | { ok: false; errors: string[] };

function getDefaultBaseUrl(): string {
  const metaEnv = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env;
  return metaEnv?.BASE_URL ?? '/';
}

function normalizeBaseUrl(baseUrl?: string): string {
  const raw = baseUrl ?? getDefaultBaseUrl();
  if (!raw) return '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

function getDefaultStorage(): Storage | undefined {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : undefined;
  } catch {
    return undefined;
  }
}

function validatePuzzleWithChessops(puzzle: FairPuzzle, index: number): string[] {
  const errors: string[] = [];
  const prefix = `Puzzle "${puzzle.id}" (#${index + 1})`;

  const fenResult = parseFen(puzzle.fen);
  if (!fenResult.isOk) {
    errors.push(`${prefix}: invalid FEN (${fenResult.error.message})`);
    return errors;
  }

  const posResult = Chess.fromSetup(fenResult.value);
  if (!posResult.isOk) {
    errors.push(`${prefix}: illegal chess setup (${posResult.error.message})`);
    return errors;
  }

  const pos = posResult.value;

  if (puzzle.setupMove !== undefined) {
    const setupMove = parseUci(puzzle.setupMove);
    if (!setupMove || !pos.isLegal(setupMove)) {
      errors.push(`${prefix}: illegal setupMove "${puzzle.setupMove}"`);
      return errors;
    }
    pos.play(setupMove);
  }

  if (pos.turn !== puzzle.sideToMove) {
    errors.push(
      `${prefix}: sideToMove is "${puzzle.sideToMove}" but position turn is "${pos.turn}"`,
    );
  }

  const bestMove = parseUci(puzzle.bestMove);
  if (!bestMove || !pos.isLegal(bestMove)) {
    errors.push(`${prefix}: illegal bestMove "${puzzle.bestMove}"`);
  }

  for (const moveUci of Object.keys(puzzle.moves)) {
    const move = parseUci(moveUci);
    if (!move || !pos.isLegal(move)) {
      errors.push(`${prefix}: illegal candidate move "${moveUci}" in moves map`);
    }
  }

  return errors;
}

export function validateAndParsePuzzleSet(rawData: unknown): PuzzleValidationResult {
  const parsed = PuzzleSetV1Schema.safeParse(rawData);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
      return `${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const errors: string[] = [];
  const seenIds = new Set<string>();
  parsed.data.puzzles.forEach((puzzle, idx) => {
    if (seenIds.has(puzzle.id)) {
      errors.push(`Puzzle "${puzzle.id}" (#${idx + 1}): duplicate puzzle ID "${puzzle.id}"`);
    } else {
      seenIds.add(puzzle.id);
    }
    errors.push(...validatePuzzleWithChessops(puzzle, idx));
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, puzzleSet: parsed.data };
}

export function validatePuzzleSetJsonText(jsonText: string): PuzzleValidationResult {
  let rawData: unknown;
  try {
    rawData = JSON.parse(jsonText);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, errors: [`Invalid JSON: ${message}`] };
  }
  return validateAndParsePuzzleSet(rawData);
}

export async function loadBuiltInIndex(baseUrl?: string): Promise<BuiltInPuzzleIndexEntry[]> {
  const base = normalizeBaseUrl(baseUrl);
  const url = `${base}puzzles/index.json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load puzzle index (${response.status} ${response.statusText}) from ${url}`);
  }
  const rawJson: unknown = await response.json();
  const parsed = BuiltInPuzzleIndexSchema.safeParse(rawJson);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid puzzle index schema: ${msg}`);
  }
  return parsed.data.sets;
}

export async function loadBuiltInPuzzleSet(
  fileOrId: string,
  baseUrl?: string,
): Promise<PuzzleSetV1> {
  const base = normalizeBaseUrl(baseUrl);
  let targetFile: string | undefined;

  if (fileOrId.endsWith('.json')) {
    targetFile = fileOrId.replace(/^\/+/, '');
  } else {
    try {
      const indexEntries = await loadBuiltInIndex(base);
      const match = indexEntries.find(
        (entry) => entry.id === fileOrId || entry.file === fileOrId,
      );
      if (match) {
        targetFile = match.file.replace(/^\/+/, '');
      }
    } catch {
      // Fall back to direct filename convention if index is unavailable.
    }
    if (!targetFile) {
      targetFile = `${fileOrId.replace(/^\/+/, '')}.json`;
    }
  }

  const url = targetFile.startsWith('puzzles/')
    ? `${base}${targetFile}`
    : `${base}puzzles/${targetFile}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to load built-in puzzle set "${fileOrId}" (${response.status} ${response.statusText}) from ${url}`,
    );
  }

  const rawJson: unknown = await response.json();
  const validation = validateAndParsePuzzleSet(rawJson);
  if (!validation.ok) {
    throw new Error(
      `Invalid built-in puzzle set "${fileOrId}": ${validation.errors.join('; ')}`,
    );
  }

  return validation.puzzleSet;
}

export function getCustomPuzzleSets(storage?: Storage): PuzzleSetV1[] {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) return [];

  try {
    const raw = targetStorage.getItem(CUSTOM_PUZZLE_SETS_STORAGE_KEY);
    if (!raw) return [];
    const parsedJson: unknown = JSON.parse(raw);
    if (!Array.isArray(parsedJson)) return [];

    const sets: PuzzleSetV1[] = [];
    for (const item of parsedJson) {
      const parsed = PuzzleSetV1Schema.safeParse(item);
      if (parsed.success) {
        sets.push(parsed.data);
      }
    }
    return sets;
  } catch {
    return [];
  }
}

export function saveCustomPuzzleSet(
  puzzleSet: PuzzleSetV1,
  storage?: Storage,
): PuzzleSetV1[] {
  const targetStorage = storage ?? getDefaultStorage();
  const validated = PuzzleSetV1Schema.parse(puzzleSet);
  const existing = getCustomPuzzleSets(targetStorage);
  const idx = existing.findIndex((s) => s.id === validated.id);
  const next =
    idx >= 0
      ? existing.map((s, i) => (i === idx ? validated : s))
      : [...existing, validated];

  if (targetStorage) {
    targetStorage.setItem(CUSTOM_PUZZLE_SETS_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function deleteCustomPuzzleSet(
  setId: string,
  storage?: Storage,
): PuzzleSetV1[] {
  const targetStorage = storage ?? getDefaultStorage();
  const existing = getCustomPuzzleSets(targetStorage);
  const next = existing.filter((s) => s.id !== setId);

  if (targetStorage) {
    targetStorage.setItem(CUSTOM_PUZZLE_SETS_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export async function resolveActivePuzzleSet(
  activeId: string,
  baseUrl?: string,
  storage?: Storage,
): Promise<PuzzleSetV1> {
  const customSets = getCustomPuzzleSets(storage);
  const customMatch = customSets.find((s) => s.id === activeId);
  if (customMatch) {
    return customMatch;
  }

  try {
    return await loadBuiltInPuzzleSet(activeId, baseUrl);
  } catch (err) {
    if (activeId !== 'starter-fairground') {
      return await loadBuiltInPuzzleSet('starter-fairground', baseUrl);
    }
    throw err;
  }
}
