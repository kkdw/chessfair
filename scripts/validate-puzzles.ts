import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess, parseUci, squareRank, type Move } from 'chessops';
import { parseFen } from 'chessops/fen';
import {
  BuiltInPuzzleIndexSchema,
  PuzzleSetV1Schema,
  type AdvantageTier,
  type FairPuzzle,
  type MoveEvaluation,
  type PuzzleSetV1,
} from '../src/types/puzzle';

const MATE_EQUIV_CP = 1200;

function computeEffectiveEvalCp(evalEntry: MoveEvaluation): {
  effectiveEvalCp: number;
  isWinningMate: boolean;
} {
  const isWinningMate = evalEntry.mateIn !== undefined && evalEntry.mateIn > 0;
  const effectiveEvalCp = isWinningMate
    ? Math.max(MATE_EQUIV_CP, evalEntry.evalCp)
    : evalEntry.evalCp;
  return { effectiveEvalCp, isWinningMate };
}

function expectedTierFor(bestGainCp: number, isWinningMate: boolean): AdvantageTier {
  if (isWinningMate || bestGainCp >= 1200) return 'jackpot';
  if (bestGainCp >= 500) return 'large';
  if (bestGainCp >= 280) return 'medium';
  if (bestGainCp >= 101) return 'small';
  return 'quiet';
}

function validatePuzzle(puzzle: FairPuzzle, fileName: string): string[] {
  const errors: string[] = [];
  const prefix = `[${fileName} -> ${puzzle.id}]`;

  const setupRes = parseFen(puzzle.fen);
  if (setupRes.isErr) {
    errors.push(`${prefix} Invalid FEN "${puzzle.fen}": ${setupRes.error.message}`);
    return errors;
  }

  const posRes = Chess.fromSetup(setupRes.value);
  if (posRes.isErr) {
    errors.push(`${prefix} Illegal chess setup for FEN "${puzzle.fen}": ${posRes.error.message}`);
    return errors;
  }

  const pos = posRes.value;

  if (puzzle.setupMove !== undefined) {
    const setupUci = parseUci(puzzle.setupMove);
    if (!setupUci) {
      errors.push(`${prefix} Invalid UCI format for setupMove "${puzzle.setupMove}"`);
      return errors;
    }
    if (!pos.isLegal(setupUci)) {
      errors.push(`${prefix} Illegal setupMove "${puzzle.setupMove}" in FEN "${puzzle.fen}"`);
      return errors;
    }
    pos.play(setupUci);
  }

  if (pos.turn !== puzzle.sideToMove) {
    errors.push(
      `${prefix} Post-setup turn is "${pos.turn}" but sideToMove is "${puzzle.sideToMove}"`,
    );
  }

  const bestUci = parseUci(puzzle.bestMove);
  if (!bestUci || !pos.isLegal(bestUci)) {
    errors.push(`${prefix} Illegal bestMove "${puzzle.bestMove}" in post-setup position`);
  }

  if (puzzle.fallbackEvalCp > puzzle.baselineEvalCp) {
    errors.push(
      `${prefix} fallbackEvalCp (${puzzle.fallbackEvalCp}) exceeds baselineEvalCp (${puzzle.baselineEvalCp})`,
    );
  }

  const bestEval = puzzle.moves[puzzle.bestMove];
  if (!bestEval) {
    errors.push(`${prefix} moves map does not contain bestMove "${puzzle.bestMove}"`);
    return errors;
  }

  const { effectiveEvalCp: bestEffectiveEvalCp, isWinningMate: bestIsWinningMate } =
    computeEffectiveEvalCp(bestEval);
  const expectedBestGainCp = bestEffectiveEvalCp - puzzle.baselineEvalCp;

  if (puzzle.bestGainCp !== expectedBestGainCp) {
    errors.push(
      `${prefix} bestGainCp (${puzzle.bestGainCp}) does not equal effectiveBestEvalCp (${bestEffectiveEvalCp}) - baselineEvalCp (${puzzle.baselineEvalCp}) = ${expectedBestGainCp}`,
    );
  }

  const expectedTier = expectedTierFor(puzzle.bestGainCp, bestIsWinningMate);
  if (puzzle.tier !== expectedTier) {
    errors.push(
      `${prefix} tier "${puzzle.tier}" does not match expected tier "${expectedTier}" for bestGainCp=${puzzle.bestGainCp}`,
    );
  }

  for (const [uciStr, moveEval] of Object.entries(puzzle.moves)) {
    const move = parseUci(uciStr);
    if (!move || !pos.isLegal(move)) {
      errors.push(`${prefix} Candidate move "${uciStr}" is not legal in post-setup position`);
      continue;
    }

    const { effectiveEvalCp } = computeEffectiveEvalCp(moveEval);
    const moveGainCp = effectiveEvalCp - puzzle.baselineEvalCp;
    if (moveGainCp > puzzle.bestGainCp) {
      errors.push(
        `${prefix} Candidate move "${uciStr}" has gain ${moveGainCp} > bestGainCp (${puzzle.bestGainCp})`,
      );
    }

    if (moveEval.mateIn === 1) {
      const after = pos.clone();
      after.play(move);
      if (!after.isCheckmate()) {
        errors.push(
          `${prefix} Move "${uciStr}" claims mateIn: 1 but does not deliver checkmate`,
        );
      }
    } else if (moveEval.mateIn === 2) {
      const afterFirst = pos.clone();
      afterFirst.play(move);
      if (afterFirst.isCheckmate()) {
        errors.push(
          `${prefix} Move "${uciStr}" claims mateIn: 2 but delivers checkmate on move 1`,
        );
      } else {
        const expandMoves = (p: Chess): Move[] => {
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
        };

        const oppMoves = expandMoves(afterFirst);
        let forcedMate = oppMoves.length > 0;
        for (const oppMove of oppMoves) {
          const afterOpp = afterFirst.clone();
          afterOpp.play(oppMove);
          const replyMoves = expandMoves(afterOpp);
          let foundMateReply = false;
          for (const replyMove of replyMoves) {
            const afterReply = afterOpp.clone();
            afterReply.play(replyMove);
            if (afterReply.isCheckmate()) {
              foundMateReply = true;
              break;
            }
          }
          if (!foundMateReply) {
            forcedMate = false;
            break;
          }
        }
        if (!forcedMate) {
          errors.push(
            `${prefix} Move "${uciStr}" claims mateIn: 2 but does not force checkmate in 2`,
          );
        }
      }
    }
  }

  if (puzzle.continuation && puzzle.continuation.length > 0) {
    const contPos = pos.clone();
    for (const contMoveStr of puzzle.continuation) {
      const contMove = parseUci(contMoveStr);
      if (!contMove || !contPos.isLegal(contMove)) {
        errors.push(`${prefix} Continuation move "${contMoveStr}" is illegal`);
        break;
      }
      contPos.play(contMove);
    }
  }

  return errors;
}

function main(): void {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(scriptDir, '..');
  const puzzlesDir = path.join(rootDir, 'public', 'puzzles');
  const indexPath = path.join(puzzlesDir, 'index.json');

  const allErrors: string[] = [];

  if (!fs.existsSync(indexPath)) {
    console.error(`Missing puzzle index file: ${indexPath}`);
    process.exit(1);
  }

  let parsedIndexRaw: unknown;
  try {
    parsedIndexRaw = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  } catch (err) {
    console.error(`Failed to parse ${indexPath}:`, err);
    process.exit(1);
  }

  const indexResult = BuiltInPuzzleIndexSchema.safeParse(parsedIndexRaw);
  if (!indexResult.success) {
    console.error(`Invalid index.json schema:`, indexResult.error.issues);
    process.exit(1);
  }

  const entries = fs.readdirSync(puzzlesDir);
  const jsonFiles = entries.filter((name) => name.endsWith('.json') && name !== 'index.json');

  const parsedSets = new Map<string, PuzzleSetV1>();

  for (const fileName of jsonFiles) {
    const filePath = path.join(puzzlesDir, fileName);
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      allErrors.push(`[${fileName}] Invalid JSON: ${(err as Error).message}`);
      continue;
    }

    const setResult = PuzzleSetV1Schema.safeParse(rawJson);
    if (!setResult.success) {
      for (const issue of setResult.error.issues) {
        allErrors.push(`[${fileName}] Schema error at ${issue.path.join('.')}: ${issue.message}`);
      }
      continue;
    }

    const puzzleSet = setResult.data;
    parsedSets.set(fileName, puzzleSet);

    const seenIds = new Set<string>();
    for (const puzzle of puzzleSet.puzzles) {
      if (seenIds.has(puzzle.id)) {
        allErrors.push(`[${fileName} -> ${puzzle.id}] Duplicate puzzle ID`);
      }
      seenIds.add(puzzle.id);

      const puzzleErrors = validatePuzzle(puzzle, fileName);
      allErrors.push(...puzzleErrors);
    }
  }

  for (const entry of indexResult.data.sets) {
    const set = parsedSets.get(entry.file);
    if (!set) {
      allErrors.push(
        `[index.json -> ${entry.id}] Indexed file "${entry.file}" does not exist or failed schema validation`,
      );
      continue;
    }
    if (set.id !== entry.id) {
      allErrors.push(
        `[index.json -> ${entry.id}] File "${entry.file}" has id "${set.id}" which does not match index id "${entry.id}"`,
      );
    }
    if (set.puzzles.length !== entry.count) {
      allErrors.push(
        `[index.json -> ${entry.id}] File "${entry.file}" has ${set.puzzles.length} puzzles, expected ${entry.count}`,
      );
    }
    if (set.license !== entry.license) {
      allErrors.push(
        `[index.json -> ${entry.id}] File "${entry.file}" has license "${set.license}", expected "${entry.license}"`,
      );
    }
  }

  if (allErrors.length > 0) {
    console.error(`Puzzle validation failed with ${allErrors.length} error(s):`);
    for (const error of allErrors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  let totalPuzzles = 0;
  for (const [fileName, puzzleSet] of parsedSets.entries()) {
    totalPuzzles += puzzleSet.puzzles.length;
    console.log(`Validated ${fileName}: ${puzzleSet.puzzles.length} puzzles OK`);
  }
  console.log(`All ${parsedSets.size} puzzle pack(s) (${totalPuzzles} puzzles) passed validation.`);
}

main();
