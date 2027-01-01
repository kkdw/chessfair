import React, { useCallback, useEffect, useRef, useState } from 'react';
import { playTick } from '../audio/sfx';
import type {
  BoardSlotIndex,
  BoardThemeId,
  DealtBoard,
  RoundBoardSummary,
  RoundOutcome,
} from '../types/game';
import { ChessBoardCard } from './ChessBoardCard';
import { CountdownBar } from './CountdownBar';

export interface QuadBoardArenaProps {
  roundIndex: number;
  boards: DealtBoard[];
  durationMs: number;
  active: boolean;
  autoQueen: boolean;
  boardTheme: BoardThemeId;
  lastOutcome: RoundOutcome | null;
  onRoundMove: (
    boardIndex: BoardSlotIndex,
    uciMove: string,
    san: string,
    timeRemainingMs: number,
  ) => void;
  onTimeout: () => void;
}

export const QuadBoardArena: React.FC<QuadBoardArenaProps> = ({
  roundIndex,
  boards,
  durationMs,
  active,
  autoQueen,
  boardTheme,
  lastOutcome,
  onRoundMove,
  onTimeout,
}) => {
  const roundStartPerfMsRef = useRef<number | null>(null);
  const roundResolvedRef = useRef<boolean>(false);

  const [localLocked, setLocalLocked] = useState<boolean>(false);
  const [frozenRemainingMs, setFrozenRemainingMs] = useState<number | null>(null);
  const [spotlightBoard, setSpotlightBoard] = useState<BoardSlotIndex | null>(null);

  const onRoundMoveRef = useRef(onRoundMove);
  onRoundMoveRef.current = onRoundMove;

  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  // Reset per-round lock/frozen state when roundIndex changes
  useEffect(() => {
    roundResolvedRef.current = false;
    setLocalLocked(false);
    setFrozenRemainingMs(null);
  }, [roundIndex]);

  // Record start timestamp when active begins for this roundIndex
  useEffect(() => {
    if (active) {
      roundStartPerfMsRef.current = performance.now();
      roundResolvedRef.current = false;
      setLocalLocked(false);
      setFrozenRemainingMs(null);
    } else {
      roundStartPerfMsRef.current = null;
    }
  }, [roundIndex, active]);

  // Keyboard shortcuts: 1-4 toggle spotlight, Escape clears
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const slot = (Number(e.key) - 1) as BoardSlotIndex;
        setSpotlightBoard((prev) => (prev === slot ? null : slot));
      } else if (e.key === 'Escape') {
        setSpotlightBoard(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleTickSecond = useCallback((wholeSecondsLeft: number) => {
    playTick(wholeSecondsLeft <= 1);
  }, []);

  const handleBoardMovePlayed = useCallback(
    (boardIndex: BoardSlotIndex, uciMove: string, san: string) => {
      if (!active || roundResolvedRef.current) return;
      roundResolvedRef.current = true;
      setLocalLocked(true);

      const startedAt = roundStartPerfMsRef.current ?? performance.now();
      const elapsed = Math.max(0, performance.now() - startedAt);
      const remaining = Math.max(0, Math.round(durationMs - elapsed));
      setFrozenRemainingMs(remaining);

      onRoundMoveRef.current(boardIndex, uciMove, san, remaining);
    },
    [active, durationMs],
  );

  const handleTimeout = useCallback(() => {
    if (!active || roundResolvedRef.current) return;
    roundResolvedRef.current = true;
    setLocalLocked(true);
    setFrozenRemainingMs(0);
    onTimeoutRef.current();
  }, [active]);

  const handleToggleSpotlight = useCallback((boardIndex: BoardSlotIndex) => {
    setSpotlightBoard((prev) => (prev === boardIndex ? null : boardIndex));
  }, []);

  const outcomeForRound =
    lastOutcome && lastOutcome.roundIndex === roundIndex ? lastOutcome : null;

  const boardsLocked = !active || localLocked || outcomeForRound !== null;
  const effectiveFrozenMs = outcomeForRound ? outcomeForRound.timeRemainingMs : frozenRemainingMs;

  const summaryByBoard = new Map<BoardSlotIndex, RoundBoardSummary>();
  if (outcomeForRound) {
    for (const summary of outcomeForRound.boardStates) {
      summaryByBoard.set(summary.boardIndex, summary);
    }
  }

  return (
    <section className="cf-arena-panel" aria-label="Quad Chess Arena">
      <CountdownBar
        roundIndex={roundIndex}
        totalMs={durationMs}
        active={active && !localLocked && outcomeForRound === null}
        frozenRemainingMs={effectiveFrozenMs}
        onTickSecond={handleTickSecond}
        onTimeout={handleTimeout}
      />

      <div className={`cf-quad-grid${spotlightBoard !== null ? ' has-spotlight' : ''}`}>
        {boards.map((dealt) => (
          <ChessBoardCard
            key={dealt.boardIndex}
            roundIndex={roundIndex}
            boardIndex={dealt.boardIndex}
            puzzle={dealt.puzzle}
            locked={boardsLocked}
            autoQueen={autoQueen}
            boardTheme={boardTheme}
            spotlighted={spotlightBoard === dealt.boardIndex}
            outcomeSummary={summaryByBoard.get(dealt.boardIndex) ?? null}
            onMovePlayed={handleBoardMovePlayed}
            onToggleSpotlight={handleToggleSpotlight}
          />
        ))}
      </div>
    </section>
  );
};
