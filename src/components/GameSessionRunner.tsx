import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  playBlunderBuzz,
  playCapture,
  playMove,
  playRimClank,
  playTicketChime,
} from '../audio/sfx';
import { QuadRoundDealer } from '../core/dealer';
import { evaluateMove, evaluateTimeout } from '../core/scoring';
import { getMiniGameComponent } from '../games/registry';
import type {
  MiniGameId,
  MiniGameMeta,
  MiniGamePhase,
  MiniGameSummary,
} from '../games/types';
import {
  DIFFICULTY_TIME_MS,
  type BoardSlotIndex,
  type BoardThemeId,
  type DealtBoard,
  type DifficultyPreset,
  type RoundOutcome,
} from '../types/game';
import type { PuzzleSetV1 } from '../types/puzzle';
import { QuadBoardArena } from './QuadBoardArena';
import { ResultModal } from './ResultModal';

export interface GameSessionRunnerProps {
  gameMeta: MiniGameMeta;
  puzzleSet: PuzzleSetV1;
  difficulty: DifficultyPreset;
  autoQueen: boolean;
  boardTheme: BoardThemeId;
  onExitToHub: () => void;
  onSessionComplete: (gameId: MiniGameId, summary: MiniGameSummary) => void;
}

const INTRO_DURATION_MS = 600;

export const GameSessionRunner: React.FC<GameSessionRunnerProps> = ({
  gameMeta,
  puzzleSet,
  difficulty,
  autoQueen,
  boardTheme,
  onExitToHub,
  onSessionComplete,
}) => {
  const [sessionId, setSessionId] = useState<number>(0);

  const dealer = useMemo(
    () => new QuadRoundDealer(puzzleSet, { difficulty }),
    [puzzleSet, difficulty, sessionId],
  );

  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [phase, setPhase] = useState<MiniGamePhase>('intro');
  const [boards, setBoards] = useState<DealtBoard[]>(() => dealer.dealRound(0));
  const [lastOutcome, setLastOutcome] = useState<RoundOutcome | null>(null);
  const [history, setHistory] = useState<RoundOutcome[]>([]);
  const [sessionSummary, setSessionSummary] = useState<MiniGameSummary | null>(null);

  const phaseRef = useRef<MiniGamePhase>(phase);
  phaseRef.current = phase;

  const roundIndexRef = useRef<number>(roundIndex);
  roundIndexRef.current = roundIndex;

  const boardsRef = useRef<DealtBoard[]>(boards);
  boardsRef.current = boards;

  const sessionCompletedRef = useRef<boolean>(false);

  const onSessionCompleteRef = useRef(onSessionComplete);
  onSessionCompleteRef.current = onSessionComplete;

  const durationMs = DIFFICULTY_TIME_MS[difficulty];
  const ActiveMiniGame = useMemo(
    () => getMiniGameComponent(gameMeta.id),
    [gameMeta.id],
  );

  // Reset session when gameMeta, dealer (puzzleSet/difficulty), or sessionId changes
  const isFirstMountRef = useRef<boolean>(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    sessionCompletedRef.current = false;
    setRoundIndex(0);
    setPhase('intro');
    setBoards(dealer.dealRound(0));
    setLastOutcome(null);
    setHistory([]);
    setSessionSummary(null);
  }, [gameMeta.id, dealer]);

  // Intro 600ms auto-transition to 'solving'
  useEffect(() => {
    if (phase !== 'intro') return;
    const timerId = window.setTimeout(() => {
      setPhase((prev) => (prev === 'intro' ? 'solving' : prev));
    }, INTRO_DURATION_MS);
    return () => window.clearTimeout(timerId);
  }, [phase, sessionId]);

  const handleStartNow = useCallback(() => {
    setPhase((prev) => (prev === 'intro' ? 'solving' : prev));
  }, []);

  const handleRoundMove = useCallback(
    (
      boardIndex: BoardSlotIndex,
      uciMove: string,
      san: string,
      timeRemainingMs: number,
    ) => {
      if (phaseRef.current !== 'solving') return;
      const currentRound = roundIndexRef.current;
      const currentBoards = boardsRef.current;
      const targetBoard = currentBoards[boardIndex];
      if (!targetBoard) return;

      const outcome = evaluateMove(
        currentRound,
        targetBoard.puzzle,
        uciMove,
        san,
        boardIndex,
        currentBoards.map((b) => b.puzzle),
        timeRemainingMs,
        durationMs,
      );

      if (outcome.grade === 'blunder') {
        playBlunderBuzz();
      } else if (outcome.grade === 'weak') {
        playRimClank();
      } else if (san.includes('x')) {
        playCapture();
      } else {
        playMove();
      }

      setLastOutcome(outcome);
      setHistory((prev) => [...prev, outcome]);
      setPhase('animating');
    },
    [durationMs],
  );

  const handleTimeout = useCallback(() => {
    if (phaseRef.current !== 'solving') return;
    const currentRound = roundIndexRef.current;
    const currentBoards = boardsRef.current;

    const outcome = evaluateTimeout(
      currentRound,
      currentBoards.map((b) => b.puzzle),
      durationMs,
    );

    playRimClank();

    setLastOutcome(outcome);
    setHistory((prev) => [...prev, outcome]);
    setPhase('animating');
  }, [durationMs]);

  const handleAnimationComplete = useCallback(() => {
    if (phaseRef.current !== 'animating') return;
    const currentRound = roundIndexRef.current;

    if (currentRound + 1 < gameMeta.totalRounds) {
      const nextRound = currentRound + 1;
      const nextBoards = dealer.dealRound(nextRound);
      setRoundIndex(nextRound);
      setBoards(nextBoards);
      setLastOutcome(null);
      setPhase('solving');
    } else {
      setPhase('finished');
    }
  }, [dealer, gameMeta.totalRounds]);

  const handleFinishSummary = useCallback(
    (summary: MiniGameSummary) => {
      if (phaseRef.current !== 'finished') return;
      if (sessionCompletedRef.current) return;
      sessionCompletedRef.current = true;

      if (summary.ticketsEarned > 0) {
        playTicketChime();
      }
      setSessionSummary(summary);
      onSessionCompleteRef.current(gameMeta.id, summary);
    },
    [gameMeta.id],
  );

  const handlePlayAgain = useCallback(() => {
    sessionCompletedRef.current = false;
    setSessionId((prev) => prev + 1);
  }, []);

  return (
    <div className="cf-app">
      {/* Compact Session Top Bar */}
      <header className="cf-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '1.65rem', lineHeight: 1 }} aria-hidden="true">
            {gameMeta.icon}
          </span>
          <div>
            <h1 className="cf-title" style={{ fontSize: '1.25rem' }}>
              {gameMeta.name}
            </h1>
            <p className="cf-subtitle" style={{ fontSize: '0.82rem' }}>
              {gameMeta.tagline}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="cf-badge cf-badge-gold">
            Round {Math.min(roundIndex + 1, gameMeta.totalRounds)} / {gameMeta.totalRounds}
          </span>
          <span className="cf-badge cf-badge-sky">
            {difficulty.toUpperCase()} ({durationMs / 1000}s)
          </span>
          <button
            type="button"
            className="cf-btn cf-btn-ghost cf-btn-sm"
            onClick={onExitToHub}
          >
            ← Back to Fairground
          </button>
        </div>
      </header>

      {/* Split Stage: Top ~40% Mini-Game Canvas, Bottom ~60% Quad Chess Arena */}
      <main className="cf-session-layout">
        <section className="cf-stage-panel" aria-label={`${gameMeta.name} stage`}>
          <ActiveMiniGame
            key={`${gameMeta.id}-${sessionId}`}
            roundIndex={roundIndex}
            totalRounds={gameMeta.totalRounds}
            phase={phase}
            lastOutcome={lastOutcome}
            history={history}
            onAnimationComplete={handleAnimationComplete}
            onFinishSummary={handleFinishSummary}
          />

          {phase === 'intro' && (
            <div
              role="region"
              aria-label="Booth instructions"
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(17, 11, 31, 0.86)',
                backdropFilter: 'blur(4px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: 16,
                textAlign: 'center',
                zIndex: 10,
              }}
            >
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--cf-gold)' }}>
                {gameMeta.icon} {gameMeta.name} — Get Ready!
              </div>
              <p
                style={{
                  margin: 0,
                  maxWidth: 540,
                  fontSize: '0.88rem',
                  color: 'var(--cf-text-muted)',
                }}
              >
                {gameMeta.howToPlay}
              </p>
              <button
                type="button"
                className="cf-btn cf-btn-primary cf-btn-sm"
                onClick={handleStartNow}
              >
                Start Now
              </button>
            </div>
          )}
        </section>

        <QuadBoardArena
          key={`arena-${gameMeta.id}-${sessionId}`}
          roundIndex={roundIndex}
          boards={boards}
          durationMs={durationMs}
          active={phase === 'solving'}
          autoQueen={autoQueen}
          boardTheme={boardTheme}
          lastOutcome={lastOutcome}
          onRoundMove={handleRoundMove}
          onTimeout={handleTimeout}
        />
      </main>

      {phase === 'finished' && sessionSummary && (
        <ResultModal
          gameMeta={gameMeta}
          summary={sessionSummary}
          history={history}
          onPlayAgain={handlePlayAgain}
          onBackToHub={onExitToHub}
        />
      )}
    </div>
  );
};
