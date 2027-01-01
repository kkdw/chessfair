import React, { useEffect, useMemo, useRef } from 'react';
import type { MiniGameProps } from '../types';
import type { RoundOutcome } from '../../types/game';
import { playGallop } from '../../audio/sfx';
import {
  createInitialRaceState,
  stepHorseRace,
  summarizeHorseRace,
  type HorseRank,
  type HorseRaceState,
  type HorseRunner,
} from './logic';

const ANIMATION_DURATION_MS = 2000;

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function foldHistoryToState(outcomes: RoundOutcome[]): HorseRaceState {
  let state = createInitialRaceState();
  for (const outcome of outcomes) {
    state = stepHorseRace(state, outcome);
  }
  return state;
}

function derivePhaseStates(
  phase: MiniGameProps['phase'],
  lastOutcome: RoundOutcome | null,
  history: RoundOutcome[],
): { fromState: HorseRaceState; toState: HorseRaceState } {
  if (phase === 'animating' && lastOutcome) {
    const historyIncludesLast =
      history.length > 0 &&
      history[history.length - 1].roundIndex === lastOutcome.roundIndex;
    const baseHistory = historyIncludesLast ? history.slice(0, -1) : history;
    const fromState = foldHistoryToState(baseHistory);
    const toState = stepHorseRace(fromState, lastOutcome);
    return { fromState, toState };
  }

  const settled = foldHistoryToState(history);
  return { fromState: settled, toState: settled };
}

function formatOrdinalRank(rank: HorseRank): string {
  switch (rank) {
    case 1:
      return '1st';
    case 2:
      return '2nd';
    case 3:
      return '3rd';
    case 4:
      return '4th';
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawHorseSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  runner: HorseRunner,
  gallopPhase: number,
  isMoving: boolean,
  stumbled: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const bob = stumbled
    ? Math.sin(gallopPhase * 2) * 2
    : isMoving
      ? Math.sin(gallopPhase) * 3.5
      : Math.sin(gallopPhase * 0.4) * 0.8;
  const tilt = stumbled
    ? 0.24
    : isMoving
      ? Math.cos(gallopPhase) * 0.06
      : 0;

  // Ground shadow
  ctx.fillStyle = 'rgba(8, 5, 18, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 18, 22, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob);
  ctx.rotate(tilt);

  // Turbo glow aura
  if (runner.turboGallop && isMoving) {
    ctx.save();
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(255, 209, 102, 0.18)';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Animated legs
  const legSwingA = isMoving ? Math.sin(gallopPhase) * 10 : 2;
  const legSwingB = isMoving ? Math.sin(gallopPhase + Math.PI) * 10 : -2;
  const legSwingC = isMoving ? Math.sin(gallopPhase + 0.7) * 9 : -1;
  const legSwingD = isMoving ? Math.sin(gallopPhase + Math.PI + 0.7) * 9 : 1;

  ctx.strokeStyle = runner.isPlayer ? '#f6d887' : '#d8d0ec';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';

  // Back legs
  ctx.beginPath();
  ctx.moveTo(-12, 5);
  ctx.lineTo(-14 + legSwingA * 0.6, 16);
  ctx.moveTo(-9, 5);
  ctx.lineTo(-10 + legSwingB * 0.6, 16);
  // Front legs
  ctx.moveTo(10, 5);
  ctx.lineTo(12 + legSwingC * 0.65, 16);
  ctx.moveTo(13, 5);
  ctx.lineTo(15 + legSwingD * 0.65, 16);
  ctx.stroke();

  // Flowing tail
  ctx.strokeStyle = runner.color;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-17, -1);
  const tailWave = isMoving ? Math.sin(gallopPhase * 1.4) * 5 : 1;
  ctx.quadraticCurveTo(-26, -3 + tailWave, -30, 4 + tailWave * 0.6);
  ctx.stroke();

  // Horse torso
  ctx.fillStyle = runner.isPlayer ? '#fff0c2' : '#e6e0f5';
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Saddle blanket
  ctx.fillStyle = runner.color;
  drawRoundedRect(ctx, -8, -8, 13, 9, 3);
  ctx.fill();

  // Neck and head
  ctx.fillStyle = runner.isPlayer ? '#fff0c2' : '#e6e0f5';
  ctx.beginPath();
  ctx.moveTo(9, -3);
  ctx.lineTo(18, -16);
  ctx.lineTo(26, -12);
  ctx.lineTo(24, -7);
  ctx.lineTo(15, 3);
  ctx.closePath();
  ctx.fill();

  // Ears
  ctx.beginPath();
  ctx.moveTo(17, -15);
  ctx.lineTo(19, -21);
  ctx.lineTo(21, -15);
  ctx.closePath();
  ctx.fill();

  // Mane
  ctx.strokeStyle = runner.color;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(11, -5);
  ctx.lineTo(17, -15);
  ctx.stroke();

  // Jockey torso + helmet
  ctx.fillStyle = runner.jockeyColor;
  ctx.beginPath();
  ctx.ellipse(-1, -11, 5.5, 4.5, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = runner.color;
  ctx.beginPath();
  ctx.arc(3, -16, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Player star crest
  if (runner.isPlayer) {
    ctx.fillStyle = '#160e29';
    ctx.font = 'bold 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', -1.5, -3.5);
  }

  ctx.restore();
}

export const HorseRaceCanvas: React.FC<MiniGameProps> = ({
  roundIndex,
  totalRounds,
  phase,
  lastOutcome,
  history,
  onAnimationComplete,
  onFinishSummary,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 820,
    height: 250,
    dpr: 1,
  });

  const completedAnimRoundRef = useRef<number | null>(null);
  const finishedSummaryFiredRef = useRef<boolean>(false);
  const redrawStaticRef = useRef<(() => void) | null>(null);

  const onAnimationCompleteRef = useRef(onAnimationComplete);
  onAnimationCompleteRef.current = onAnimationComplete;

  const onFinishSummaryRef = useRef(onFinishSummary);
  onFinishSummaryRef.current = onFinishSummary;

  const { fromState, toState } = useMemo(
    () => derivePhaseStates(phase, lastOutcome, history),
    [phase, lastOutcome, history],
  );

  // Reset single-fire session guards if a new game begins in the same mounted instance
  useEffect(() => {
    if (phase === 'intro' || (phase === 'solving' && history.length === 0)) {
      completedAnimRoundRef.current = null;
      finishedSummaryFiredRef.current = false;
    }
  }, [phase, history.length]);

  // Single-fire summary emission when entering 'finished'
  useEffect(() => {
    if (phase !== 'finished') return;
    if (finishedSummaryFiredRef.current) return;
    finishedSummaryFiredRef.current = true;
    const summary = summarizeHorseRace(toState, history);
    onFinishSummaryRef.current(summary);
  }, [phase, toState, history]);

  // Responsive DPR canvas sizing
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width || 820));
      const height = Math.max(190, Math.floor(rect.height || 240));
      const dpr =
        typeof window !== 'undefined'
          ? Math.min(2, window.devicePixelRatio || 1)
          : 1;

      sizeRef.current = { width, height, dpr };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      redrawStaticRef.current?.();
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateSize());
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Main render + animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;

    let rafId = 0;
    let timeoutId: number | null = null;
    let cancelled = false;

    const dustParticles: DustParticle[] = [];
    const confettiPieces: ConfettiPiece[] = [];
    const animStartMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (phase === 'animating') {
      if (!toState.lastPlayerStumbled) {
        playGallop();
      }
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        if (completedAnimRoundRef.current !== roundIndex) {
          completedAnimRoundRef.current = roundIndex;
          onAnimationCompleteRef.current();
        }
      }, ANIMATION_DURATION_MS);
    }

    if (phase === 'finished') {
      const colors = ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#fff0c2'];
      for (let i = 0; i < 42; i++) {
        confettiPieces.push({
          x: ((i * 73) % 100) / 100,
          y: ((i * 29) % 60) / 100 - 0.1,
          vx: (((i % 7) - 3) * 0.04) / 60,
          vy: (0.14 + (i % 5) * 0.04) / 60,
          size: 4 + (i % 4) * 1.5,
          rotation: i * 0.6,
          vRot: ((i % 2 === 0 ? 1 : -1) * 0.08),
          color: colors[i % colors.length],
        });
      }
    }

    const renderFrame = (nowMs: number) => {
      if (cancelled) return;

      const elapsed = Math.max(0, nowMs - animStartMs);
      const rawT =
        phase === 'animating' ? Math.min(1, elapsed / ANIMATION_DURATION_MS) : 1;
      const easedT = phase === 'animating' ? easeOutCubic(rawT) : 1;

      if (ctx) {
        const { width, height, dpr } = sizeRef.current;
        ctx.save();
        ctx.scale(dpr, dpr);

        // 1. Twilight sky backdrop
        const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
        skyGrad.addColorStop(0, '#130b24');
        skyGrad.addColorStop(0.32, '#221540');
        skyGrad.addColorStop(1, '#1a1130');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, height);

        const topBarH = 40;
        const trackTop = topBarH + 10;
        const trackBottom = height - 16;
        const trackH = Math.max(120, trackBottom - trackTop);
        const laneH = trackH / 4;
        const startX = 76;
        const finishX = width - 78;
        const trackSpan = Math.max(140, finishX - startX);

        // Carnival string lights along top rail
        const bulbCount = Math.max(10, Math.floor(width / 44));
        const bulbColors = ['#ffd166', '#ef476f', '#4cc9f0', '#06d6a0'];
        ctx.strokeStyle = 'rgba(255, 214, 102, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, topBarH + 2);
        ctx.lineTo(width, topBarH + 2);
        ctx.stroke();

        for (let i = 0; i <= bulbCount; i++) {
          const bx = (i / bulbCount) * width;
          const twinkle =
            0.6 + 0.4 * Math.sin(nowMs * 0.005 + i * 1.3);
          ctx.fillStyle = bulbColors[i % bulbColors.length];
          ctx.globalAlpha = twinkle;
          ctx.beginPath();
          ctx.arc(bx, topBarH + 4, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 2. Racetrack 4 lanes
        for (let lane = 0; lane < 4; lane++) {
          const ly = trackTop + lane * laneH;
          ctx.fillStyle =
            lane % 2 === 0
              ? 'rgba(54, 37, 89, 0.78)'
              : 'rgba(42, 28, 72, 0.85)';
          ctx.fillRect(14, ly, width - 28, laneH);

          // Highlight player lane
          if (lane === 0) {
            ctx.fillStyle = 'rgba(255, 209, 102, 0.08)';
            ctx.fillRect(14, ly, width - 28, laneH);
          }

          // Lane divider
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.setLineDash([8, 8]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(14, ly + laneH);
          ctx.lineTo(width - 14, ly + laneH);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Furlong markers (25%, 50%, 75%)
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        for (const frac of [0.25, 0.5, 0.75]) {
          const mx = startX + trackSpan * frac;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(mx, trackTop);
          ctx.lineTo(mx, trackBottom);
          ctx.stroke();

          ctx.fillStyle = 'rgba(191, 180, 220, 0.55)';
          ctx.fillText(`${Math.round(frac * 100)}%`, mx, trackBottom + 11);
        }

        // Starting gate line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startX, trackTop);
        ctx.lineTo(startX, trackBottom);
        ctx.stroke();

        // Checkered finish line + carnival flag
        const checkSize = 7;
        const rows = Math.ceil(trackH / checkSize);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 2; c++) {
            ctx.fillStyle =
              (r + c) % 2 === 0
                ? 'rgba(255, 255, 255, 0.88)'
                : 'rgba(22, 14, 41, 0.9)';
            ctx.fillRect(
              finishX + c * checkSize,
              trackTop + r * checkSize,
              checkSize,
              Math.min(checkSize, trackBottom - (trackTop + r * checkSize)),
            );
          }
        }

        // Finish flag pole & waving pennant
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(finishX + 7, trackTop - 16);
        ctx.lineTo(finishX + 7, trackTop + 4);
        ctx.stroke();

        const flagWave = Math.sin(nowMs * 0.008) * 2.5;
        ctx.fillStyle = '#ef476f';
        ctx.beginPath();
        ctx.moveTo(finishX + 8, trackTop - 16);
        ctx.lineTo(finishX + 34, trackTop - 11 + flagWave);
        ctx.lineTo(finishX + 8, trackTop - 5);
        ctx.closePath();
        ctx.fill();

        // 3. Interpolated runner positions & particles
        const interpolatedRunners: Array<{
          runner: HorseRunner;
          progress: number;
          x: number;
          y: number;
          isMoving: boolean;
        }> = toState.runners.map((toRunner) => {
          const fromRunner =
            fromState.runners.find((r) => r.id === toRunner.id) ?? toRunner;
          const progress =
            fromRunner.progress01 +
            (toRunner.progress01 - fromRunner.progress01) * easedT;
          const x = startX + trackSpan * Math.min(1.03, progress);
          const y = trackTop + toRunner.lane * laneH + laneH * 0.56;
          const isMoving =
            phase === 'animating' &&
            rawT < 0.98 &&
            toRunner.lastStride > 0.001;

          return {
            runner: toRunner,
            progress,
            x,
            y,
            isMoving,
          };
        });

        // Spawn dust / gold trail particles during animating
        if (phase === 'animating' && rawT < 0.95) {
          for (const item of interpolatedRunners) {
            if (item.runner.turboGallop && item.isMoving) {
              for (let k = 0; k < 2; k++) {
                dustParticles.push({
                  x: item.x - 18 + (Math.random() - 0.5) * 6,
                  y: item.y + 8 + (Math.random() - 0.5) * 8,
                  vx: -1.6 - Math.random() * 1.4,
                  vy: (Math.random() - 0.5) * 0.8,
                  radius: 2.2 + Math.random() * 2.5,
                  alpha: 0.95,
                  color: Math.random() > 0.35 ? '#ffd166' : '#fff3b0',
                });
              }
            } else if (item.runner.isPlayer && item.runner.stumbled && rawT < 0.45) {
              dustParticles.push({
                x: item.x + (Math.random() - 0.5) * 14,
                y: item.y + 10,
                vx: (Math.random() - 0.5) * 1.2,
                vy: -0.6 - Math.random() * 0.8,
                radius: 3 + Math.random() * 2.5,
                alpha: 0.65,
                color: '#ff8fa3',
              });
            }
          }
        }

        // Update & draw dust particles
        for (let i = dustParticles.length - 1; i >= 0; i--) {
          const p = dustParticles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.alpha -= 0.032;
          if (p.alpha <= 0) {
            dustParticles.splice(i, 1);
            continue;
          }
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Draw lane tags & horses
        const horseScale = Math.max(0.68, Math.min(1.02, laneH / 44));
        for (const item of interpolatedRunners) {
          const ly = trackTop + item.runner.lane * laneH;

          // Lane label on left
          ctx.fillStyle = item.runner.isPlayer ? '#ffd166' : '#bfb4dc';
          ctx.font = item.runner.isPlayer
            ? 'bold 11px system-ui, sans-serif'
            : '600 10px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            item.runner.name,
            18,
            ly + laneH * 0.5,
          );

          const gallopPhase = item.isMoving
            ? nowMs * (item.runner.turboGallop ? 0.028 : 0.019) +
              item.runner.lane
            : nowMs * 0.004 + item.runner.lane;

          drawHorseSilhouette(
            ctx,
            item.x,
            item.y,
            horseScale,
            item.runner,
            gallopPhase,
            item.isMoving,
            phase === 'animating' && item.runner.stumbled && rawT < 0.7,
          );
        }

        // 4. Top HUD bar: Title, Round counter, Live Rank Badge, Distance-to-finish flag
        const playerRunner =
          interpolatedRunners.find((r) => r.runner.isPlayer) ??
          interpolatedRunners[0];
        const remainingPct = Math.max(
          0,
          Math.round((1 - Math.min(1, playerRunner.progress)) * 100),
        );

        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 15px "Trebuchet MS", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('🐎 DERBY DOWNS', 16, 20);

        // Round pill
        const displayRound = Math.min(
          totalRounds,
          phase === 'finished' ? totalRounds : roundIndex + 1,
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        drawRoundedRect(ctx, 160, 8, 92, 24, 12);
        ctx.fill();
        ctx.fillStyle = '#f8f5ff';
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`Furlong ${displayRound}/${totalRounds}`, 206, 20);

        // Live rank badge
        const rankColor =
          toState.playerRank === 1
            ? '#06d6a0'
            : toState.playerRank === 2
              ? '#ffd166'
              : toState.playerRank === 3
                ? '#4cc9f0'
                : '#ef476f';
        ctx.fillStyle = 'rgba(22, 14, 41, 0.85)';
        ctx.strokeStyle = rankColor;
        ctx.lineWidth = 1.5;
        drawRoundedRect(ctx, width - 255, 8, 108, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = rankColor;
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `Rank: ${formatOrdinalRank(toState.playerRank)}`,
          width - 201,
          20,
        );

        // Distance-to-finish flag badge
        ctx.fillStyle = 'rgba(255, 209, 102, 0.14)';
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
        drawRoundedRect(ctx, width - 138, 8, 124, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffe599';
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillText(
          remainingPct === 0 ? '🏁 FINISH!' : `🏁 ${remainingPct}% left`,
          width - 76,
          20,
        );

        // 5. Mid-race callout banner during animation
        if (phase === 'animating' && rawT < 0.88) {
          let calloutText = '';
          let calloutColor = '#ffd166';
          if (toState.lastPlayerStumbled) {
            calloutText = 'STUMBLE! Pawn Star lost footing!';
            calloutColor = '#ef476f';
          } else if (toState.lastPlayerTurbo) {
            calloutText = '⚡ TURBO GALLOP! Blazing burst!';
            calloutColor = '#ffd166';
          } else if (toState.lastPlayerStride >= 0.14) {
            calloutText = 'STRONG STRIDE!';
            calloutColor = '#06d6a0';
          } else {
            calloutText = 'STEADY TROT';
            calloutColor = '#4cc9f0';
          }

          ctx.save();
          ctx.globalAlpha = rawT < 0.15 ? rawT / 0.15 : 1 - (rawT - 0.15) * 0.4;
          ctx.fillStyle = 'rgba(17, 11, 31, 0.84)';
          ctx.strokeStyle = calloutColor;
          ctx.lineWidth = 1.5;
          const bannerW = 290;
          const bannerX = (width - bannerW) / 2;
          drawRoundedRect(ctx, bannerX, topBarH + 10, bannerW, 26, 13);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = calloutColor;
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(calloutText, width / 2, topBarH + 23);
          ctx.restore();
        }

        // 6. Photo-finish celebration overlay when finished
        if (phase === 'finished') {
          for (const piece of confettiPieces) {
            piece.x = (piece.x + piece.vx + 1) % 1;
            piece.y += piece.vy;
            if (piece.y > 1.05) piece.y = -0.05;
            piece.rotation += piece.vRot;

            ctx.save();
            ctx.translate(piece.x * width, piece.y * height);
            ctx.rotate(piece.rotation);
            ctx.fillStyle = piece.color;
            ctx.fillRect(
              -piece.size / 2,
              -piece.size / 4,
              piece.size,
              piece.size / 2,
            );
            ctx.restore();
          }

          const bannerText =
            toState.playerRank === 1
              ? '📸 PHOTO FINISH — PAWN STAR WINS! 🏆'
              : `📸 PHOTO FINISH — ${formatOrdinalRank(toState.playerRank).toUpperCase()} PLACE!`;
          ctx.fillStyle = 'rgba(17, 11, 31, 0.88)';
          ctx.strokeStyle = toState.playerRank === 1 ? '#ffd166' : '#4cc9f0';
          ctx.lineWidth = 2;
          const bw = Math.min(width - 40, 360);
          drawRoundedRect(ctx, (width - bw) / 2, height / 2 - 20, bw, 40, 14);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = toState.playerRank === 1 ? '#ffd166' : '#f8f5ff';
          ctx.font = 'bold 14px "Trebuchet MS", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(bannerText, width / 2, height / 2);
        }

        ctx.restore();
      }

      if (phase === 'animating' && rawT >= 1) {
        if (completedAnimRoundRef.current !== roundIndex) {
          completedAnimRoundRef.current = roundIndex;
          onAnimationCompleteRef.current();
        }
        return;
      }

      if (
        (phase === 'animating' || phase === 'finished') &&
        typeof requestAnimationFrame !== 'undefined'
      ) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    redrawStaticRef.current = () => {
      if (!cancelled && (phase === 'intro' || phase === 'solving')) {
        const now =
          typeof performance !== 'undefined' ? performance.now() : Date.now();
        renderFrame(now);
      }
    };

    if (typeof requestAnimationFrame !== 'undefined') {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      renderFrame(animStartMs);
    }

    return () => {
      cancelled = true;
      redrawStaticRef.current = null;
      if (rafId && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, [phase, roundIndex, totalRounds, fromState, toState]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', minHeight: 200 }}
      aria-label="Derby Downs Horse Race Stage"
    >
      <canvas ref={canvasRef} className="cf-stage-canvas" />
    </div>
  );
};
