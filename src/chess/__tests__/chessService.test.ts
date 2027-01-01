import { describe, expect, it } from 'vitest';
import {
  applyMove,
  applyOrigDestMove,
  isLegalUciMove,
  isPromotionMove,
  loadPuzzlePosition,
  parsePositionFromFen,
} from '../chessService';
import type { FairPuzzle } from '../../types/puzzle';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function makeTestPuzzle(overrides: Partial<FairPuzzle> = {}): FairPuzzle {
  return {
    id: 'chess-test-1',
    fen: START_FEN,
    setupMove: 'e2e4',
    sideToMove: 'black',
    baselineEvalCp: 20,
    bestMove: 'e7e5',
    bestGainCp: 10,
    tier: 'quiet',
    moves: {
      e7e5: { evalCp: 30, note: 'Classical center response' },
    },
    fallbackEvalCp: 0,
    themes: ['opening'],
    source: {
      provider: 'original',
      license: 'CC0-1.0',
    },
    ...overrides,
  };
}

describe('chessService', () => {
  describe('parsePositionFromFen', () => {
    it('parses a valid starting FEN and midgame FEN', () => {
      const startPos = parsePositionFromFen(START_FEN);
      expect(startPos.turn).toBe('white');

      const blackToMoveFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
      const blackPos = parsePositionFromFen(blackToMoveFen);
      expect(blackPos.turn).toBe('black');
    });

    it('throws a descriptive error for malformed or illegal FENs', () => {
      expect(() => parsePositionFromFen('not-a-valid-fen')).toThrow(/FEN/i);
      // Missing kings / illegal setup
      expect(() => parsePositionFromFen('8/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
      // Both kings adjacent (illegal)
      expect(() => parsePositionFromFen('8/8/8/4kK2/8/8/8/8 w - - 0 1')).toThrow();
    });
  });

  describe('loadPuzzlePosition', () => {
    it('applies setupMove and returns post-setup fen, turnColor, lastMove, and dests', () => {
      const puzzle = makeTestPuzzle({
        fen: START_FEN,
        setupMove: 'e2e4',
        sideToMove: 'black',
      });

      const loaded = loadPuzzlePosition(puzzle);
      expect(loaded.setupFen).toBe(START_FEN);
      expect(loaded.fen).not.toBe(START_FEN);
      expect(loaded.turnColor).toBe('black');
      expect(loaded.lastMove).toEqual(['e2', 'e4']);
      expect(loaded.dests.get('e7')).toContain('e5');
      expect(loaded.dests.get('e7')).toContain('e6');
      expect(loaded.dests.has('e2')).toBe(false);
    });

    it('loads a puzzle without setupMove and omits lastMove', () => {
      const puzzle = makeTestPuzzle({
        fen: START_FEN,
        setupMove: undefined,
        sideToMove: 'white',
        bestMove: 'd2d4',
        moves: { d2d4: { evalCp: 30 } },
      });

      const loaded = loadPuzzlePosition(puzzle);
      expect(loaded.fen).toBe(START_FEN);
      expect(loaded.setupFen).toBe(START_FEN);
      expect(loaded.turnColor).toBe('white');
      expect(loaded.lastMove).toBeUndefined();
      expect(loaded.dests.get('e2')).toContain('e4');
      expect(loaded.dests.get('g1')).toContain('f3');
    });

    it('throws when setupMove is illegal in the puzzle FEN', () => {
      const puzzle = makeTestPuzzle({
        fen: START_FEN,
        setupMove: 'e2e5',
      });
      expect(() => loadPuzzlePosition(puzzle)).toThrow(/setupMove|illegal/i);
    });
  });

  describe('isLegalUciMove', () => {
    it('returns true for legal UCI moves and false for illegal moves or bad FEN/UCI', () => {
      expect(isLegalUciMove(START_FEN, 'e2e4')).toBe(true);
      expect(isLegalUciMove(START_FEN, 'g1f3')).toBe(true);
      expect(isLegalUciMove(START_FEN, 'e2e5')).toBe(false);
      expect(isLegalUciMove(START_FEN, 'e7e5')).toBe(false);
      expect(isLegalUciMove(START_FEN, 'invalid')).toBe(false);
      expect(isLegalUciMove('bad-fen', 'e2e4')).toBe(false);
    });

    it('validates promotion UCI moves accurately', () => {
      const promoFen = '8/P5k1/8/8/8/8/8/4K3 w - - 0 1';
      expect(isLegalUciMove(promoFen, 'a7a8q')).toBe(true);
      expect(isLegalUciMove(promoFen, 'a7a8n')).toBe(true);
      // Missing promotion piece on last rank is illegal in UCI
      expect(isLegalUciMove(promoFen, 'a7a8')).toBe(false);
    });
  });

  describe('isPromotionMove', () => {
    it('returns true for white pawn reaching rank 8 and black pawn reaching rank 1', () => {
      const whitePromoFen = '8/P5k1/8/8/8/8/8/4K3 w - - 0 1';
      expect(isPromotionMove(whitePromoFen, 'a7', 'a8')).toBe(true);

      const blackPromoFen = '4k3/8/8/8/8/8/p7/5K2 b - - 0 1';
      expect(isPromotionMove(blackPromoFen, 'a2', 'a1')).toBe(true);
    });

    it('returns false for non-pawn pieces reaching rank 1/8 and pawns not reaching last rank', () => {
      const rookFen = '6k1/R7/8/8/8/8/8/4K3 w - - 0 1';
      expect(isPromotionMove(rookFen, 'a7', 'a8')).toBe(false);

      const nonLastRankPawnFen = '6k1/8/P7/8/8/8/8/4K3 w - - 0 1';
      expect(isPromotionMove(nonLastRankPawnFen, 'a6', 'a7')).toBe(false);

      expect(isPromotionMove('invalid-fen', 'a7', 'a8')).toBe(false);
    });
  });

  describe('applyMove', () => {
    it('applies a legal move and reports updated FEN, SAN, UCI, turnColor, check, and checkmate', () => {
      const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
      const result = applyMove(mateFen, 'h5f7');

      expect(result.legal).toBe(true);
      expect(result.san).toBe('Qxf7#');
      expect(result.uci).toBe('h5f7');
      expect(result.isCheck).toBe(true);
      expect(result.isCheckmate).toBe(true);
      expect(result.turnColor).toBe('black');
      expect(result.fen).not.toBe(mateFen);
    });

    it('returns legal: false without altering FEN when move is illegal', () => {
      const result = applyMove(START_FEN, 'e2e5');
      expect(result.legal).toBe(false);
      expect(result.fen).toBe(START_FEN);
      expect(result.san).toBe('');
      expect(result.turnColor).toBe('white');
    });
  });

  describe('applyOrigDestMove', () => {
    it('applies normal moves and promotions to queen and knight', () => {
      const promoFen = '8/P5k1/8/8/8/8/8/4K3 w - - 0 1';

      const queenPromo = applyOrigDestMove(promoFen, 'a7', 'a8', 'q');
      expect(queenPromo.legal).toBe(true);
      expect(queenPromo.uci).toBe('a7a8q');
      expect(queenPromo.san).toBe('a8=Q');
      expect(queenPromo.turnColor).toBe('black');
      expect(queenPromo.isCheck).toBe(false);

      const knightPromo = applyOrigDestMove(promoFen, 'a7', 'a8', 'n');
      expect(knightPromo.legal).toBe(true);
      expect(knightPromo.uci).toBe('a7a8n');
      expect(knightPromo.san).toBe('a8=N');
      expect(knightPromo.turnColor).toBe('black');
    });

    it('handles castling moves and rejects illegal orig/dest moves', () => {
      const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
      const castle = applyOrigDestMove(castleFen, 'e1', 'g1');
      expect(castle.legal).toBe(true);
      expect(castle.uci).toBe('e1g1');
      expect(castle.san).toBe('O-O');

      // Chessground rook-target castle representation
      const cgCastle = applyOrigDestMove(castleFen, 'e1', 'h1');
      expect(cgCastle.legal).toBe(true);
      expect(cgCastle.uci).toBe('e1g1');
      expect(cgCastle.san).toBe('O-O');

      // Missing promotion code on promotion square is illegal
      const promoFen = '8/P5k1/8/8/8/8/8/4K3 w - - 0 1';
      const missingPromo = applyOrigDestMove(promoFen, 'a7', 'a8');
      expect(missingPromo.legal).toBe(false);
      expect(missingPromo.fen).toBe(promoFen);

      const illegal = applyOrigDestMove(START_FEN, 'e2', 'e6');
      expect(illegal.legal).toBe(false);
      expect(illegal.fen).toBe(START_FEN);
      expect(illegal.san).toBe('');
    });
  });
});
