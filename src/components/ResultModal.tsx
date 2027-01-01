import React, { useEffect } from 'react';
import type { MiniGameMeta, MiniGameSummary } from '../games/types';
import type { MoveGrade, RoundOutcome } from '../types/game';

export interface ResultModalProps {
  gameMeta: MiniGameMeta;
  summary: MiniGameSummary;
  history: RoundOutcome[];
  onPlayAgain: () => void;
  onBackToHub: () => void;
}

const GRADE_STYLE: Record<
  MoveGrade,
  { label: string; badgeClass: string }
> = {
  mate: { label: 'MATE', badgeClass: 'cf-badge-gold' },
  brilliant: { label: 'BRILLIANT', badgeClass: 'cf-badge-gold' },
  great: { label: 'GREAT', badgeClass: 'cf-badge-emerald' },
  good: { label: 'GOOD', badgeClass: 'cf-badge-sky' },
  weak: { label: 'WEAK', badgeClass: '' },
  blunder: { label: 'BLUNDER', badgeClass: 'cf-badge-crimson' },
  timeout: { label: 'TIMEOUT', badgeClass: 'cf-badge-crimson' },
};

function formatCpGain(cp: number): string {
  if (cp > 0) return `+${cp} cp`;
  return `${cp} cp`;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  gameMeta,
  summary,
  history,
  onPlayAgain,
  onBackToHub,
}) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onBackToHub();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBackToHub]);

  return (
    <div className="cf-modal-backdrop" role="presentation">
      <div
        className="cf-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cf-result-modal-title"
        style={{ maxWidth: 720 }}
      >
        <div className="cf-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '1.6rem', lineHeight: 1 }} aria-hidden="true">
              {gameMeta.icon}
            </span>
            <h2 id="cf-result-modal-title" className="cf-modal-title">
              {gameMeta.name} — Final Results
            </h2>
          </div>

          <span
            className={`cf-badge ${summary.won ? 'cf-badge-emerald' : 'cf-badge-sky'}`}
          >
            {summary.won ? '🏆 Victory!' : '🎪 Complete'} • {summary.rankLabel}
          </span>
        </div>

        {/* Score & Tickets Hero Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div className="cf-card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--cf-text-muted)' }}>
              Final Score
            </div>
            <div
              style={{
                fontSize: '1.45rem',
                fontWeight: 800,
                color: 'var(--cf-gold-bright)',
                fontFamily: 'var(--cf-font-mono)',
              }}
            >
              {summary.score}
              <span style={{ fontSize: '0.9rem', color: 'var(--cf-text-muted)', fontWeight: 600 }}>
                {' '}
                / {summary.maxPossibleScore}
              </span>
            </div>
          </div>

          <div className="cf-card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--cf-text-muted)' }}>
              Tickets Earned
            </div>
            <div
              style={{
                fontSize: '1.45rem',
                fontWeight: 800,
                color: 'var(--cf-emerald)',
                fontFamily: 'var(--cf-font-mono)',
              }}
            >
              🎟️ +{summary.ticketsEarned}
            </div>
          </div>

          <div className="cf-card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--cf-text-muted)' }}>
              Booth Rank
            </div>
            <div
              style={{
                fontSize: '1.2rem',
                fontWeight: 800,
                color: 'var(--cf-text)',
                marginTop: 4,
              }}
            >
              {summary.rankLabel}
            </div>
          </div>
        </div>

        {/* Booth Stats */}
        {summary.stats.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 16,
            }}
          >
            {summary.stats.map((stat) => (
              <span key={stat.label} className="cf-badge">
                <span style={{ color: 'var(--cf-text-muted)' }}>{stat.label}:</span>
                <strong>{stat.value}</strong>
              </span>
            ))}
          </div>
        )}

        {/* Round-by-Round Tactical Review */}
        <section aria-label="Round-by-Round Tactical Review" style={{ marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem', color: 'var(--cf-gold)' }}>
            📋 Round-by-Round Tactical Review
          </h3>

          <div style={{ display: 'grid', gap: 8 }}>
            {history.map((round) => {
              const gradeMeta = GRADE_STYLE[round.grade];
              const playedLabel = round.timedOut
                ? 'No move (Timed out)'
                : round.playedMoveSan || round.playedMoveUci || '—';
              const bestBoardPuzzle = round.boardStates[round.bestBoardIndex];
              const bestRoundMove = bestBoardPuzzle?.bestMoveUci ?? round.bestMoveUci;
              const pickedBestBoard =
                round.selectedBoardIndex !== null &&
                round.selectedBoardIndex === round.bestBoardIndex;

              return (
                <div
                  key={round.roundIndex}
                  className="cf-card"
                  style={{
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    fontSize: '0.84rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>Round {round.roundIndex + 1}</strong>
                      <span className={`cf-badge ${gradeMeta.badgeClass}`}>
                        {gradeMeta.label}
                      </span>
                      <span style={{ color: 'var(--cf-text-muted)' }}>
                        {round.selectedBoardIndex !== null
                          ? `Board ${round.selectedBoardIndex + 1}`
                          : 'No board'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="cf-badge"
                        style={{ fontFamily: 'var(--cf-font-mono)' }}
                      >
                        {formatCpGain(round.rawGainCp)}
                      </span>
                      {!pickedBestBoard && (
                        <span
                          className="cf-badge cf-badge-emerald"
                          style={{ fontFamily: 'var(--cf-font-mono)' }}
                        >
                          Best: Bd {round.bestBoardIndex + 1} ({formatCpGain(round.maxRoundGainCp)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 12,
                      color: 'var(--cf-text-muted)',
                      fontFamily: 'var(--cf-font-mono)',
                      fontSize: '0.8rem',
                    }}
                  >
                    <span>
                      Played: <strong style={{ color: 'var(--cf-text)' }}>{playedLabel}</strong>
                    </span>
                    <span>
                      Board Best:{' '}
                      <strong style={{ color: 'var(--cf-gold-bright)' }}>
                        {round.bestMoveUci}
                      </strong>
                    </span>
                    {!pickedBestBoard && (
                      <span>
                        Top Round Move:{' '}
                        <strong style={{ color: 'var(--cf-emerald)' }}>
                          {bestRoundMove}
                        </strong>
                      </span>
                    )}
                  </div>

                  {round.note && (
                    <div style={{ color: 'var(--cf-text-muted)', fontSize: '0.8rem' }}>
                      💡 {round.note}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <button
            type="button"
            className="cf-btn"
            onClick={onBackToHub}
          >
            Back to Fairground
          </button>
          <button
            type="button"
            className="cf-btn cf-btn-primary"
            onClick={onPlayAgain}
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};
