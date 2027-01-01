import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  setFairMusicDucked,
  startFairMusic,
  stopFairMusic,
} from './audio/fairMusic';
import { playTicketChime, setMuted, unlockAudio } from './audio/sfx';
import { GameSessionRunner } from './components/GameSessionRunner';
import {
  deleteCustomPuzzleSet,
  getCustomPuzzleSets,
  loadBuiltInIndex,
  resolveActivePuzzleSet,
  saveCustomPuzzleSet,
  validatePuzzleSetJsonText,
} from './core/puzzleLoader';
import { getMiniGameMeta, MINI_GAMES } from './games/registry';
import type { MiniGameId, MiniGameSummary } from './games/types';
import { FairgroundHub } from './hub/FairgroundHub';
import { PrizeBoothModal } from './hub/PrizeBoothModal';
import { SettingsModal } from './hub/SettingsModal';
import {
  loadMeta,
  recordGameResult,
  resetMeta,
  unlockPrize,
  updateSettings,
  type PlayerMetaState,
  type PlayerSettings,
} from './meta/metaStore';
import type { BoardThemeId, DifficultyPreset } from './types/game';
import type { BuiltInPuzzleIndexEntry, PuzzleSetV1 } from './types/puzzle';

export const App: React.FC = () => {
  const [meta, setMeta] = useState<PlayerMetaState>(() => loadMeta());
  const [activeGameId, setActiveGameId] = useState<MiniGameId | null>(null);
  const [prizeBoothOpen, setPrizeBoothOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const [builtInSets, setBuiltInSets] = useState<BuiltInPuzzleIndexEntry[]>([]);
  const [customSets, setCustomSets] = useState<PuzzleSetV1[]>(() =>
    getCustomPuzzleSets(),
  );
  const [activePuzzleSet, setActivePuzzleSet] = useState<PuzzleSetV1 | null>(null);
  const [puzzleLoading, setPuzzleLoading] = useState<boolean>(true);
  const [puzzleLoadError, setPuzzleLoadError] = useState<string | null>(null);
  const [puzzleImportError, setPuzzleImportError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const audioUnlockedRef = useRef<boolean>(false);
  const musicEnabledRef = useRef<boolean>(meta.settings.musicEnabled);
  musicEnabledRef.current = meta.settings.musicEnabled;

  // Keep sfx mute flag synced with persisted settings
  useEffect(() => {
    setMuted(!meta.settings.soundEnabled);
  }, [meta.settings.soundEnabled]);

  // Keep fairground carousel music synced with settings (starts after first user gesture)
  useEffect(() => {
    if (!meta.settings.musicEnabled) {
      stopFairMusic();
      return;
    }
    if (audioUnlockedRef.current) {
      startFairMusic();
    }
  }, [meta.settings.musicEnabled]);

  // Softly duck background music while inside a timed mini-game booth
  useEffect(() => {
    setFairMusicDucked(activeGameId !== null);
  }, [activeGameId]);

  // Clean up background music when App unmounts
  useEffect(() => {
    return () => {
      stopFairMusic();
    };
  }, []);

  // Unlock Web Audio API on first user pointer or keyboard interaction
  useEffect(() => {
    const handleFirstInteraction = () => {
      audioUnlockedRef.current = true;
      unlockAudio();
      if (musicEnabledRef.current) {
        startFairMusic();
      }
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, []);

  // Load built-in puzzle index once (or on retry)
  useEffect(() => {
    let cancelled = false;
    loadBuiltInIndex()
      .then((entries) => {
        if (!cancelled) {
          setBuiltInSets(entries);
        }
      })
      .catch(() => {
        // Active puzzle loader handles fallback/error reporting below
      });
    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  // Resolve currently active puzzle set whenever activePuzzleSetId changes
  useEffect(() => {
    let cancelled = false;
    setPuzzleLoading(true);
    setPuzzleLoadError(null);

    resolveActivePuzzleSet(meta.settings.activePuzzleSetId)
      .then((resolved) => {
        if (cancelled) return;
        setActivePuzzleSet(resolved);
        setPuzzleLoading(false);
        setPuzzleLoadError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setPuzzleLoading(false);
        setPuzzleLoadError(message);
      });

    return () => {
      cancelled = true;
    };
  }, [meta.settings.activePuzzleSetId, reloadNonce]);

  const activeSetName = useMemo(() => {
    if (activePuzzleSet) {
      return activePuzzleSet.name;
    }
    const builtInMatch = builtInSets.find(
      (entry) => entry.id === meta.settings.activePuzzleSetId,
    );
    if (builtInMatch) return builtInMatch.name;
    const customMatch = customSets.find(
      (entry) => entry.id === meta.settings.activePuzzleSetId,
    );
    if (customMatch) return customMatch.name;
    return puzzleLoading ? 'Loading deck...' : meta.settings.activePuzzleSetId;
  }, [
    activePuzzleSet,
    builtInSets,
    customSets,
    meta.settings.activePuzzleSetId,
    puzzleLoading,
  ]);

  const handleSelectGame = useCallback(
    (gameId: MiniGameId) => {
      unlockAudio();
      if (!activePuzzleSet) {
        setPuzzleImportError(
          puzzleLoadError
            ? `Cannot enter booth yet: ${puzzleLoadError}`
            : 'Puzzle deck is still loading — please wait a moment.',
        );
        return;
      }
      setPuzzleImportError(null);
      setActiveGameId(gameId);
    },
    [activePuzzleSet, puzzleLoadError],
  );

  const handleExitToHub = useCallback(() => {
    setActiveGameId(null);
  }, []);

  const handleSessionComplete = useCallback(
    (gameId: MiniGameId, summary: MiniGameSummary) => {
      setMeta(recordGameResult(gameId, summary));
    },
    [],
  );

  const handleChangeDifficulty = useCallback((difficulty: DifficultyPreset) => {
    setMeta(updateSettings({ difficulty }));
  }, []);

  const handleSelectPuzzleSet = useCallback((setId: string) => {
    setPuzzleImportError(null);
    setMeta(updateSettings({ activePuzzleSetId: setId }));
  }, []);

  const handleImportPuzzleFile = useCallback(async (file: File) => {
    setPuzzleImportError(null);
    try {
      const text = await file.text();
      const validation = validatePuzzleSetJsonText(text);
      if (!validation.ok) {
        const summary = validation.errors.slice(0, 3).join('; ');
        const extraCount = validation.errors.length - 3;
        setPuzzleImportError(
          extraCount > 0 ? `${summary} (+${extraCount} more issues)` : summary,
        );
        return;
      }

      const nextCustomSets = saveCustomPuzzleSet(validation.puzzleSet);
      setCustomSets(nextCustomSets);
      setActivePuzzleSet(validation.puzzleSet);
      setMeta(updateSettings({ activePuzzleSetId: validation.puzzleSet.id }));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setPuzzleImportError(`Failed to read puzzle file: ${message}`);
    }
  }, []);

  const handleDeleteCustomSet = useCallback(
    (setId: string) => {
      const nextCustomSets = deleteCustomPuzzleSet(setId);
      setCustomSets(nextCustomSets);
      setPuzzleImportError(null);
      if (meta.settings.activePuzzleSetId === setId) {
        setMeta(updateSettings({ activePuzzleSetId: 'starter-fairground' }));
      }
    },
    [meta.settings.activePuzzleSetId],
  );

  const handleUnlockPrize = useCallback((prizeId: string) => {
    const result = unlockPrize(prizeId);
    setMeta(result.state);
    if (result.success) {
      playTicketChime();
    }
  }, []);

  const handleSelectBoardTheme = useCallback((themeId: BoardThemeId) => {
    setMeta(updateSettings({ boardTheme: themeId }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    setMeta(updateSettings(patch));
  }, []);

  const handleToggleSound = useCallback(() => {
    const nextSoundEnabled = !meta.settings.soundEnabled;
    setMuted(!nextSoundEnabled);
    if (nextSoundEnabled) {
      audioUnlockedRef.current = true;
      unlockAudio();
    }
    setMeta(updateSettings({ soundEnabled: nextSoundEnabled }));
  }, [meta.settings.soundEnabled]);

  const handleToggleMusic = useCallback(() => {
    const nextMusicEnabled = !meta.settings.musicEnabled;
    audioUnlockedRef.current = true;
    unlockAudio();
    if (nextMusicEnabled) {
      startFairMusic();
    } else {
      stopFairMusic();
    }
    setMeta(updateSettings({ musicEnabled: nextMusicEnabled }));
  }, [meta.settings.musicEnabled]);

  const handleResetProgress = useCallback(() => {
    const fresh = resetMeta();
    setMeta(fresh);
    setPuzzleImportError(null);
  }, []);

  if (activeGameId !== null && activePuzzleSet !== null) {
    const gameMeta = getMiniGameMeta(activeGameId);
    return (
      <GameSessionRunner
        gameMeta={gameMeta}
        puzzleSet={activePuzzleSet}
        difficulty={meta.settings.difficulty}
        autoQueen={meta.settings.autoQueen}
        boardTheme={meta.settings.boardTheme}
        onExitToHub={handleExitToHub}
        onSessionComplete={handleSessionComplete}
      />
    );
  }

  return (
    <>
      {(puzzleLoading || puzzleLoadError) && (
        <div
          className="cf-app"
          style={{ flex: '0 0 auto', paddingBottom: 0 }}
        >
          {puzzleLoading && !activePuzzleSet && (
            <div
              role="status"
              className="cf-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 14px',
                borderColor: 'rgba(76, 201, 240, 0.45)',
              }}
            >
              <span>🧩 Loading fairground puzzle deck...</span>
            </div>
          )}

          {puzzleLoadError && (
            <div
              role="alert"
              className="cf-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                padding: '10px 14px',
                background: 'rgba(239, 71, 111, 0.16)',
                borderColor: 'rgba(239, 71, 111, 0.5)',
              }}
            >
              <span>⚠️ Could not load puzzle pack: {puzzleLoadError}</span>
              <button
                type="button"
                className="cf-btn cf-btn-sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      <FairgroundHub
        meta={meta}
        games={MINI_GAMES}
        builtInSets={builtInSets}
        customSets={customSets}
        activeSetName={activeSetName}
        puzzleImportError={puzzleImportError}
        onSelectGame={handleSelectGame}
        onOpenPrizeBooth={() => setPrizeBoothOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleSound={handleToggleSound}
        onToggleMusic={handleToggleMusic}
        onChangeDifficulty={handleChangeDifficulty}
        onSelectPuzzleSet={handleSelectPuzzleSet}
        onImportPuzzleFile={handleImportPuzzleFile}
        onDeleteCustomSet={handleDeleteCustomSet}
      />

      <PrizeBoothModal
        isOpen={prizeBoothOpen}
        meta={meta}
        onClose={() => setPrizeBoothOpen(false)}
        onUnlockPrize={handleUnlockPrize}
        onSelectBoardTheme={handleSelectBoardTheme}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={meta.settings}
        unlockedThemes={meta.unlockedThemes}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onResetProgress={handleResetProgress}
      />
    </>
  );
};

export default App;
