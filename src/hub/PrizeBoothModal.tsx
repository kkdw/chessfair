import React, { useEffect } from 'react';
import { PRIZES, type PlayerMetaState } from '../meta/metaStore';
import type { BoardThemeId } from '../types/game';

export interface PrizeBoothModalProps {
  isOpen: boolean;
  meta: PlayerMetaState;
  onClose: () => void;
  onUnlockPrize: (prizeId: string) => void;
  onSelectBoardTheme: (themeId: BoardThemeId) => void;
}

const THEME_SWATCHES: Record<BoardThemeId, { light: string; dark: string; title: string }> = {
  brown: { light: '#f0d9b5', dark: '#b58863', title: 'Classic Brown' },
  midnight: { light: '#4a5d8a', dark: '#25304d', title: 'Midnight Velvet' },
  emerald: { light: '#dcefe2', dark: '#3d7a5a', title: 'Emerald Felt' },
  crimson: { light: '#f2dfe3', dark: '#8c2f43', title: 'Crimson Big-Top' },
};

export const PrizeBoothModal: React.FC<PrizeBoothModalProps> = ({
  isOpen,
  meta,
  onClose,
  onUnlockPrize,
  onSelectBoardTheme,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trophies = PRIZES.filter((prize) => prize.category === 'trophy');
  const themePrizes = PRIZES.filter((prize) => prize.category === 'theme');

  return (
    <div
      className="cf-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="cf-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cf-prize-booth-title"
      >
        <div className="cf-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 id="cf-prize-booth-title" className="cf-modal-title">
              🎁 Carnival Prize Booth
            </h2>
            <span className="cf-badge cf-badge-gold">
              🎟️ {meta.tickets} Tickets
            </span>
          </div>
          <button
            type="button"
            className="cf-btn cf-btn-ghost cf-btn-sm"
            onClick={onClose}
            aria-label="Close Prize Booth"
          >
            ✕ Close
          </button>
        </div>

        {/* Trophies Section */}
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '1rem', color: 'var(--cf-gold)' }}>
            🏆 Midway Trophies
          </h3>
          <div style={{ display: 'grid', gap: 10 }}>
            {trophies.map((prize) => {
              const unlocked = meta.unlockedPrizes.includes(prize.id);
              const affordable = meta.tickets >= prize.cost;

              return (
                <div
                  key={prize.id}
                  className="cf-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: '1.75rem' }} aria-hidden="true">
                      {prize.icon}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                        {prize.name}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                        {prize.description}
                      </div>
                    </div>
                  </div>

                  {unlocked ? (
                    <span className="cf-badge cf-badge-emerald">Unlocked</span>
                  ) : (
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      disabled={!affordable}
                      onClick={() => onUnlockPrize(prize.id)}
                    >
                      Unlock ({prize.cost} 🎟️)
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Board Themes Section */}
        <section>
          <h3 style={{ margin: '0 0 10px', fontSize: '1rem', color: 'var(--cf-gold)' }}>
            ♟️ Board Themes
          </h3>
          <div style={{ display: 'grid', gap: 10 }}>
            {/* Default Brown Theme */}
            {(() => {
              const swatch = THEME_SWATCHES.brown;
              const isEquipped = meta.settings.boardTheme === 'brown';
              return (
                <div
                  className="cf-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      aria-hidden="true"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        width: 34,
                        height: 34,
                        borderRadius: 6,
                        overflow: 'hidden',
                        border: '1px solid rgba(255,255,255,0.2)',
                        flexShrink: 0,
                      }}
                    >
                      <span style={{ background: swatch.light }} />
                      <span style={{ background: swatch.dark }} />
                      <span style={{ background: swatch.dark }} />
                      <span style={{ background: swatch.light }} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                        {swatch.title}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                        Traditional warm wood squares (unlocked by default).
                      </div>
                    </div>
                  </div>

                  {isEquipped ? (
                    <span className="cf-badge cf-badge-emerald">Equipped</span>
                  ) : (
                    <button
                      type="button"
                      className="cf-btn cf-btn-sm"
                      onClick={() => onSelectBoardTheme('brown')}
                    >
                      Equip
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Unlockable Board Themes */}
            {themePrizes.map((prize) => {
              const themeId = prize.themeId;
              if (!themeId) return null;
              const swatch = THEME_SWATCHES[themeId];
              const isUnlocked =
                meta.unlockedThemes.includes(themeId) ||
                meta.unlockedPrizes.includes(prize.id);
              const isEquipped = meta.settings.boardTheme === themeId;
              const affordable = meta.tickets >= prize.cost;

              return (
                <div
                  key={prize.id}
                  className="cf-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      aria-hidden="true"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        width: 34,
                        height: 34,
                        borderRadius: 6,
                        overflow: 'hidden',
                        border: '1px solid rgba(255,255,255,0.2)',
                        flexShrink: 0,
                      }}
                    >
                      <span style={{ background: swatch.light }} />
                      <span style={{ background: swatch.dark }} />
                      <span style={{ background: swatch.dark }} />
                      <span style={{ background: swatch.light }} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                        {prize.icon} {prize.name}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                        {prize.description}
                      </div>
                    </div>
                  </div>

                  {isEquipped ? (
                    <span className="cf-badge cf-badge-emerald">Equipped</span>
                  ) : isUnlocked ? (
                    <button
                      type="button"
                      className="cf-btn cf-btn-sm"
                      onClick={() => onSelectBoardTheme(themeId)}
                    >
                      Equip
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-sm"
                      disabled={!affordable}
                      onClick={() => onUnlockPrize(prize.id)}
                    >
                      Unlock ({prize.cost} 🎟️)
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
