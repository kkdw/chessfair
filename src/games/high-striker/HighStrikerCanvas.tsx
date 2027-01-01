import React, { useEffect, useRef } from 'react';
import { playBellDing, playBlunderBuzz, playCapture, playMove } from '../../audio/sfx';
import type { MiniGameProps } from '../types';
import {
  BELL_HEIGHT_THRESHOLD,
  createInitialStrikerState,
  getRungForHeight,
  HIGH_STRIKER_META,
  stepHighStriker,
  STRIKER_RUNGS,
  summarizeHighStriker,
  type HighStrikerState,
  type StrikerRung,
} from './logic';

const ANIMATION_DURATION_MS = 2000;

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  life: number;
  maxLife: number;
}

function easeOutCubic(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

function easeOutQuad(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - (1 - x) * (1 - x);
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
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export const HighStrikerCanvas: React.FC<MiniGameProps> = ({
  roundIndex,
  totalRounds,
  phase,
  lastOutcome,
  history,
  onAnimationComplete,
  onFinishSummary,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const strikerStateRef = useRef<HighStrikerState>(createInitialStrikerState());
  const processedOutcomeRoundRef = useRef<number>(-1);
  const completedRoundRef = useRef<number>(-1);
  const summaryFiredRef = useRef<boolean>(false);
  const impactSfxRoundRef = useRef<number>(-1);
  const bellSfxRoundRef = useRef<number>(-1);

  const onAnimCompleteRef = useRef(onAnimationComplete);
  onAnimCompleteRef.current = onAnimationComplete;

  const onFinishSummaryRef = useRef(onFinishSummary);
  onFinishSummaryRef.current = onFinishSummary;

  const animStateRef = useRef<{
    active: boolean;
    targetHeight01: number;
    reachedRung: StrikerRung;
    timedOut: boolean;
    isBlunder: boolean;
    impactSpawned: boolean;
    confettiSpawned: boolean;
    sparks: SparkParticle[];
    confetti: ConfettiPiece[];
  }>({
    active: false,
    targetHeight01: 0,
    reachedRung: 'Pawn',
    timedOut: false,
    isBlunder: false,
    impactSpawned: false,
    confettiSpawned: false,
    sparks: [],
    confetti: [],
  });

  // Reset session state cleanly when returning to intro / new game
  useEffect(() => {
    if (phase === 'intro' || (phase === 'solving' && history.length === 0 && roundIndex === 0)) {
      strikerStateRef.current = createInitialStrikerState();
      processedOutcomeRoundRef.current = -1;
      completedRoundRef.current = -1;
      summaryFiredRef.current = false;
      impactSfxRoundRef.current = -1;
      bellSfxRoundRef.current = -1;
      animStateRef.current.active = false;
      animStateRef.current.targetHeight01 = 0;
      animStateRef.current.sparks = [];
      animStateRef.current.confetti = [];
    }
  }, [phase, history.length, roundIndex]);

  // Finished session summary single-fire guard
  useEffect(() => {
    if (phase === 'finished' && !summaryFiredRef.current) {
      summaryFiredRef.current = true;
      if (strikerStateRef.current.swings.length < history.length) {
        strikerStateRef.current = history.reduce(
          stepHighStriker,
          createInitialStrikerState(),
        );
      }
      const summary = summarizeHighStriker(strikerStateRef.current, history);
      onFinishSummaryRef.current(summary);
    }
  }, [phase, history]);

  // Main DPR canvas sizing + animation / render loop
  useEffect(() => {
    if (phase === 'animating') {
      if (lastOutcome && processedOutcomeRoundRef.current !== lastOutcome.roundIndex) {
        processedOutcomeRoundRef.current = lastOutcome.roundIndex;
        strikerStateRef.current = stepHighStriker(strikerStateRef.current, lastOutcome);
      }
    }

    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    if (phase === 'animating') {
      fallbackTimer = setTimeout(() => {
        if (completedRoundRef.current !== roundIndex) {
          completedRoundRef.current = roundIndex;
          onAnimCompleteRef.current();
        }
      }, ANIMATION_DURATION_MS);
    }

    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    if (!canvas || !ctx) {
      return () => {
        if (fallbackTimer !== null) {
          clearTimeout(fallbackTimer);
        }
      };
    }

    let cssWidth = 640;
    let cssHeight = 280;

    const resizeCanvas = () => {
      const parent = containerRef.current ?? canvas.parentElement;
      const rect = parent
        ? parent.getBoundingClientRect()
        : canvas.getBoundingClientRect();
      const nextW = Math.max(280, Math.floor(rect.width || 640));
      const nextH = Math.max(180, Math.floor(rect.height || 280));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      cssWidth = nextW;
      cssHeight = nextH;

      const targetPixelW = Math.floor(nextW * dpr);
      const targetPixelH = Math.floor(nextH * dpr);
      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();

    // Prepare animation state if entering animating phase
    if (phase === 'animating') {
      const swing = strikerStateRef.current.lastSwing;
      const targetH = swing ? swing.height01 : 0;
      animStateRef.current = {
        active: true,
        targetHeight01: targetH,
        reachedRung: swing ? swing.rung : getRungForHeight(targetH),
        timedOut: lastOutcome?.timedOut ?? false,
        isBlunder: lastOutcome?.grade === 'blunder',
        impactSpawned: false,
        confettiSpawned: false,
        sparks: [],
        confetti: [],
      };
    } else {
      animStateRef.current.active = false;
    }

    let rafId = 0;
    let startTime = performance.now();
    let prevTime = startTime;

    const spawnSparks = (cx: number, cy: number, strength01: number) => {
      const count = strength01 > 0.05 ? 24 : 8;
      const palette =
        strength01 >= BELL_HEIGHT_THRESHOLD
          ? ['#ffd166', '#ffe599', '#ff9f1c', '#ffffff']
          : strength01 > 0.05
            ? ['#ffd166', '#4cc9f0', '#06d6a0', '#f77f00']
            : ['#94a3b8', '#ef476f'];
      const sparks: SparkParticle[] = [];
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.1 + (i / count) * 0.8) + (Math.random() - 0.5) * 0.25;
        const speed = (65 + Math.random() * 145) * (0.5 + strength01 * 0.8);
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          color: palette[i % palette.length],
          size: 2.2 + Math.random() * 2.5,
        });
      }
      animStateRef.current.sparks = sparks;
    };

    const spawnConfetti = (bellX: number, bellY: number) => {
      const colors = ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#9d4edd', '#ffffff'];
      const pieces: ConfettiPiece[] = [];
      for (let i = 0; i < 48; i++) {
        const angle = (Math.PI * 2 * i) / 48 + (Math.random() - 0.5) * 0.2;
        const speed = 70 + Math.random() * 170;
        pieces.push({
          x: bellX + (Math.random() - 0.5) * 18,
          y: bellY + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 50,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 12,
          w: 6 + Math.random() * 4,
          h: 3.5 + Math.random() * 3,
          color: colors[i % colors.length],
          life: 0,
          maxLife: 1.1 + Math.random() * 0.6,
        });
      }
      animStateRef.current.confetti = pieces;
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const elapsedMs = now - startTime;
      const progress = phase === 'animating' ? Math.min(1, elapsedMs / ANIMATION_DURATION_MS) : 0;

      const w = cssWidth;
      const h = cssHeight;

      // Tower layout metrics
      const towerCenterX = w * 0.44;
      const towerWidth = Math.max(46, Math.min(68, w * 0.08));
      const baseTopY = h - 40;
      const bellY = 44;
      const railBottomY = baseTopY - 14;
      const railTopY = bellY + 22;
      const railHeight = Math.max(70, railBottomY - railTopY);

      const anvilX = towerCenterX - towerWidth * 0.95;
      const anvilY = baseTopY + 4;

      // Compute animation state variables
      const anim = animStateRef.current;
      let puckHeight01 = 0;
      let malletAngle = -0.58; // poised up-left
      let padCompression = 0;
      let shakeX = 0;
      let shakeY = 0;
      let bellOscillation = 0;
      let bellWaveAlpha = 0;

      if (phase === 'animating') {
        const t = progress;
        const targetH = anim.targetHeight01;

        if (t < 0.16) {
          // Wind-up and fast slam down
          const slamT = t / 0.16;
          if (slamT < 0.35) {
            malletAngle = -0.58 - 0.25 * (slamT / 0.35);
          } else {
            const downT = (slamT - 0.35) / 0.65;
            malletAngle = -0.83 + 1.05 * easeOutQuad(downT);
          }
          puckHeight01 = 0;
        } else {
          // Impact occurred at t = 0.16
          malletAngle = 0.22 - 0.12 * Math.min(1, (t - 0.16) / 0.25);

          if (!anim.impactSpawned) {
            anim.impactSpawned = true;
            spawnSparks(anvilX, anvilY - 8, targetH);

            if (impactSfxRoundRef.current !== roundIndex) {
              impactSfxRoundRef.current = roundIndex;
              if (anim.timedOut || anim.isBlunder || targetH <= 0.01) {
                playBlunderBuzz();
              } else if (targetH >= 0.56) {
                playCapture();
              } else {
                playMove();
              }
            }
          }

          // Pad squash right after impact
          if (t < 0.28) {
            padCompression = Math.sin(((t - 0.16) / 0.12) * Math.PI) * 5;
          }

          // Screen shake decaying after impact
          if (t < 0.42) {
            const shakeDecay = 1 - (t - 0.16) / 0.26;
            const amp = (2 + targetH * 7) * shakeDecay;
            shakeX = Math.sin(elapsedMs * 0.11) * amp;
            shakeY = Math.cos(elapsedMs * 0.14) * amp * 0.7;
          }

          // Puck launches up the rail (0.16 -> 0.62)
          if (t < 0.62) {
            const climbT = (t - 0.16) / 0.46;
            puckHeight01 = targetH * easeOutCubic(climbT);
          } else {
            // Settle slightly if didn't ring bell, else cling near top with bell bounce
            const settleT = Math.min(1, (t - 0.62) / 0.38);
            if (targetH >= BELL_HEIGHT_THRESHOLD) {
              puckHeight01 = Math.max(0.86, targetH - Math.sin(settleT * Math.PI) * 0.04);
            } else if (targetH > 0.04) {
              puckHeight01 = Math.max(0, targetH - settleT * 0.025);
            } else {
              puckHeight01 = 0;
            }
          }

          // Bell ring + confetti when puck hits bell zone
          if (targetH >= BELL_HEIGHT_THRESHOLD && t >= 0.56) {
            if (!anim.confettiSpawned) {
              anim.confettiSpawned = true;
              spawnConfetti(towerCenterX, bellY);
              if (bellSfxRoundRef.current !== roundIndex) {
                bellSfxRoundRef.current = roundIndex;
                playBellDing();
              }
            }
            const ringProgress = Math.min(1, (t - 0.56) / 0.44);
            bellOscillation = Math.sin(elapsedMs * 0.055) * (1 - ringProgress) * 0.24;
            bellWaveAlpha = Math.max(0, 1 - ringProgress);
          }
        }
      } else if (phase === 'solving') {
        // Subtle idle mallet breathe
        malletAngle = -0.58 + Math.sin(now * 0.003) * 0.05;
        puckHeight01 = 0;
      } else if (phase === 'finished') {
        puckHeight01 = strikerStateRef.current.bestHeight01;
      }

      // Clear & draw twilight carnival background
      ctx.save();
      ctx.clearRect(0, 0, w, h);

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#130b24');
      bgGrad.addColorStop(0.65, '#1e133b');
      bgGrad.addColorStop(1, '#2b1947');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Spotlight cones
      ctx.save();
      const spotLeft = ctx.createRadialGradient(towerCenterX, bellY, 10, towerCenterX, h * 0.55, h * 0.9);
      spotLeft.addColorStop(0, 'rgba(255, 209, 102, 0.16)');
      spotLeft.addColorStop(0.55, 'rgba(157, 78, 221, 0.08)');
      spotLeft.addColorStop(1, 'rgba(19, 11, 36, 0)');
      ctx.fillStyle = spotLeft;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Marquee top bunting / bulbs
      const bulbCount = Math.max(8, Math.floor(w / 38));
      for (let i = 0; i < bulbCount; i++) {
        const bx = ((i + 0.5) / bulbCount) * w;
        const by = 12 + Math.sin((i / bulbCount) * Math.PI * 2) * 3;
        const lit = (i + Math.floor(now / 260)) % 2 === 0;
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = lit ? '#ffd166' : 'rgba(255, 209, 102, 0.28)';
        ctx.fill();
      }

      // Apply screen shake for tower, mallet, and particles
      ctx.translate(shakeX, shakeY);

      // Stage floor
      ctx.fillStyle = '#180f2c';
      ctx.fillRect(0, baseTopY + 12, w, h - baseTopY);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, baseTopY + 12);
      ctx.lineTo(w, baseTopY + 12);
      ctx.stroke();

      // Tower wooden frame
      const towerLeft = towerCenterX - towerWidth / 2;
      const frameGrad = ctx.createLinearGradient(towerLeft, 0, towerLeft + towerWidth, 0);
      frameGrad.addColorStop(0, '#4a2511');
      frameGrad.addColorStop(0.5, '#6e3b1e');
      frameGrad.addColorStop(1, '#3d1d0c');
      ctx.fillStyle = frameGrad;
      drawRoundedRect(ctx, towerLeft, bellY + 8, towerWidth, baseTopY - bellY, 8);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner rail slot
      const railWidth = Math.max(12, towerWidth * 0.26);
      ctx.fillStyle = '#120a21';
      drawRoundedRect(
        ctx,
        towerCenterX - railWidth / 2,
        railTopY - 4,
        railWidth,
        railHeight + 10,
        4,
      );
      ctx.fill();

      // Glowing power bar inside rail up to puckHeight01
      const currentPuckY = railBottomY - puckHeight01 * railHeight;
      if (puckHeight01 > 0.005) {
        const barGrad = ctx.createLinearGradient(0, railBottomY, 0, railTopY);
        barGrad.addColorStop(0, '#4cc9f0');
        barGrad.addColorStop(0.5, '#06d6a0');
        barGrad.addColorStop(0.8, '#ef476f');
        barGrad.addColorStop(1, '#ffd166');
        ctx.fillStyle = barGrad;
        ctx.fillRect(
          towerCenterX - railWidth * 0.34,
          currentPuckY,
          railWidth * 0.68,
          railBottomY - currentPuckY,
        );
      }

      // Tower Rungs (Pawn -> GM BELL!)
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      for (const spec of STRIKER_RUNGS) {
        const rungY = railBottomY - spec.minHeight01 * railHeight;
        const isLit = puckHeight01 >= spec.minHeight01 - 0.005 && (phase !== 'solving' || puckHeight01 > 0);

        // Rung tick across tower
        ctx.strokeStyle = isLit ? spec.color : 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = isLit ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(towerLeft + 4, rungY);
        ctx.lineTo(towerLeft + towerWidth - 4, rungY);
        ctx.stroke();

        // Rung indicator bulb on right edge
        ctx.beginPath();
        ctx.arc(towerLeft + towerWidth + 10, rungY, isLit ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = isLit ? spec.color : 'rgba(255, 255, 255, 0.18)';
        ctx.fill();

        if (isLit) {
          ctx.save();
          ctx.shadowColor = spec.color;
          ctx.shadowBlur = 10;
          ctx.fill();
          ctx.restore();
        }

        // Rung label to the right of tower
        ctx.textAlign = 'left';
        ctx.fillStyle = isLit ? '#fff7d6' : 'rgba(191, 180, 220, 0.72)';
        ctx.font =
          spec.rung === 'GM BELL!'
            ? '800 12px Inter, system-ui, sans-serif'
            : '700 11px Inter, system-ui, sans-serif';
        ctx.fillText(spec.rung, towerLeft + towerWidth + 20, rungY);
      }

      // Brass Bell at top of tower
      ctx.save();
      ctx.translate(towerCenterX, bellY);
      ctx.rotate(bellOscillation);

      if (bellWaveAlpha > 0) {
        const waveR = 24 + (1 - bellWaveAlpha) * 46;
        ctx.beginPath();
        ctx.arc(0, 0, waveR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 209, 102, ${bellWaveAlpha * 0.85})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      const bellGrad = ctx.createRadialGradient(-5, -6, 3, 0, 0, 20);
      bellGrad.addColorStop(0, '#fff3b0');
      bellGrad.addColorStop(0.5, '#ffd166');
      bellGrad.addColorStop(1, '#b87a14');
      ctx.fillStyle = bellGrad;
      ctx.beginPath();
      ctx.arc(0, 2, 17, Math.PI, 0);
      ctx.lineTo(20, 12);
      ctx.lineTo(-20, 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6e4506';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Bell cap nut
      ctx.beginPath();
      ctx.arc(0, -15, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe599';
      ctx.fill();
      ctx.restore();

      // Rising Striker Puck
      ctx.save();
      const puckGrad = ctx.createRadialGradient(
        towerCenterX - 3,
        currentPuckY - 3,
        2,
        towerCenterX,
        currentPuckY,
        12,
      );
      puckGrad.addColorStop(0, '#ffffff');
      puckGrad.addColorStop(0.45, '#ef476f');
      puckGrad.addColorStop(1, '#800f2f');
      ctx.fillStyle = puckGrad;
      ctx.beginPath();
      ctx.arc(towerCenterX, currentPuckY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Anvil / Lever Pad
      ctx.save();
      ctx.fillStyle = '#334155';
      drawRoundedRect(ctx, anvilX - 24, anvilY, 54, 14, 4);
      ctx.fill();
      ctx.fillStyle = '#ef476f';
      drawRoundedRect(ctx, anvilX - 16, anvilY - 7 + padCompression, 34, 9, 4);
      ctx.fill();
      ctx.restore();

      // Wooden Mallet (pivots near anvil)
      ctx.save();
      ctx.translate(anvilX - 46, anvilY + 4);
      ctx.rotate(malletAngle);

      // Handle
      ctx.fillStyle = '#c68b59';
      drawRoundedRect(ctx, -4, -68, 8, 72, 3);
      ctx.fill();

      // Mallet barrel head
      const headGrad = ctx.createLinearGradient(-18, -82, 18, -56);
      headGrad.addColorStop(0, '#8d5524');
      headGrad.addColorStop(0.5, '#d49a6a');
      headGrad.addColorStop(1, '#5c3317');
      ctx.fillStyle = headGrad;
      drawRoundedRect(ctx, -18, -80, 36, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Update & draw impact sparks
      for (let i = anim.sparks.length - 1; i >= 0; i--) {
        const p = anim.sparks[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          anim.sparks.splice(i, 1);
          continue;
        }
        p.vy += 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Update & draw bell confetti
      for (let i = anim.confetti.length - 1; i >= 0; i--) {
        const c = anim.confetti[i];
        c.life += dt;
        if (c.life >= c.maxLife) {
          anim.confetti.splice(i, 1);
          continue;
        }
        c.vy += 175 * dt;
        c.vx *= 0.99;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rotation += c.vr * dt;
        const alpha = Math.min(1, (1 - c.life / c.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rotation);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      // Right-side Carnival Scoreboard Panel
      const state = strikerStateRef.current;
      const panelW = Math.min(205, Math.max(145, w * 0.28));
      const panelX = w - panelW - 14;
      const panelY = 26;
      const panelH = Math.min(144, h - 48);

      ctx.save();
      ctx.fillStyle = 'rgba(20, 12, 38, 0.84)';
      drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#ffd166';
      ctx.font = '800 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(HIGH_STRIKER_META.name.toUpperCase(), panelX + 12, panelY + 18);

      ctx.fillStyle = '#bfb4dc';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const displayRound = Math.min(roundIndex + 1, totalRounds);
      ctx.fillText(`Swing: ${displayRound} / ${totalRounds}`, panelX + 12, panelY + 40);

      ctx.fillStyle = '#f8f5ff';
      ctx.fillText(
        `Best: ${Math.round(state.bestHeight01 * 100)}% (${state.bestRung})`,
        panelX + 12,
        panelY + 60,
      );
      ctx.fillText(
        `Total Power: ${state.cumulativePower} / ${totalRounds * 100}`,
        panelX + 12,
        panelY + 80,
      );

      // Swing meter pips
      for (let s = 0; s < totalRounds; s++) {
        const pipX = panelX + 12 + s * 56;
        const pipY = panelY + 102;
        const swingRecord = state.swings[s];
        ctx.fillStyle = swingRecord
          ? swingRecord.rangBell
            ? 'rgba(255, 209, 102, 0.25)'
            : 'rgba(76, 201, 240, 0.18)'
          : 'rgba(255, 255, 255, 0.06)';
        drawRoundedRect(ctx, pipX, pipY, 50, 26, 6);
        ctx.fill();
        ctx.strokeStyle = swingRecord
          ? swingRecord.rangBell
            ? '#ffd166'
            : '#4cc9f0'
          : 'rgba(255, 255, 255, 0.14)';
        ctx.stroke();

        ctx.fillStyle = swingRecord ? '#f8f5ff' : '#8a7cae';
        ctx.font = '700 11px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          swingRecord ? `${swingRecord.powerScore}%` : `#${s + 1}`,
          pipX + 25,
          pipY + 13,
        );
      }
      ctx.restore();

      // Floating Outcome Callout during animating / finished
      if (phase === 'animating' && progress >= 0.42) {
        const calloutText = anim.timedOut
          ? 'TIME OUT! 0%'
          : anim.isBlunder
            ? 'BLUNDER! 0%'
            : anim.targetHeight01 >= BELL_HEIGHT_THRESHOLD
              ? `GM BELL! ${Math.round(anim.targetHeight01 * 100)}%`
              : `${anim.reachedRung.toUpperCase()}! ${Math.round(anim.targetHeight01 * 100)}%`;

        const badgeX = Math.max(16, towerCenterX - 180);
        const badgeY = Math.max(30, h * 0.22);
        ctx.save();
        ctx.fillStyle =
          anim.targetHeight01 >= BELL_HEIGHT_THRESHOLD
            ? 'rgba(255, 209, 102, 0.95)'
            : anim.timedOut || anim.isBlunder
              ? 'rgba(239, 71, 111, 0.92)'
              : 'rgba(36, 25, 66, 0.92)';
        drawRoundedRect(ctx, badgeX, badgeY, 134, 34, 17);
        ctx.fill();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle =
          anim.targetHeight01 >= BELL_HEIGHT_THRESHOLD ? '#160e29' : '#f8f5ff';
        ctx.font = '800 13px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(calloutText, badgeX + 67, badgeY + 17);
        ctx.restore();
      }

      ctx.restore();

      // Animation completion trigger (single-fire per roundIndex)
      if (phase === 'animating') {
        if (elapsedMs >= ANIMATION_DURATION_MS) {
          if (fallbackTimer !== null) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          if (completedRoundRef.current !== roundIndex) {
            completedRoundRef.current = roundIndex;
            onAnimCompleteRef.current();
          }
          return;
        }
        rafId = requestAnimationFrame(renderFrame);
      } else if (phase === 'solving') {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleResize = () => {
      resizeCanvas();
      if (phase === 'finished' || phase === 'intro') {
        renderFrame(performance.now());
      }
    };

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      observer.observe(containerRef.current ?? canvas);
    } else {
      window.addEventListener('resize', handleResize);
    }

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
      }
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, [phase, roundIndex, totalRounds, lastOutcome]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        minHeight: '200px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <canvas
        ref={canvasRef}
        className="cf-stage-canvas"
        aria-label="High Striker strength tower stage"
      />
    </div>
  );
};
