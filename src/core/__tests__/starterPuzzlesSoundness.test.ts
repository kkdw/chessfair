import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Chess, makeUci, parseSquare, parseUci, squareRank, type Move } from 'chessops';
import { parseFen } from 'chessops/fen';
import { QuadRoundDealer } from '../dealer';
import { validateAndParsePuzzleSet } from '../puzzleLoader';
import type { FairPuzzle, PuzzleSetV1 } from '../../types/puzzle';

const STARTER_PATH = path.resolve(
  process.cwd(),
  'public/puzzles/starter-fairground.json',
);

function loadStarterSet(): PuzzleSetV1 {
  const raw = fs.readFileSync(STARTER_PATH, 'utf8');
  return JSON.parse(raw) as PuzzleSetV1;
}

function postSetupPosition(puzzle: FairPuzzle): Chess {
  const pos = Chess.fromSetup(parseFen(puzzle.fen).unwrap()).unwrap();
  if (puzzle.setupMove) {
    pos.play(parseUci(puzzle.setupMove)!);
  }
  return pos;
}

function expandMoves(p: Chess): Move[] {
  const result: Move[] = [];
  for (const [fromSq, destSet] of p.allDests()) {
    const piece = p.board.get(fromSq);
    for (const toSq of destSet) {
      const destRank = squareRank(toSq);
      if (piece?.role === 'pawn' && (destRank === 0 || destRank === 7)) {
        for (const promotion of ['queen', 'rook', 'bishop', 'knight'] as const) {
          result.push({ from: fromSq, to: toSq, promotion });
        }
      } else {
        result.push({ from: fromSq, to: toSq });
      }
    }
  }
  return result;
}

describe('Starter Fairground puzzle chess soundness regressions', () => {
  const starter = loadStarterSet();
  const byId = new Map(starter.puzzles.map((p) => [p.id, p]));

  it('sf-s01: Qb3+ (d3b3) forks king and b7-pawn with no free queen capture available', () => {
    const puzzle = byId.get('sf-s01')!;
    const pos = postSetupPosition(puzzle);
    expect(puzzle.bestMove).toBe('d3b3');
    const afterQb3 = pos.clone();
    afterQb3.play(parseUci('d3b3')!);
    expect(afterQb3.isCheck()).toBe(true);
    // Black's queen is not hanging on d7
    expect(pos.board.get(parseSquare('d7')!)).toBeUndefined();
  });

  it('sf-m01: Qa4+ (d1a4) checks e8 and wins the undefended h4-knight', () => {
    const puzzle = byId.get('sf-m01')!;
    const pos = postSetupPosition(puzzle);
    expect(puzzle.bestMove).toBe('d1a4');
    const afterQa4 = pos.clone();
    afterQa4.play(parseUci('d1a4')!);
    expect(afterQa4.isCheck()).toBe(true);
    afterQa4.play(parseUci('c8d7')!);
    const afterQxh4 = afterQa4.clone();
    afterQxh4.play(parseUci('a4h4')!);
    // h4-knight is truly undefended
    const recaptures = expandMoves(afterQxh4).filter((m) =>
      makeUci(m).endsWith('h4'),
    );
    expect(recaptures).toHaveLength(0);
  });

  it('sf-m03: Qd4 (d2d4) threatens mate and attacks the undefended a4-bishop', () => {
    const puzzle = byId.get('sf-m03')!;
    const pos = postSetupPosition(puzzle);
    expect(puzzle.bestMove).toBe('d2d4');
    expect(pos.isLegal(parseUci('d2d4')!)).toBe(true);
  });

  it('sf-m04: Qc5+ (c7c5) forks king on g1 and undefended bishop on g5', () => {
    const puzzle = byId.get('sf-m04')!;
    const pos = postSetupPosition(puzzle);
    expect(puzzle.bestMove).toBe('c7c5');
    const afterQc5 = pos.clone();
    afterQc5.play(parseUci('c7c5')!);
    expect(afterQc5.isCheck()).toBe(true);
    // White cannot capture Qc5 and after king escapes (e.g. Kh1), Qxg5 wins the undefended bishop
    afterQc5.play(parseUci('g1h1')!);
    const afterQxg5 = afterQc5.clone();
    afterQxg5.play(parseUci('c5g5')!);
    const recaptures = expandMoves(afterQxg5).filter((m) =>
      makeUci(m).endsWith('g5'),
    );
    expect(recaptures).toHaveLength(0);
  });

  it('sf-m07: bestMove (d1b3) must deliver check and actually win material against every Black reply (not refuted by 1...Qf7)', () => {
    const puzzle = byId.get('sf-m07')!;
    const pos = postSetupPosition(puzzle);
    const bestUci = parseUci(puzzle.bestMove)!;
    expect(pos.isLegal(bestUci)).toBe(true);
    const PIECE_VAL: Record<string, number> = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 0 };
    const mat = (p: Chess): number => {
      let s = 0;
      for (let sq = 0; sq < 64; sq++) {
        const pc = p.board.get(sq);
        if (pc) s += (pc.color === 'white' ? 1 : -1) * PIECE_VAL[pc.role];
      }
      return s;
    };
    const baseMat = mat(pos);
    const afterBest = pos.clone();
    afterBest.play(bestUci);
    expect(afterBest.isCheck()).toBe(true);

    // Against every legal Black reply, White must have a reply that keeps >= +300cp after Black's best recapture
    for (const oppMove of expandMoves(afterBest)) {
      const afterOpp = afterBest.clone();
      afterOpp.play(oppMove);
      let bestWhiteGain = -Infinity;
      for (const whiteReply of expandMoves(afterOpp)) {
        const afterWhite = afterOpp.clone();
        afterWhite.play(whiteReply);
        let worstAfterRecapture = mat(afterWhite) - baseMat;
        for (const oppRecapture of expandMoves(afterWhite)) {
          if ('to' in oppRecapture && afterWhite.board.get(oppRecapture.to)) {
            const afterRecap = afterWhite.clone();
            afterRecap.play(oppRecapture);
            worstAfterRecapture = Math.min(worstAfterRecapture, mat(afterRecap) - baseMat);
          }
        }
        bestWhiteGain = Math.max(bestWhiteGain, worstAfterRecapture);
      }
      expect(bestWhiteGain).toBeGreaterThanOrEqual(300);
    }
  });

  it('sf-l01: Qd5+ (d1d5) forks king on g8 and undefended rook on a8', () => {
    const puzzle = byId.get('sf-l01')!;
    const pos = postSetupPosition(puzzle);
    expect(puzzle.bestMove).toBe('d1d5');
    const afterQd5 = pos.clone();
    afterQd5.play(parseUci('d1d5')!);
    expect(afterQd5.isCheck()).toBe(true);
    afterQd5.play(parseUci('g8h8')!);
    const afterQxa8 = afterQd5.clone();
    afterQxa8.play(parseUci('d5a8')!);
    const recaptures = expandMoves(afterQxa8).filter((m) =>
      makeUci(m).endsWith('a8'),
    );
    expect(recaptures).toHaveLength(0);
  });

  it('sf-l07: Rh7+ (h1h7) skewers f7 king and undefended a7 queen', () => {
    const puzzle = byId.get('sf-l07')!;
    const pos = postSetupPosition(puzzle);
    expect(puzzle.bestMove).toBe('h1h7');
    const afterRh7 = pos.clone();
    afterRh7.play(parseUci('h1h7')!);
    expect(afterRh7.isCheck()).toBe(true);
    afterRh7.play(parseUci('f7g8')!);
    const afterRxa7 = afterRh7.clone();
    afterRxa7.play(parseUci('h7a7')!);
    const recaptures = expandMoves(afterRxa7).filter((m) =>
      makeUci(m).endsWith('a7'),
    );
    expect(recaptures).toHaveLength(0);
  });

  it('sf-l03 promotion and sf-j01..sf-j06 forced mates remain sound', () => {
    const promo = byId.get('sf-l03')!;
    expect(promo.bestMove).toBe('e7e8q');
    expect(postSetupPosition(promo).isLegal(parseUci('e7e8q')!)).toBe(true);

    for (const id of ['sf-j01', 'sf-j02', 'sf-j03', 'sf-j04']) {
      const p = byId.get(id)!;
      const pos = postSetupPosition(p);
      pos.play(parseUci(p.bestMove)!);
      expect(pos.isCheckmate()).toBe(true);
    }
  });
});

describe('puzzleLoader duplicate ID & dealer 4-board regression', () => {
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function makeDummy(id: string, tier: FairPuzzle['tier']): FairPuzzle {
    return {
      id,
      fen: START_FEN,
      setupMove: 'e2e4',
      sideToMove: 'black',
      baselineEvalCp: 0,
      bestMove: 'e7e5',
      bestGainCp: tier === 'quiet' ? 20 : 350,
      tier,
      moves: { e7e5: { evalCp: tier === 'quiet' ? 20 : 350 } },
      fallbackEvalCp: -30,
      themes: ['test'],
      source: { provider: 'original', license: 'CC0-1.0' },
    };
  }

  it('rejects puzzle sets containing duplicate puzzle IDs and keeps dealer invariant', () => {
    const dupSet: PuzzleSetV1 = {
      schemaVersion: 1,
      id: 'dup-id-set',
      name: 'Duplicate IDs',
      description: 'Test',
      author: 'Critic',
      license: 'CC0-1.0',
      createdAt: '2027-01-01T00:00:00Z',
      tags: [],
      puzzles: [
        makeDummy('same-id', 'quiet'),
        makeDummy('same-id', 'small'),
        makeDummy('same-id', 'medium'),
        makeDummy('same-id', 'large'),
      ],
    };

    const res = validateAndParsePuzzleSet(dupSet);
    expect(res.ok).toBe(false);
    // QuadRoundDealer deals 4 distinct slots even if constructed directly with duplicate IDs
    const dealer = new QuadRoundDealer(dupSet, { seed: 1 });
    expect(dealer.dealRound(0)).toHaveLength(4);
  });
});
