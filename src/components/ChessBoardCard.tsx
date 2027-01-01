import React, { useEffect, useRef, useState } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import {
  applyOrigDestMove,
  isPromotionMove,
  loadPuzzlePosition,
  type LoadedPuzzlePosition,
} from '../chess/chessService';
import type { BoardSlotIndex, BoardThemeId, RoundBoardSummary } from '../types/game';
import type { AdvantageTier, FairPuzzle } from '../types/puzzle';

type PromotionCode = 'q' | 'r' | 'b' | 'n';

interface PendingPromotion {
  orig: Key;
  dest: Key;
}

export interface ChessBoardCardProps {
  roundIndex: number;
  boardIndex: BoardSlotIndex;
  puzzle: FairPuzzle;
  locked: boolean;
  autoQueen: boolean;
  boardTheme: BoardThemeId;
  spotlighted?: boolean;
  outcomeSummary?: RoundBoardSummary | null;
  onMovePlayed: (boardIndex: BoardSlotIndex, uciMove: string, san: string) => void;
  onToggleSpotlight?: (boardIndex: BoardSlotIndex) => void;
}

const PROMOTION_CHOICES: ReadonlyArray<{
  code: PromotionCode;
  label: string;
  whiteGlyph: string;
  blackGlyph: string;
}> = [
  { code: 'q', label: 'Queen', whiteGlyph: '\u2655', blackGlyph: '\u265B' },
  { code: 'r', label: 'Rook', whiteGlyph: '\u2656', blackGlyph: '\u265C' },
  { code: 'b', label: 'Bishop', whiteGlyph: '\u2657', blackGlyph: '\u265D' },
  { code: 'n', label: 'Knight', whiteGlyph: '\u2658', blackGlyph: '\u265E' },
];

function getTierBadgeClass(tier: AdvantageTier): string {
  switch (tier) {
    case 'jackpot':
    case 'large':
      return 'cf-badge cf-badge-gold';
    case 'medium':
      return 'cf-badge cf-badge-emerald';
    case 'small':
      return 'cf-badge cf-badge-sky';
    case 'quiet':
    default:
      return 'cf-badge';
  }
}

function uciToEndpoints(uci: string | null | undefined): [Key, Key] | null {
  if (!uci || uci.length < 4) return null;
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key];
}

export const ChessBoardCard: React.FC<ChessBoardCardProps> = ({
  roundIndex,
  boardIndex,
  puzzle,
  locked,
  autoQueen,
  boardTheme,
  spotlighted = false,
  outcomeSummary = null,
  onMovePlayed,
  onToggleSpotlight,
}) => {
  const boardElRef = useRef<HTMLDivElement | null>(null);
  const cgRef = useRef<Api | null>(null);
  const loadedRef = useRef<LoadedPuzzlePosition | null>(null);
  const postSetupFenRef = useRef<string>('');
  const moveCommittedRef = useRef<boolean>(false);
  const setupCompleteRef = useRef<boolean>(false);

  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const autoQueenRef = useRef(autoQueen);
  autoQueenRef.current = autoQueen;

  const onMovePlayedRef = useRef(onMovePlayed);
  onMovePlayedRef.current = onMovePlayed;

  const shiftKeyRef = useRef<boolean>(false);

  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const pendingPromotionRef = useRef<PendingPromotion | null>(null);
  pendingPromotionRef.current = pendingPromotion;

  const commitMove = (orig: Key, dest: Key, promotion?: PromotionCode) => {
    const cg = cgRef.current;
    const loaded = loadedRef.current;
    if (!cg || !loaded) return;

    const result = applyOrigDestMove(postSetupFenRef.current, orig, dest, promotion);
    if (!result.legal) {
      setPendingPromotion(null);
      const unlocked = !lockedRef.current && !moveCommittedRef.current;
      cg.set({
        fen: postSetupFenRef.current,
        turnColor: loaded.turnColor,
        lastMove: loaded.lastMove ?? [],
        animation: { enabled: false },
        movable: {
          free: false,
          color: unlocked ? loaded.turnColor : undefined,
          dests: unlocked ? loaded.dests : new Map(),
        },
      });
      cg.set({ animation: { enabled: true, duration: 220 } });
      return;
    }

    moveCommittedRef.current = true;
    setPendingPromotion(null);

    cg.set({
      fen: result.fen,
      turnColor: result.turnColor,
      lastMove: [orig, dest],
      movable: { color: undefined, dests: new Map() },
    });

    onMovePlayedRef.current(boardIndex, result.uci, result.san);
  };

  const handleAfterMoveRef = useRef<(orig: Key, dest: Key) => void>(() => {});
  handleAfterMoveRef.current = (orig: Key, dest: Key) => {
    const cg = cgRef.current;
    const loaded = loadedRef.current;
    if (!cg || !loaded) return;

    if (lockedRef.current || moveCommittedRef.current) {
      if (!moveCommittedRef.current) {
        cg.set({
          fen: postSetupFenRef.current,
          turnColor: loaded.turnColor,
          lastMove: loaded.lastMove ?? [],
          animation: { enabled: false },
          movable: { color: undefined, dests: new Map() },
        });
      }
      return;
    }

    if (isPromotionMove(postSetupFenRef.current, orig, dest)) {
      if (autoQueenRef.current && !shiftKeyRef.current) {
        commitMove(orig, dest, 'q');
      } else {
        setPendingPromotion({ orig, dest });
        cg.set({
          movable: { color: undefined, dests: new Map() },
        });
      }
      return;
    }

    commitMove(orig, dest);
  };

  // Track Shift key so Shift+move suppresses auto-queen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftKeyRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftKeyRef.current = false;
    };
    const onBlur = () => {
      shiftKeyRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Destroy Chessground only on unmount
  useEffect(() => {
    return () => {
      if (cgRef.current) {
        cgRef.current.destroy();
        cgRef.current = null;
      }
    };
  }, []);

  // Setup / reset board position keyed on [roundIndex, puzzle.id, boardIndex]
  useEffect(() => {
    const el = boardElRef.current;
    if (!el) return;

    const loaded = loadPuzzlePosition(puzzle);
    loadedRef.current = loaded;
    postSetupFenRef.current = loaded.fen;
    moveCommittedRef.current = false;
    setPendingPromotion(null);

    const hasSetupMove = Boolean(puzzle.setupMove && loaded.lastMove);
    setupCompleteRef.current = !hasSetupMove;
    const canMoveImmediately = !hasSetupMove && !lockedRef.current;

    if (!cgRef.current) {
      cgRef.current = Chessground(el, {
        fen: hasSetupMove ? loaded.setupFen : loaded.fen,
        orientation: puzzle.sideToMove,
        turnColor: loaded.turnColor,
        coordinates: true,
        animation: { enabled: true, duration: 220 },
        draggable: { enabled: true, showGhost: true },
        selectable: { enabled: true },
        highlight: { lastMove: true, check: true },
        drawable: { enabled: true, visible: true, autoShapes: [] },
        movable: {
          free: false,
          color: canMoveImmediately ? loaded.turnColor : undefined,
          dests: canMoveImmediately ? loaded.dests : new Map(),
          showDests: true,
          events: {
            after: (orig, dest) => {
              handleAfterMoveRef.current(orig, dest);
            },
          },
        },
      });
    } else {
      cgRef.current.stop();
      cgRef.current.set({
        fen: hasSetupMove ? loaded.setupFen : loaded.fen,
        orientation: puzzle.sideToMove,
        turnColor: loaded.turnColor,
        lastMove: [],
        animation: { enabled: false },
        drawable: { autoShapes: [], shapes: [] },
        movable: {
          free: false,
          color: canMoveImmediately ? loaded.turnColor : undefined,
          dests: canMoveImmediately ? loaded.dests : new Map(),
        },
      });
    }

    let setupTimerId: number | null = null;
    if (hasSetupMove && loaded.lastMove) {
      const setupLastMove = loaded.lastMove;
      setupTimerId = window.setTimeout(() => {
        setupCompleteRef.current = true;
        const cg = cgRef.current;
        if (!cg || moveCommittedRef.current) return;
        const unlocked = !lockedRef.current;
        cg.set({
          fen: loaded.fen,
          turnColor: loaded.turnColor,
          lastMove: setupLastMove,
          animation: { enabled: true, duration: 220 },
          movable: {
            free: false,
            color: unlocked ? loaded.turnColor : undefined,
            dests: unlocked ? loaded.dests : new Map(),
          },
        });
      }, 35);
    } else {
      setupCompleteRef.current = true;
      cgRef.current.set({
        animation: { enabled: true, duration: 220 },
      });
    }

    return () => {
      if (setupTimerId !== null) {
        window.clearTimeout(setupTimerId);
      }
    };
  }, [roundIndex, puzzle.id, boardIndex]);

  // Synchronize lock state & cancel uncommitted promotions on lock
  useEffect(() => {
    const cg = cgRef.current;
    const loaded = loadedRef.current;
    if (!cg || !loaded) return;

    if (locked) {
      cg.stop();
      setPendingPromotion(null);
      if (setupCompleteRef.current && !moveCommittedRef.current) {
        cg.set({
          fen: postSetupFenRef.current,
          turnColor: loaded.turnColor,
          lastMove: loaded.lastMove ?? [],
          animation: { enabled: false },
          movable: { color: undefined, dests: new Map() },
        });
      } else {
        cg.set({
          movable: { color: undefined, dests: new Map() },
        });
      }
    } else if (
      setupCompleteRef.current &&
      !moveCommittedRef.current &&
      !pendingPromotionRef.current
    ) {
      cg.set({
        animation: { enabled: true, duration: 220 },
        movable: {
          free: false,
          color: loaded.turnColor,
          dests: loaded.dests,
        },
      });
    }
  }, [locked]);

  // Post-round outcome arrows
  useEffect(() => {
    const cg = cgRef.current;
    if (!cg) return;

    if (!outcomeSummary) {
      cg.setAutoShapes([]);
      return;
    }

    cg.set({
      movable: { color: undefined, dests: new Map() },
    });

    const shapes: DrawShape[] = [];
    const bestEndpoints = uciToEndpoints(outcomeSummary.bestMoveUci);
    if (bestEndpoints) {
      shapes.push({
        orig: bestEndpoints[0],
        dest: bestEndpoints[1],
        brush: 'green',
      });
    }

    const playedEndpoints = uciToEndpoints(outcomeSummary.playedMoveUci);
    if (
      playedEndpoints &&
      outcomeSummary.playedMoveUci !== outcomeSummary.bestMoveUci &&
      (!bestEndpoints ||
        playedEndpoints[0] !== bestEndpoints[0] ||
        playedEndpoints[1] !== bestEndpoints[1])
    ) {
      shapes.push({
        orig: playedEndpoints[0],
        dest: playedEndpoints[1],
        brush: 'yellow',
      });
    }

    cg.setAutoShapes(shapes);
  }, [outcomeSummary]);

  const handleCancelPromotion = () => {
    setPendingPromotion(null);
    const cg = cgRef.current;
    const loaded = loadedRef.current;
    if (!cg || !loaded) return;

    const unlocked = !lockedRef.current && !moveCommittedRef.current;
    cg.set({
      fen: postSetupFenRef.current,
      turnColor: loaded.turnColor,
      lastMove: loaded.lastMove ?? [],
      animation: { enabled: false },
      movable: {
        free: false,
        color: unlocked ? loaded.turnColor : undefined,
        dests: unlocked ? loaded.dests : new Map(),
      },
    });
    cg.set({ animation: { enabled: true, duration: 220 } });
  };

  const cardClasses = [
    'cf-board-card',
    spotlighted ? 'is-spotlighted' : '',
    outcomeSummary?.wasBestBoard ? 'is-best-board' : '',
    outcomeSummary?.wasSelected ? 'is-selected-board' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const sideLabel = puzzle.sideToMove === 'white' ? 'White to move' : 'Black to move';

  return (
    <div
      className={cardClasses}
      data-board-index={boardIndex}
      onPointerUp={(e) => {
        shiftKeyRef.current = e.shiftKey;
      }}
      onMouseUp={(e) => {
        shiftKeyRef.current = e.shiftKey;
      }}
    >
      <div className="cf-board-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="cf-badge">Board {boardIndex + 1}</span>
          <span style={{ color: 'var(--cf-text-muted)', fontSize: '0.78rem' }}>{sideLabel}</span>
        </div>
        {onToggleSpotlight && (
          <button
            type="button"
            className="cf-btn cf-btn-sm cf-btn-ghost"
            aria-pressed={spotlighted}
            aria-label={spotlighted ? `Collapse Board ${boardIndex + 1}` : `Spotlight Board ${boardIndex + 1}`}
            onClick={() => onToggleSpotlight(boardIndex)}
          >
            {spotlighted ? 'Collapse' : 'Focus'}
          </button>
        )}
      </div>

      <div className="cf-board-viewport">
        <div
          ref={boardElRef}
          className={`cf-board-mount cg-theme-${boardTheme}`}
          aria-label={`Chess board ${boardIndex + 1}`}
        />

        {pendingPromotion && (
          <div className="cf-promo-popover" role="dialog" aria-label="Choose promotion piece">
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--cf-gold-bright)' }}>
              Promote Pawn
            </div>
            <div className="cf-promo-choices">
              {PROMOTION_CHOICES.map((choice) => (
                <button
                  key={choice.code}
                  type="button"
                  className="cf-btn cf-btn-sm"
                  data-promotion={choice.code}
                  aria-label={`Promote to ${choice.label}`}
                  onClick={() =>
                    commitMove(pendingPromotion.orig, pendingPromotion.dest, choice.code)
                  }
                >
                  {puzzle.sideToMove === 'white' ? choice.whiteGlyph : choice.blackGlyph}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="cf-btn cf-btn-sm cf-btn-ghost"
              onClick={handleCancelPromotion}
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {outcomeSummary && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: '0.8rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className={getTierBadgeClass(outcomeSummary.tier)}>
              {outcomeSummary.tier.toUpperCase()}
            </span>
            <span className="cf-badge">
              {outcomeSummary.bestGainCp >= 0
                ? `+${outcomeSummary.bestGainCp} cp`
                : `${outcomeSummary.bestGainCp} cp`}
            </span>
            {outcomeSummary.wasBestBoard && (
              <span className="cf-badge cf-badge-emerald">BEST BOARD</span>
            )}
            {outcomeSummary.wasSelected && (
              <span className="cf-badge cf-badge-gold">PLAYED</span>
            )}
          </div>
          {outcomeSummary.note && (
            <div style={{ color: 'var(--cf-text-muted)', lineHeight: 1.35 }}>
              {outcomeSummary.note}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
