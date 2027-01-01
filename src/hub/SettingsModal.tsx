import React, { useEffect, useState } from 'react';
import type { PlayerSettings } from '../meta/metaStore';
import {
  DIFFICULTY_TIME_MS,
  type BoardThemeId,
  type DifficultyPreset,
} from '../types/game';

export interface SettingsModalProps {
  isOpen: boolean;
  settings: PlayerSettings;
  unlockedThemes: BoardThemeId[];
  onClose: () => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onResetProgress: () => void;
}

const DIFFICULTY_CHOICES: { id: DifficultyPreset; label: string }[] = [
  { id: 'casual', label: `Casual (${DIFFICULTY_TIME_MS.casual / 1000}s)` },
  { id: 'classic', label: `Classic (${DIFFICULTY_TIME_MS.classic / 1000}s)` },
  { id: 'blitz', label: `Blitz (${DIFFICULTY_TIME_MS.blitz / 1000}s)` },
];

const THEME_NAMES: Record<BoardThemeId, string> = {
  brown: 'Classic Brown',
  midnight: 'Midnight Velvet',
  emerald: 'Emerald Felt',
  crimson: 'Crimson Big-Top',
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  unlockedThemes,
  onClose,
  onUpdateSettings,
  onResetProgress,
}) => {
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmingReset(false);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const availableThemes: BoardThemeId[] =
    unlockedThemes.length > 0 ? unlockedThemes : ['brown'];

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
        aria-labelledby="cf-settings-title"
      >
        <div className="cf-modal-header">
          <h2 id="cf-settings-title" className="cf-modal-title">
            ⚙️ Fairground Settings
          </h2>
          <button
            type="button"
            className="cf-btn cf-btn-ghost cf-btn-sm"
            onClick={onClose}
            aria-label="Close Settings"
          >
            ✕ Close
          </button>
        </div>

        <div style={{ display: 'grid', gap: 14 }}>
          {/* Sound Effects */}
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
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                🔊 Sound Effects
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                Carnival chimes, timer ticks, and board audio feedback.
              </div>
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.88rem',
              }}
            >
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) =>
                  onUpdateSettings({ soundEnabled: e.target.checked })
                }
              />
              {settings.soundEnabled ? 'Enabled' : 'Muted'}
            </label>
          </div>

          {/* Fairground Background Music */}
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
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                🎵 Fairground Music
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                Soft carousel calliope waltz playing in the background.
              </div>
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.88rem',
              }}
            >
              <input
                type="checkbox"
                checked={settings.musicEnabled}
                onChange={(e) =>
                  onUpdateSettings({ musicEnabled: e.target.checked })
                }
              />
              {settings.musicEnabled ? 'Playing' : 'Off'}
            </label>
          </div>

          {/* Difficulty */}
          <div className="cf-card" style={{ padding: '12px 14px' }}>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
              ⏱️ Difficulty Timer
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                color: 'var(--cf-text-muted)',
                marginBottom: 10,
              }}
            >
              Choose how long you have per round to evaluate all 4 boards.
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {DIFFICULTY_CHOICES.map((choice) => {
                const active = settings.difficulty === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    className={`cf-btn cf-btn-sm ${active ? 'cf-btn-primary' : ''}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ difficulty: choice.id })}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-Queen Promotion */}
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
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                ♛ Auto-Queen Promotion
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                Automatically promote pawns to Queen (hold Shift to pick a piece).
              </div>
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.88rem',
              }}
            >
              <input
                type="checkbox"
                checked={settings.autoQueen}
                onChange={(e) =>
                  onUpdateSettings({ autoQueen: e.target.checked })
                }
              />
              {settings.autoQueen ? 'On' : 'Off'}
            </label>
          </div>

          {/* Board Theme */}
          <div
            className="cf-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              padding: '12px 14px',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                ♟️ Board Theme
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--cf-text-muted)' }}>
                Switch between unlocked board styles from the Prize Booth.
              </div>
            </div>

            <select
              aria-label="Board Theme"
              value={settings.boardTheme}
              onChange={(e) =>
                onUpdateSettings({
                  boardTheme: e.target.value as BoardThemeId,
                })
              }
              style={{
                padding: '7px 10px',
                borderRadius: 'var(--cf-radius-sm)',
                background: 'var(--cf-bg-surface-elevated)',
                color: 'var(--cf-text)',
                border: '1px solid var(--cf-border)',
                fontFamily: 'inherit',
                fontSize: '0.88rem',
              }}
            >
              {availableThemes.map((themeId) => (
                <option key={themeId} value={themeId}>
                  {THEME_NAMES[themeId] ?? themeId}
                </option>
              ))}
            </select>
          </div>

          {/* Reset Progress */}
          <div
            className="cf-card"
            style={{
              padding: '12px 14px',
              borderColor: 'rgba(239, 71, 111, 0.35)',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#ffb3c6' }}>
              🗑️ Reset Progress
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                color: 'var(--cf-text-muted)',
                margin: '4px 0 10px',
              }}
            >
              Clears earned tickets, booth high scores, unlocked prizes, and resets settings.
            </div>

            {!confirmingReset ? (
              <button
                type="button"
                className="cf-btn cf-btn-danger cf-btn-sm"
                onClick={() => setConfirmingReset(true)}
              >
                Reset Progress
              </button>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: '0.84rem', color: '#ffb3c6', fontWeight: 600 }}>
                  Are you sure? This cannot be undone.
                </span>
                <button
                  type="button"
                  className="cf-btn cf-btn-danger cf-btn-sm"
                  onClick={() => {
                    setConfirmingReset(false);
                    onResetProgress();
                  }}
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  className="cf-btn cf-btn-ghost cf-btn-sm"
                  onClick={() => setConfirmingReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
