import type { Key } from '@lichess-org/chessground/types';
import {
  charToRole,
  kingCastlesTo,
  makeSquare,
  makeUci,
  parseSquare,
  parseUci,
  squareFile,
} from 'chessops';
import { Chess, castlingSide } from 'chessops/chess';
import { chessgroundDests } from 'chessops/compat';
import { makeFen, parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import type { FairPuzzle } from '../types/puzzle';

export interface LoadedPuzzlePosition {
  fen: string;
  setupFen: string;
  turnColor: 'white' | 'black';
  dests: Map<Key, Key[]>;
  lastMove?: [Key, Key];
}

export interface AppliedMoveResult {
  legal: boolean;
  fen: string;
  san: string;
  uci: string;
  isCheck: boolean;
  isCheckmate: boolean;
  turnColor: 'white' | 'black';
}

type PromotionCode = 'q' | 'r' | 'b' | 'n';

function toChessgroundDests(pos: Chess): Map<Key, Key[]> {
  const rawDests = chessgroundDests(pos);
  const dests = new Map<Key, Key[]>();
  for (const [orig, targets] of rawDests) {
    dests.set(orig as Key, targets as Key[]);
  }
  return dests;
}

export function parsePositionFromFen(fen: string): Chess {
  const setupResult = parseFen(fen);
  if (setupResult.isErr) {
    throw new Error(`Invalid FEN "${fen}": ${setupResult.error.message}`);
  }
  const posResult = Chess.fromSetup(setupResult.value);
  if (posResult.isErr) {
    throw new Error(`Illegal chess position "${fen}": ${posResult.error.message}`);
  }
  return posResult.value;
}

export function loadPuzzlePosition(puzzle: FairPuzzle): LoadedPuzzlePosition {
  const pos = parsePositionFromFen(puzzle.fen);
  const setupFen = puzzle.fen;
  let lastMove: [Key, Key] | undefined;

  if (puzzle.setupMove) {
    const move = parseUci(puzzle.setupMove);
    if (!move || !pos.isLegal(move)) {
      throw new Error(
        `Illegal setupMove "${puzzle.setupMove}" for puzzle "${puzzle.id}" at FEN "${puzzle.fen}"`,
      );
    }
    if ('from' in move) {
      lastMove = [makeSquare(move.from) as Key, makeSquare(move.to) as Key];
    }
    pos.play(move);
  }

  return {
    fen: makeFen(pos.toSetup()),
    setupFen,
    turnColor: pos.turn,
    dests: toChessgroundDests(pos),
    ...(lastMove ? { lastMove } : {}),
  };
}

export function isLegalUciMove(fen: string, uci: string): boolean {
  let pos: Chess;
  try {
    pos = parsePositionFromFen(fen);
  } catch {
    return false;
  }
  const move = parseUci(uci);
  if (!move) {
    return false;
  }
  return pos.isLegal(move);
}

export function isPromotionMove(fen: string, orig: Key, dest: Key): boolean {
  let pos: Chess;
  try {
    pos = parsePositionFromFen(fen);
  } catch {
    return false;
  }
  const from = parseSquare(orig);
  const to = parseSquare(dest);
  if (from === undefined || to === undefined) {
    return false;
  }
  return pos.isLegal({ from, to, promotion: 'queen' });
}

export function applyMove(fen: string, uci: string): AppliedMoveResult {
  const pos = parsePositionFromFen(fen);
  const move = parseUci(uci);
  if (!move || !pos.isLegal(move)) {
    return {
      legal: false,
      fen,
      san: '',
      uci,
      isCheck: pos.isCheck(),
      isCheckmate: pos.isCheckmate(),
      turnColor: pos.turn,
    };
  }

  const san = makeSan(pos, move);
  const canonicalUci = makeUci(move);
  pos.play(move);

  return {
    legal: true,
    fen: makeFen(pos.toSetup()),
    san,
    uci: canonicalUci,
    isCheck: pos.isCheck(),
    isCheckmate: pos.isCheckmate(),
    turnColor: pos.turn,
  };
}

export function applyOrigDestMove(
  fen: string,
  orig: Key,
  dest: Key,
  promotion?: PromotionCode,
): AppliedMoveResult {
  const pos = parsePositionFromFen(fen);
  const from = parseSquare(orig);
  const to = parseSquare(dest);
  const fallbackUci = `${orig}${dest}${promotion ?? ''}`;

  if (from === undefined || to === undefined) {
    return {
      legal: false,
      fen,
      san: '',
      uci: fallbackUci,
      isCheck: pos.isCheck(),
      isCheckmate: pos.isCheckmate(),
      turnColor: pos.turn,
    };
  }

  const promotionRole = promotion ? charToRole(promotion) : undefined;
  const move = {
    from,
    to,
    ...(promotionRole ? { promotion: promotionRole } : {}),
  };

  if (!pos.isLegal(move)) {
    return {
      legal: false,
      fen,
      san: '',
      uci: fallbackUci,
      isCheck: pos.isCheck(),
      isCheckmate: pos.isCheckmate(),
      turnColor: pos.turn,
    };
  }

  // Convert Chessground rook-castle drags (e.g. e1->h1) to standard UCI (e1g1)
  const castleSide = castlingSide(pos, move);
  const uciMove =
    castleSide && squareFile(from) === 4
      ? { from, to: kingCastlesTo(pos.turn, castleSide) }
      : move;

  const san = makeSan(pos, move);
  const uci = makeUci(uciMove);
  pos.play(move);

  return {
    legal: true,
    fen: makeFen(pos.toSetup()),
    san,
    uci,
    isCheck: pos.isCheck(),
    isCheckmate: pos.isCheckmate(),
    turnColor: pos.turn,
  };
}
