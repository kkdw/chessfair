import React, { useEffect, useMemo, useRef } from 'react';
import { playCorkPop } from '../../audio/sfx';
import type { RoundOutcome } from '../../types/game';
import type { MiniGameProps } from '../types';
import {
  createInitialGalleryState,
  SHOOTING_GALLERY_META,
  stepGallery,
  summarizeGallery,
  type GalleryShotResult,
  type GalleryState,
  type GalleryTargetTier,
} from './logic';

const ANIMATION_DURATION_MS = 2000;
const FIRE_AT_PROGRESS = 0.25;

interface RowConfig {
  tier: Exclude<GalleryTargetTier, 'miss'>;
  yRatio: number;
  speedPxPerSec: number;
  direction: 1 | -1;
  targetCount: number;
  scale: number;
  label: string;
  basePts: number;
}

const ROW_CONFIGS: RowConfig[] = [
  {
    tier: 'queen',
    yRatio: 0.30,
    speedPxPerSec: 34,
    direction: -1,
    targetCount: 5,
    scale: 0.84,
    label: 'Queen',
    basePts: 500,
  },
  {
    tier: 'knight',
    yRatio: 0.50,
    speedPxPerSec: 54,
    direction: 1,
    targetCount: 5,
    scale: 0.96,
    label: 'Knight',
    basePts: 250,
  },
  {
    tier: 'duck',
    yRatio: 0.70,
    speedPxPerSec: 76,
    direction: -1,
    targetCount: 6,
    scale: 1.05,
    label: 'Duck',
    basePts: 100,
  },
];

interface SparkParticle {
  vx: number;
  vy: number;
  size: number;
  color: string;
  angle: number;
}

interface ActiveShotAnim {
  roundIndex: number;
  startPerfMs: number;
  shot: GalleryShotResult;
  targetRowIndex: number; // -1 for miss
  targetSlotIndex: number;
  missXRatio: number;
  missYRatio: number;
  sparks: SparkParticle[];
  smokeSeeds: { dx: number; dy: number; r: number }[];
}

function createSparksForTier(tier: GalleryTargetTier): SparkParticle[] {
  const palette =
    tier === 'queen'
      ? ['#ffd166', '#ffe599', '#ff9f1c', '#ffffff']
      : tier === 'knight'
        ? ['#e2e8f0', '#4cc9f0', '#94a3b8', '#ffffff']
        : tier === 'duck'
          ? ['#f77f00', '#ffd166', '#06d6a0', '#ff6b6b']
          : ['#a47148', '#d4a373', '#8c5a3c'];

  const count = tier === 'miss' ? 10 : 18;
  const sparks: SparkParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.14;
    const speed = 55 + ((i * 37) % 95);
    sparks.push({
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 25,
      size: 2.5 + (i % 3) * 1.4,
      color: palette[i % palette.length],
      angle,
    });
  }
  return sparks;
}

function createSmokeSeeds(): { dx: number; dy: number; r: number }[] {
  return [
    { dx: -14, dy: -8, r: 9 },
    { dx: 10, dy: -12, r: 11 },
    { dx: -4, dy: -20, r: 13 },
    { dx: 18, dy: -4, r: 8 },
    { dx: -18, dy: 4, r: 7 },
    { dx: 4, dy: -28, r: 10 },
  ];
}

function getRowTargetX(
  row: RowConfig,
  slotIndex: number,
  elapsedSec: number,
  stageWidth: number,
): number {
  const pad = 70;
  const span = stageWidth + pad * 2;
  const spacing = span / row.targetCount;
  const raw =
    (slotIndex * spacing + row.direction * elapsedSec * row.speedPxPerSec) % span;
  const wrapped = ((raw % span) + span) % span;
  return wrapped - pad;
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

function drawDuckTarget(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  flipFactor: number,
  facingRight: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facingRight ? scale : -scale, scale * flipFactor);

  // Brass peg stand
  ctx.fillStyle = '#9c6b30';
  ctx.fillRect(-3, 2, 6, 14);

  // Duck body
  ctx.fillStyle = '#c86d28';
  ctx.strokeStyle = '#3c1e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -8, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Teal wing accent
  ctx.fillStyle = '#1b8a78';
  ctx.beginPath();
  ctx.ellipse(-4, -8, 11, 6, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Neck & head
  ctx.fillStyle = '#259b84';
  ctx.beginPath();
  ctx.arc(15, -22, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Beak
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(22, -23);
  ctx.lineTo(32, -19);
  ctx.lineTo(22, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Eye
  ctx.fillStyle = '#110b1f';
  ctx.beginPath();
  ctx.arc(17, -23, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Bullseye badge
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(-2, -8, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.arc(-2, -8, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawKnightTarget(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  flipFactor: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * flipFactor);

  // Iron rod mount
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-3, 2, 6, 14);

  // Shield plaque
  const grad = ctx.createLinearGradient(-18, -36, 18, 4);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.5, '#94a3b8');
  grad.addColorStop(1, '#64748b');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -18, -36, 36, 38, 8);
  ctx.fill();
  ctx.stroke();

  // Knight silhouette
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-9, -4);
  ctx.lineTo(-9, -15);
  ctx.lineTo(-4, -22);
  ctx.lineTo(-7, -27);
  ctx.lineTo(-1, -30);
  ctx.lineTo(8, -26);
  ctx.lineTo(11, -18);
  ctx.lineTo(5, -16);
  ctx.lineTo(7, -10);
  ctx.lineTo(9, -4);
  ctx.closePath();
  ctx.fill();

  // Cyan visor gleam + rivets
  ctx.fillStyle = '#4cc9f0';
  ctx.beginPath();
  ctx.arc(3, -23, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(-13, -31, 1.8, 0, Math.PI * 2);
  ctx.arc(13, -31, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawQueenTarget(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  flipFactor: number,
  shimmerPhase: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * flipFactor);

  // Brass pedestal
  ctx.fillStyle = '#b45309';
  ctx.fillRect(-3, 2, 6, 14);

  // Radiant halo
  const haloAlpha = 0.16 + Math.sin(shimmerPhase) * 0.08;
  ctx.fillStyle = `rgba(255, 209, 102, ${haloAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, -20, 26, 0, Math.PI * 2);
  ctx.fill();

  // Golden crown silhouette
  const goldGrad = ctx.createLinearGradient(-18, -40, 18, 0);
  goldGrad.addColorStop(0, '#fff3b0');
  goldGrad.addColorStop(0.5, '#ffd166');
  goldGrad.addColorStop(1, '#d97706');

  ctx.fillStyle = goldGrad;
  ctx.strokeStyle = '#5c2d0c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-15, -2);
  ctx.lineTo(-19, -27);
  ctx.lineTo(-9, -18);
  ctx.lineTo(0, -35);
  ctx.lineTo(9, -18);
  ctx.lineTo(19, -27);
  ctx.lineTo(15, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crown jewels
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.arc(0, -12, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffe599';
  ctx.beginPath();
  ctx.arc(0, -36, 3, 0, Math.PI * 2);
  ctx.arc(-19, -28, 2.5, 0, Math.PI * 2);
  ctx.arc(19, -28, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawRookPost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#4a2b18';
  ctx.strokeStyle = '#241208';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(-7, -20);
  ctx.lineTo(-10, -20);
  ctx.lineTo(-10, -27);
  ctx.lineTo(-5, -27);
  ctx.lineTo(-5, -24);
  ctx.lineTo(-2, -24);
  ctx.lineTo(-2, -27);
  ctx.lineTo(2, -27);
  ctx.lineTo(2, -24);
  ctx.lineTo(5, -24);
  ctx.lineTo(5, -27);
  ctx.lineTo(10, -27);
  ctx.lineTo(10, -20);
  ctx.lineTo(7, -20);
  ctx.lineTo(10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lockRatio: number,
  isMiss: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);

  const radius = 26 - lockRatio * 10;
  ctx.strokeStyle = isMiss ? '#ef476f' : lockRatio > 0.7 ? '#ffd166' : '#f8f5ff';
  ctx.lineWidth = 2.2;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
  ctx.stroke();

  const tickStart = radius + 6;
  const tickEnd = radius * 0.35;
  ctx.beginPath();
  ctx.moveTo(-tickStart, 0);
  ctx.lineTo(-tickEnd, 0);
  ctx.moveTo(tickEnd, 0);
  ctx.lineTo(tickStart, 0);
  ctx.moveTo(0, -tickStart);
  ctx.lineTo(0, -tickEnd);
  ctx.moveTo(0, tickEnd);
  ctx.lineTo(0, tickStart);
  ctx.stroke();

  ctx.fillStyle = isMiss ? '#ef476f' : '#ff6b6b';
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCorkRifle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aimX: number,
  aimY: number,
  recoil: number,
): { muzzleX: number; muzzleY: number } {
  const pivotX = width * 0.64;
  const pivotY = height + 10;
  const angle = Math.atan2(aimY - pivotY, aimX - pivotX);
  const barrelLength = Math.min(76, height * 0.3);
  const kick = recoil * 14;

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(angle);
  ctx.translate(-kick, 0);

  // Wooden stock
  ctx.fillStyle = '#6f3a1c';
  ctx.strokeStyle = '#2d1508';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -12, -8, 42, 16, 5);
  ctx.fill();
  ctx.stroke();

  // Brass barrel
  const barrelGrad = ctx.createLinearGradient(24, -6, 24, 6);
  barrelGrad.addColorStop(0, '#ffe599');
  barrelGrad.addColorStop(0.5, '#d97706');
  barrelGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = barrelGrad;
  drawRoundedRect(ctx, 24, -5, barrelLength - 24, 10, 3);
  ctx.fill();
  ctx.stroke();

  // Cork stopper rim at muzzle
  ctx.fillStyle = '#b45309';
  ctx.fillRect(barrelLength - 4, -6, 6, 12);

  ctx.restore();

  const muzzleDist = barrelLength - kick;
  return {
    muzzleX: pivotX + Math.cos(angle) * muzzleDist,
    muzzleY: pivotY + Math.sin(angle) * muzzleDist,
  };
}

export const ShootingGalleryCanvas: React.FC<MiniGameProps> = ({
  roundIndex,
  totalRounds,
  phase,
  lastOutcome,
  history,
  onAnimationComplete,
  onFinishSummary,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onAnimationCompleteRef = useRef(onAnimationComplete);
  const onFinishSummaryRef = useRef(onFinishSummary);
  onAnimationCompleteRef.current = onAnimationComplete;
  onFinishSummaryRef.current = onFinishSummary;

  const animatedRoundRef = useRef<number | null>(null);
  const finishedSessionRef = useRef<boolean>(false);
  const sfxFiredRoundRef = useRef<number | null>(null);
  const activeAnimRef = useRef<ActiveShotAnim | null>(null);
  const sceneStartPerfRef = useRef<number>(
    typeof performance !== 'undefined' ? performance.now() : Date.now(),
  );

  // Compute deterministic gallery state before & after lastOutcome
  const { beforeState, afterState } = useMemo(() => {
    const priorOutcomes: RoundOutcome[] = lastOutcome
      ? history.filter((item) => item.roundIndex < lastOutcome.roundIndex)
      : history;

    const before = priorOutcomes.reduce<GalleryState>(
      (acc, outcome) => stepGallery(acc, outcome),
      createInitialGalleryState(),
    );

    const after = lastOutcome ? stepGallery(before, lastOutcome) : before;
    return { beforeState: before, afterState: after };
  }, [history, lastOutcome]);

  const beforeStateRef = useRef(beforeState);
  const afterStateRef = useRef(afterState);
  const lastOutcomeRef = useRef(lastOutcome);
  beforeStateRef.current = beforeState;
  afterStateRef.current = afterState;
  lastOutcomeRef.current = lastOutcome;

  // Reset single-fire session guards when a fresh session starts
  useEffect(() => {
    if (phase === 'intro' || (phase === 'solving' && roundIndex === 0 && history.length === 0)) {
      animatedRoundRef.current = null;
      finishedSessionRef.current = false;
      sfxFiredRoundRef.current = null;
      activeAnimRef.current = null;
    }
  }, [phase, roundIndex, history.length]);

  // Handle 'animating' phase lifecycle & single-fire onAnimationComplete guard
  useEffect(() => {
    if (phase !== 'animating') {
      activeAnimRef.current = null;
      return;
    }

    const currentBefore = beforeStateRef.current;
    const currentAfter = afterStateRef.current;
    const currentOutcome = lastOutcomeRef.current;

    const shot: GalleryShotResult = currentAfter.lastShot ?? {
      roundIndex,
      tier: 'miss',
      basePoints: 0,
      comboBefore: currentBefore.combo,
      comboAfter: 0,
      comboMultiplier: 1,
      pointsAwarded: 0,
      power01: currentOutcome?.power01 ?? 0,
      timedOut: currentOutcome?.timedOut ?? true,
      grade: currentOutcome?.grade ?? 'timeout',
    };

    const rowIdx = ROW_CONFIGS.findIndex((r) => r.tier === shot.tier);
    const slotCount = rowIdx >= 0 ? ROW_CONFIGS[rowIdx].targetCount : 1;
    const targetSlotIndex = (roundIndex * 2 + 1) % slotCount;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    activeAnimRef.current = {
      roundIndex,
      startPerfMs: now,
      shot,
      targetRowIndex: rowIdx,
      targetSlotIndex,
      missXRatio: 0.32 + ((roundIndex * 0.19) % 0.42),
      missYRatio: 0.39 + ((roundIndex % 2) * 0.2),
      sparks: createSparksForTier(shot.tier),
      smokeSeeds: createSmokeSeeds(),
    };

    const sfxTimerId = globalThis.setTimeout(() => {
      if (sfxFiredRoundRef.current !== roundIndex) {
        sfxFiredRoundRef.current = roundIndex;
        playCorkPop();
      }
    }, Math.round(ANIMATION_DURATION_MS * FIRE_AT_PROGRESS));

    const completeTimerId = globalThis.setTimeout(() => {
      if (animatedRoundRef.current !== roundIndex) {
        animatedRoundRef.current = roundIndex;
        onAnimationCompleteRef.current();
      }
    }, ANIMATION_DURATION_MS);

    return () => {
      globalThis.clearTimeout(sfxTimerId);
      globalThis.clearTimeout(completeTimerId);
    };
  }, [phase, roundIndex]);

  // Handle 'finished' phase single-fire onFinishSummary guard
  useEffect(() => {
    if (phase !== 'finished') {
      return;
    }
    if (finishedSessionRef.current) {
      return;
    }
    finishedSessionRef.current = true;

    const outcomesToSummarize: RoundOutcome[] =
      history.length > 0 ? history : lastOutcome ? [lastOutcome] : [];
    const finalState = outcomesToSummarize.reduce<GalleryState>(
      (acc, outcome) => stepGallery(acc, outcome),
      createInitialGalleryState(),
    );
    const summary = summarizeGallery(finalState, outcomesToSummarize);
    onFinishSummaryRef.current(summary);
  }, [phase, history, lastOutcome]);

  // DPR-aware Canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let cssWidth = 760;
    let cssHeight = 260;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      cssWidth = Math.max(320, rect.width || 760);
      cssHeight = Math.max(190, rect.height || 260);
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
      const targetW = Math.round(cssWidth * dpr);
      const targetH = Math.round(cssHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resizeCanvas);
      resizeObserver.observe(canvas);
    }

    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      if (!ctx) return;
      const w = cssWidth;
      const h = cssHeight;
      const elapsedSec = (nowMs - sceneStartPerfRef.current) / 1000;
      const anim = activeAnimRef.current;
      const animProgress = anim
        ? Math.min(1, Math.max(0, (nowMs - anim.startPerfMs) / ANIMATION_DURATION_MS))
        : 0;
      const shotFired = anim !== null && animProgress >= FIRE_AT_PROGRESS;

      // 1. Wooden booth backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#1e0f0c');
      bgGrad.addColorStop(0.35, '#2f1912');
      bgGrad.addColorStop(1, '#1a0d09');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Vertical wood planks
      ctx.strokeStyle = 'rgba(10, 4, 2, 0.45)';
      ctx.lineWidth = 1.5;
      const plankWidth = 56;
      for (let px = plankWidth; px < w; px += plankWidth) {
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();
      }

      // Warm stage spotlight
      const spotGrad = ctx.createRadialGradient(w * 0.5, h * 0.46, 20, w * 0.5, h * 0.46, w * 0.55);
      spotGrad.addColorStop(0, 'rgba(255, 209, 102, 0.14)');
      spotGrad.addColorStop(1, 'rgba(17, 11, 31, 0.45)');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, w, h);

      // Determine active target position if animating
      let targetX = w * 0.5 + Math.sin(elapsedSec * 1.15) * (w * 0.16);
      let targetY = h * 0.48 + Math.cos(elapsedSec * 0.85) * (h * 0.08);
      if (anim) {
        if (anim.targetRowIndex >= 0) {
          const row = ROW_CONFIGS[anim.targetRowIndex];
          targetX = getRowTargetX(row, anim.targetSlotIndex, elapsedSec, w);
          targetY = h * row.yRatio - 12;
        } else {
          targetX = w * anim.missXRatio;
          targetY = h * anim.missYRatio;
        }
      }

      // 2. Three parallax target rows + rails
      ROW_CONFIGS.forEach((row, rowIdx) => {
        const railY = h * row.yRatio + 12;

        // Parallax targets
        for (let slot = 0; slot < row.targetCount; slot++) {
          const tx = getRowTargetX(row, slot, elapsedSec, w);
          const ty = h * row.yRatio;

          const isHitTarget =
            anim !== null &&
            anim.targetRowIndex === rowIdx &&
            anim.targetSlotIndex === slot &&
            shotFired;

          let flipFactor = 1;
          if (isHitTarget) {
            const hitT = Math.min(1, (animProgress - FIRE_AT_PROGRESS) / 0.25);
            flipFactor = Math.max(0.14, 1 - hitT * 0.86);
          }

          if (row.tier === 'queen') {
            drawQueenTarget(ctx, tx, ty, row.scale, flipFactor, elapsedSec * 3 + slot);
            if (slot % 2 === 0) {
              drawRookPost(ctx, tx + 52, ty + 2, row.scale * 0.85);
            }
          } else if (row.tier === 'knight') {
            drawKnightTarget(ctx, tx, ty, row.scale, flipFactor);
          } else {
            drawDuckTarget(ctx, tx, ty, row.scale, flipFactor, row.direction > 0);
          }
        }

        // Wooden wave rail in front of row pegs
        ctx.fillStyle = rowIdx === 0 ? '#3f2214' : rowIdx === 1 ? '#522c19' : '#683820';
        ctx.fillRect(0, railY, w, 12);
        ctx.fillStyle = 'rgba(255, 209, 102, 0.2)';
        ctx.fillRect(0, railY, w, 2);
      });

      // 3. Top scalloped carnival awning & marquee bulbs
      const stripeCount = Math.ceil(w / 44);
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#b91c3b' : '#f8edeb';
        ctx.beginPath();
        ctx.arc(i * 44 + 22, 12, 24, 0, Math.PI, false);
        ctx.fill();
        ctx.fillRect(i * 44, 0, 44, 14);
      }

      // Glowing string bulbs
      for (let bx = 22; bx < w; bx += 44) {
        const glow = 0.65 + 0.35 * Math.sin(elapsedSec * 4 + bx * 0.05);
        ctx.fillStyle = `rgba(255, 229, 153, ${glow.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(bx, 34, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Bottom wooden gallery counter
      const counterY = h - 28;
      const counterGrad = ctx.createLinearGradient(0, counterY, 0, h);
      counterGrad.addColorStop(0, '#7c3f1d');
      counterGrad.addColorStop(1, '#3b1c0b');
      ctx.fillStyle = counterGrad;
      ctx.fillRect(0, counterY, w, 28);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(0, counterY, w, 2);

      // Legend on counter
      ctx.fillStyle = 'rgba(255, 243, 214, 0.85)';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('🦆 Duck 100   •   ♞ Knight 250   •   ♛ Queen 500', 14, h - 10);

      // 5. Crosshair & Cork Rifle
      let aimX = targetX;
      let aimY = targetY;
      let lockRatio = 0;

      if (anim) {
        const restX = w * 0.5;
        const restY = h * 0.5;
        const lockT = Math.min(1, animProgress / FIRE_AT_PROGRESS);
        const eased = 1 - Math.pow(1 - lockT, 3);
        aimX = restX + (targetX - restX) * eased;
        aimY = restY + (targetY - restY) * eased;
        lockRatio = lockT;
      }

      let recoil = 0;
      if (shotFired && anim) {
        const postFireT = Math.min(1, (animProgress - FIRE_AT_PROGRESS) / 0.18);
        recoil = Math.sin(postFireT * Math.PI);
      }

      const muzzle = drawCorkRifle(ctx, w, h, aimX, aimY, recoil);

      // Cork projectile & muzzle flash + smoke puff
      if (shotFired && anim) {
        const afterFireSec = (animProgress - FIRE_AT_PROGRESS) * (ANIMATION_DURATION_MS / 1000);

        // Flying cork (first 90ms after fire)
        if (afterFireSec < 0.09) {
          const corkT = afterFireSec / 0.09;
          const cx = muzzle.muzzleX + (targetX - muzzle.muzzleX) * corkT;
          const cy = muzzle.muzzleY + (targetY - muzzle.muzzleY) * corkT;
          ctx.fillStyle = '#d97706';
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Muzzle flash (first 160ms)
        if (afterFireSec < 0.16) {
          const flashAlpha = 1 - afterFireSec / 0.16;
          ctx.fillStyle = `rgba(255, 229, 153, ${flashAlpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(muzzle.muzzleX, muzzle.muzzleY, 16 * (1 + afterFireSec * 4), 0, Math.PI * 2);
          ctx.fill();
        }

        // Smoke puff (first 700ms)
        if (afterFireSec < 0.7) {
          const smokeT = afterFireSec / 0.7;
          const smokeAlpha = (1 - smokeT) * 0.55;
          ctx.fillStyle = `rgba(235, 230, 245, ${smokeAlpha.toFixed(2)})`;
          for (const seed of anim.smokeSeeds) {
            ctx.beginPath();
            ctx.arc(
              muzzle.muzzleX + seed.dx * (0.4 + smokeT * 1.4),
              muzzle.muzzleY + seed.dy * (0.4 + smokeT * 1.6),
              seed.r * (0.6 + smokeT * 0.9),
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
        }

        // Impact sparks & ring
        if (afterFireSec >= 0.05 && afterFireSec < 0.9) {
          const sparkT = (afterFireSec - 0.05) / 0.85;
          const alpha = 1 - sparkT;

          ctx.strokeStyle =
            anim.shot.tier === 'miss'
              ? `rgba(239, 71, 111, ${alpha.toFixed(2)})`
              : `rgba(255, 209, 102, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(targetX, targetY, 10 + sparkT * 34, 0, Math.PI * 2);
          ctx.stroke();

          for (const sp of anim.sparks) {
            const sx = targetX + sp.vx * sparkT * 0.65;
            const sy = targetY + sp.vy * sparkT * 0.65 + 70 * sparkT * sparkT;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = sp.color;
            ctx.beginPath();
            ctx.arc(sx, sy, sp.size * (1 - sparkT * 0.4), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Floating score popup
        if (afterFireSec >= 0.08) {
          const popT = Math.min(1, (afterFireSec - 0.08) / 1.4);
          const popAlpha = popT < 0.75 ? 1 : Math.max(0, 1 - (popT - 0.75) / 0.25);
          const popY = Math.max(54, targetY - 18 - popT * 46);

          ctx.save();
          ctx.globalAlpha = popAlpha;
          ctx.textAlign = 'center';

          const mainText =
            anim.shot.tier === 'miss'
              ? anim.shot.timedOut
                ? 'TIME OUT — MISS!'
                : 'MISS!'
              : `+${anim.shot.pointsAwarded}`;
          const subText =
            anim.shot.tier === 'miss'
              ? 'Combo Reset'
              : `${anim.shot.tier.toUpperCase()}!${
                  anim.shot.comboMultiplier > 1
                    ? `  x${anim.shot.comboMultiplier.toFixed(2)} COMBO`
                    : ''
                }`;

          ctx.font = '800 22px "Trebuchet MS", system-ui, sans-serif';
          ctx.strokeStyle = '#110b1f';
          ctx.lineWidth = 4;
          ctx.strokeText(mainText, targetX, popY);
          ctx.fillStyle =
            anim.shot.tier === 'miss'
              ? '#ff6b6b'
              : anim.shot.tier === 'queen'
                ? '#ffd166'
                : anim.shot.tier === 'knight'
                  ? '#9be4fb'
                  : '#7bf1cc';
          ctx.fillText(mainText, targetX, popY);

          ctx.font = '700 12px Inter, system-ui, sans-serif';
          ctx.strokeText(subText, targetX, popY + 17);
          ctx.fillStyle = '#f8f5ff';
          ctx.fillText(subText, targetX, popY + 17);
          ctx.restore();
        }
      }

      drawCrosshair(ctx, aimX, aimY, lockRatio, anim?.shot.tier === 'miss');

      // 6. Top HUD pills (Score, Combo, Round)
      const displayState = shotFired || phase === 'finished' ? afterState : beforeState;
      const shownRound = Math.min(totalRounds, roundIndex + 1);
      const comboMult =
        displayState.combo > 0
          ? 1 + Math.min(4, Math.max(0, displayState.combo - 1)) * 0.25
          : 1;

      // Left HUD pill
      ctx.fillStyle = 'rgba(17, 11, 31, 0.78)';
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, 12, 42, 224, 34, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`SCORE ${displayState.score.toLocaleString()}`, 24, 64);

      ctx.fillStyle = displayState.combo >= 2 ? '#06d6a0' : '#bfb4dc';
      ctx.fillText(
        displayState.combo > 0 ? `${displayState.combo} HIT (x${comboMult.toFixed(2)})` : 'COMBO x1.00',
        128,
        64,
      );

      // Right HUD pill
      drawRoundedRect(ctx, w - 166, 42, 154, 34, 10);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f8f5ff';
      ctx.fillText(`SHOT ${shownRound} / ${totalRounds}`, w - 24, 64);

      rafId = globalThis.requestAnimationFrame(renderFrame);
    };

    rafId = globalThis.requestAnimationFrame(renderFrame);

    return () => {
      globalThis.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [phase, roundIndex, totalRounds, beforeState, afterState]);

  return (
    <canvas
      ref={canvasRef}
      className="cf-stage-canvas"
      aria-label={`${SHOOTING_GALLERY_META.name} stage — Round ${Math.min(
        totalRounds,
        roundIndex + 1,
      )} of ${totalRounds}`}
    />
  );
};
