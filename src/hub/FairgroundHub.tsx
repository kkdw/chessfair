import React, { useEffect, useRef, useState } from 'react';
import { isMuted, setMuted, unlockAudio } from '../audio/sfx';
import type { MiniGameId, MiniGameMeta } from '../games/types';
import type { PlayerMetaState } from '../meta/metaStore';
import {
  DIFFICULTY_TIME_MS,
  type BoardThemeId,
  type DifficultyPreset,
} from '../types/game';
import type { BuiltInPuzzleIndexEntry, PuzzleSetV1 } from '../types/puzzle';
import { FairgroundBackdrop } from './FairgroundBackdrop';

export interface FairgroundHubProps {
  meta: PlayerMetaState;
  games: MiniGameMeta[];
  builtInSets: BuiltInPuzzleIndexEntry[];
  customSets: PuzzleSetV1[];
  activeSetName: string;
  puzzleImportError: string | null;
  onSelectGame: (gameId: MiniGameId) => void;
  onOpenPrizeBooth: () => void;
  onOpenSettings: () => void;
  onToggleSound?: () => void;
  onToggleMusic?: () => void;
  onChangeDifficulty: (difficulty: DifficultyPreset) => void;
  onSelectPuzzleSet: (setId: string) => void;
  onImportPuzzleFile: (file: File) => void;
  onDeleteCustomSet: (setId: string) => void;
}

const DIFFICULTY_OPTIONS: {
  id: DifficultyPreset;
  label: string;
  tagline: string;
}[] = [
  { id: 'casual', label: 'Casual', tagline: `${DIFFICULTY_TIME_MS.casual / 1000}s / round` },
  { id: 'classic', label: 'Classic', tagline: `${DIFFICULTY_TIME_MS.classic / 1000}s / round` },
  { id: 'blitz', label: 'Blitz', tagline: `${DIFFICULTY_TIME_MS.blitz / 1000}s / round` },
];

const THEME_LABELS: Record<BoardThemeId, { label: string; icon: string }> = {
  brown: { label: 'Classic Brown', icon: '🪵' },
  midnight: { label: 'Midnight Velvet', icon: '🌙' },
  emerald: { label: 'Emerald Felt', icon: '💎' },
  crimson: { label: 'Crimson Big-Top', icon: '🎪' },
};

export const FairgroundHub: React.FC<FairgroundHubProps> = ({
  meta,
  games,
  builtInSets,
  customSets,
  activeSetName,
  puzzleImportError,
  onSelectGame,
  onOpenPrizeBooth,
  onOpenSettings,
  onToggleSound,
  onToggleMusic,
  onChangeDifficulty,
  onSelectPuzzleSet,
  onImportPuzzleFile,
  onDeleteCustomSet,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [introExpanded, setIntroExpanded] = useState<boolean>(true);
  const [localMuted, setLocalMuted] = useState<boolean>(
    () => !meta.settings.soundEnabled || isMuted(),
  );

  useEffect(() => {
    if (!onToggleSound) {
      const nextMuted = !meta.settings.soundEnabled;
      setLocalMuted(nextMuted);
      setMuted(nextMuted);
    }
  }, [meta.settings.soundEnabled, onToggleSound]);

  const soundMuted = onToggleSound ? !meta.settings.soundEnabled : localMuted;

  const handleToggleMute = () => {
    if (onToggleSound) {
      if (!meta.settings.soundEnabled) {
        unlockAudio();
      }
      onToggleSound();
      return;
    }
    const nextMuted = !localMuted;
    setMuted(nextMuted);
    setLocalMuted(nextMuted);
    if (!nextMuted) {
      unlockAudio();
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImportPuzzleFile(file);
    }
    event.target.value = '';
  };

  const themeInfo = THEME_LABELS[meta.settings.boardTheme] ?? THEME_LABELS.brown;
  const activeSetId = meta.settings.activePuzzleSetId;
  const musicOn = meta.settings.musicEnabled;

  return (
    <>
      <FairgroundBackdrop />
      <div className="cf-app">
        {/* Top Fairground Header */}
        <header className="cf-header">
          <div>
            <h1 className="cf-title">🎡 Chess Fair</h1>
            <p className="cf-subtitle">
              Twilight Tactical Midway — Pick the sharpest board before the bell!
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span
              className="cf-badge cf-badge-gold"
              aria-label={`Ticket balance: ${meta.tickets}`}
            >
              🎟️ {meta.tickets} Tickets
            </span>

            <span
              className="cf-badge cf-badge-sky"
              title="Active Board Theme"
            >
              {themeInfo.icon} {themeInfo.label}
            </span>

            {onToggleMusic && (
              <button
                type="button"
                className="cf-btn cf-btn-ghost cf-btn-sm"
                onClick={onToggleMusic}
                aria-pressed={musicOn}
                aria-label={musicOn ? 'Mute fairground music' : 'Play fairground music'}
              >
                {musicOn ? '🎵 Music On' : '🔇 Music Off'}
              </button>
            )}

            <button
              type="button"
              className="cf-btn cf-btn-ghost cf-btn-sm"
              onClick={handleToggleMute}
              aria-pressed={soundMuted}
              aria-label={soundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            >
              {soundMuted ? '🔇 Muted' : '🔊 SFX On'}
            </button>

            <button
              type="button"
              className="cf-btn cf-btn-primary cf-btn-sm"
              onClick={onOpenPrizeBooth}
            >
              🎁 Prize Booth
            </button>

            <button
              type="button"
              className="cf-btn cf-btn-sm"
              onClick={onOpenSettings}
            >
              ⚙️ Settings
            </button>
          </div>
        </header>

        {/* Short Fairground Introduction */}
        <section className="cf-intro-banner" aria-label="Welcome to Chess Fair">
          <div className="cf-intro-header">
            <div>
              <h2 className="cf-intro-title">
                🎪 Step Right Up to the Tactical Midway!
              </h2>
              <p className="cf-intro-lead">
                Welcome to <strong>Chess Fair</strong> — where carnival games aren&apos;t won by
                lucky aim, but by sharp chess vision. Every booth hands you four live boards and a
                ticking clock: find the biggest tactic to power your play!
              </p>
            </div>
            <button
              type="button"
              className="cf-btn cf-btn-ghost cf-btn-sm"
              onClick={() => setIntroExpanded((prev) => !prev)}
              aria-expanded={introExpanded}
            >
              {introExpanded ? 'Hide Guide ▲' : 'How to Play ▼'}
            </button>
          </div>

          {introExpanded && (
            <div className="cf-intro-steps">
              <div className="cf-intro-step">
                <span className="cf-intro-step-icon" aria-hidden="true">👀</span>
                <div>
                  <strong>1. Scan All 4 Boards</strong>
                  <span>
                    Some positions are quiet traps while others hide forks, wins, or forced mate.
                  </span>
                </div>
              </div>
              <div className="cf-intro-step">
                <span className="cf-intro-step-icon" aria-hidden="true">♞</span>
                <div>
                  <strong>2. Strike Before the Bell</strong>
                  <span>
                    Play one decisive move on your chosen board before the round timer expires.
                  </span>
                </div>
              </div>
              <div className="cf-intro-step">
                <span className="cf-intro-step-icon" aria-hidden="true">🎟️</span>
                <div>
                  <strong>3. Score &amp; Win Prizes</strong>
                  <span>
                    Bigger advantage gained means faster horses, cleaner swishes, higher bell hits,
                    and more tickets for the Prize Booth!
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

      {/* Midway Controls: Difficulty & Puzzle Sets */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 16,
        }}
      >
        {/* Difficulty Selector */}
        <div className="cf-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--cf-gold)' }}>
              ⏱️ Round Pace
            </h2>
            <span className="cf-badge">
              {DIFFICULTY_TIME_MS[meta.settings.difficulty] / 1000}s Timer
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {DIFFICULTY_OPTIONS.map((option) => {
              const active = meta.settings.difficulty === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`cf-btn cf-btn-sm ${active ? 'cf-btn-primary' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChangeDifficulty(option.id)}
                  style={{ flex: '1 1 90px', flexDirection: 'column', gap: 2 }}
                >
                  <span>{option.label}</span>
                  <span style={{ fontSize: '0.72rem', opacity: active ? 0.85 : 0.72 }}>
                    {option.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Puzzle Set Selector & JSON Import */}
        <div className="cf-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--cf-gold)' }}>
              🧩 Puzzle Deck
            </h2>
            <span className="cf-badge cf-badge-emerald">
              Active: {activeSetName}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <label
              htmlFor="cf-puzzle-set-select"
              style={{ fontSize: '0.84rem', color: 'var(--cf-text-muted)' }}
            >
              Deck:
            </label>
            <select
              id="cf-puzzle-set-select"
              value={activeSetId}
              onChange={(e) => onSelectPuzzleSet(e.target.value)}
              style={{
                flex: '1 1 180px',
                padding: '7px 10px',
                borderRadius: 'var(--cf-radius-sm)',
                background: 'var(--cf-bg-surface-elevated)',
                color: 'var(--cf-text)',
                border: '1px solid var(--cf-border)',
                fontFamily: 'inherit',
                fontSize: '0.88rem',
              }}
            >
              {builtInSets.length > 0 && (
                <optgroup label="Built-In Decks">
                  {builtInSets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.name} ({set.count} puzzles)
                    </option>
                  ))}
                </optgroup>
              )}
              {customSets.length > 0 && (
                <optgroup label="Custom Decks">
                  {customSets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.name} ({set.puzzles.length} puzzles)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <button
              type="button"
              className="cf-btn cf-btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              📤 Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              aria-label="Import puzzle set JSON file"
              style={{ display: 'none' }}
            />
          </div>

          {customSets.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {customSets.map((set) => {
                const isSelected = activeSetId === set.id;
                return (
                  <div
                    key={set.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 8px',
                      borderRadius: 'var(--cf-radius-sm)',
                      background: isSelected
                        ? 'rgba(6, 214, 160, 0.14)'
                        : 'rgba(255, 255, 255, 0.06)',
                      border: `1px solid ${
                        isSelected ? 'rgba(6, 214, 160, 0.4)' : 'rgba(255, 255, 255, 0.12)'
                      }`,
                      fontSize: '0.8rem',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPuzzleSet(set.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--cf-text)',
                        cursor: 'pointer',
                        padding: 0,
                        font: 'inherit',
                        fontWeight: isSelected ? 700 : 500,
                      }}
                    >
                      {set.name} ({set.puzzles.length})
                    </button>
                    <button
                      type="button"
                      className="cf-btn cf-btn-danger cf-btn-sm"
                      onClick={() => onDeleteCustomSet(set.id)}
                      aria-label={`Delete custom puzzle set ${set.name}`}
                      style={{ padding: '2px 6px', fontSize: '0.74rem' }}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {puzzleImportError && (
            <div
              role="alert"
              style={{
                marginTop: 10,
                padding: '8px 12px',
                borderRadius: 'var(--cf-radius-sm)',
                background: 'rgba(239, 71, 111, 0.18)',
                border: '1px solid rgba(239, 71, 111, 0.5)',
                color: '#ffb3c6',
                fontSize: '0.84rem',
              }}
            >
              ⚠️ {puzzleImportError}
            </div>
          )}
        </div>
      </section>

      {/* 4 Carnival Game Booths */}
      <section aria-label="Carnival Booths">
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            marginBottom: 10,
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--cf-gold)' }}>
            🎪 Midway Booths
          </h2>
          <span style={{ fontSize: '0.84rem', color: 'var(--cf-text-muted)' }}>
            Choose a booth to enter the 4-board arena
          </span>
        </div>

        <div className="cf-grid-cards">
          {games.map((game) => {
            const stats = meta.bestScores[game.id] ?? {
              bestScore: 0,
              gamesPlayed: 0,
              wins: 0,
            };

            return (
              <button
                key={game.id}
                type="button"
                className="cf-card cf-card-interactive"
                onClick={() => onSelectGame(game.id)}
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  color: 'inherit',
                  fontFamily: 'inherit',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12,
                  borderTop: `4px solid ${game.accentColor}`,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ fontSize: '2rem', lineHeight: 1 }} aria-hidden="true">
                      {game.icon}
                    </span>
                    <span
                      className="cf-badge"
                      style={{
                        borderColor: game.accentColor,
                        color: game.accentColor,
                      }}
                    >
                      {game.totalRounds} Rounds
                    </span>
                  </div>

                  <h3
                    style={{
                      margin: '0 0 4px',
                      fontSize: '1.12rem',
                      color: 'var(--cf-text)',
                    }}
                  >
                    {game.name}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.86rem',
                      color: 'var(--cf-text-muted)',
                    }}
                  >
                    {game.tagline}
                  </p>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingTop: 10,
                    borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                    fontSize: '0.82rem',
                  }}
                >
                  <span style={{ color: 'var(--cf-gold-bright)', fontWeight: 700 }}>
                    Best: {stats.bestScore}
                  </span>
                  <span style={{ color: 'var(--cf-text-muted)' }}>
                    Wins: {stats.wins} / {stats.gamesPlayed}
                  </span>
                  <span
                    style={{
                      color: game.accentColor,
                      fontWeight: 700,
                    }}
                  >
                    Play →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
      </div>
    </>
  );
};
