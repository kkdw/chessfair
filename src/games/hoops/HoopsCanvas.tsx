import React, { useEffect, useMemo, useRef } from 'react';
import { playBlunderBuzz, playRimClank, playSwish } from '../../audio/sfx';
import type { RoundOutcome } from '../../types/game';
import type { MiniGameProps } from '../types';
import {
  classifyShot,
  createInitialHoopsState,
  HOOPS_META,
  stepHoops,
  summarizeHoops,
  type HoopsShotResult,
  type HoopsState,
  type ShotOutcomeType,
} from './logic';

const ANIMATION_DURATION_MS = 2000;
const IMPACT_PROGRESS_BY_TYPE: Record<ShotOutcomeType, number> = {
  swish: 0.56,
  bank: 0.48,
  'rim-out': 0.52,
  airball: 0.55,
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
}

function replayHoopsHistory(outcomes: RoundOutcome[], totalRounds: number): HoopsState {
  const byRound = new Map<number, RoundOutcome>();
  for (const outcome of outcomes) {
    byRound.set(outcome.roundIndex, outcome);
  }
  const ordered = Array.from(byRound.values()).sort((a, b) => a.roundIndex - b.roundIndex);
  let state = createInitialHoopsState();
  for (const outcome of ordered) {
    state = stepHoops(state, outcome, totalRounds);
  }
  return state;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createImpactParticles(
  originX: number,
  originY: number,
  shotType: ShotOutcomeType,
  isMoneyball: boolean,
): Particle[] {
  const count = shotType === 'swish' ? 28 : shotType === 'bank' ? 18 : 12;
  const palette =
    shotType === 'swish'
      ? isMoneyball
        ? ['#ffd166', '#ffe599', '#06d6a0', '#ffffff']
        : ['#06d6a0', '#ffd166', '#7bf1cc', '#ffffff']
      : shotType === 'bank'
        ? ['#4cc9f0', '#ffd166', '#9be4fb', '#ffffff']
        : ['#ef476f', '#f77f00', '#ffb3c6'];

  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.14;
    const speed = 1.4 + ((i * 37) % 10) * 0.32;
    particles.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      size: 2.5 + ((i * 19) % 4),
      color: palette[i % palette.length],
      alpha: 1,
      life: 1,
    });
  }
  return particles;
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

function drawCarnivalBooth(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeMs: number,
  isMoneyball: boolean,
): void {
  // Deep twilight sky/booth interior
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#130b27');
  bgGrad.addColorStop(0.62, '#21143d');
  bgGrad.addColorStop(1, '#2b1838');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Warm spotlight cones
  ctx.save();
  const spot1 = ctx.createRadialGradient(w * 0.77, h * 0.34, 12, w * 0.77, h * 0.34, w * 0.35);
  spot1.addColorStop(0, isMoneyball ? 'rgba(255, 209, 102, 0.24)' : 'rgba(247, 127, 0, 0.14)');
  spot1.addColorStop(1, 'rgba(247, 127, 0, 0)');
  ctx.fillStyle = spot1;
  ctx.fillRect(0, 0, w, h);

  const spot2 = ctx.createRadialGradient(w * 0.18, h * 0.65, 10, w * 0.18, h * 0.65, w * 0.28);
  spot2.addColorStop(0, 'rgba(76, 201, 240, 0.12)');
  spot2.addColorStop(1, 'rgba(76, 201, 240, 0)');
  ctx.fillStyle = spot2;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Booth wooden floor deck
  const floorY = h * 0.82;
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, '#5a3320');
  floorGrad.addColorStop(1, '#2c1710');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Floor perspective planks & free-throw stripe
  ctx.strokeStyle = 'rgba(255, 214, 102, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const xTop = (w / 8) * i;
    const xBot = w * 0.5 + (xTop - w * 0.5) * 1.25;
    ctx.beginPath();
    ctx.moveTo(xTop, floorY);
    ctx.lineTo(xBot, h);
    ctx.stroke();
  }

  // Booth side pillars
  ctx.fillStyle = '#3b1f2b';
  ctx.fillRect(0, 0, 14, h);
  ctx.fillRect(w - 14, 0, 14, h);

  // Carnival striped canopy awning at top
  const awningH = Math.max(22, h * 0.095);
  const stripeCount = Math.max(12, Math.floor(w / 46));
  const stripeW = w / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#d63358' : '#f9ecd2';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, awningH - 6);

    // Scalloped edge
    ctx.beginPath();
    ctx.arc(i * stripeW + stripeW / 2, awningH - 6, stripeW / 2, 0, Math.PI);
    ctx.fill();
  }

  // Canopy dark trim & twinkling marquee bulbs
  ctx.fillStyle = 'rgba(17, 11, 31, 0.35)';
  ctx.fillRect(0, awningH - 8, w, 4);

  const bulbCount = Math.max(14, Math.floor(w / 42));
  for (let i = 0; i < bulbCount; i++) {
    const bx = (w / (bulbCount + 1)) * (i + 1);
    const by = awningH - 7;
    const twinkle = 0.55 + 0.45 * Math.sin(timeMs * 0.005 + i * 0.9);
    ctx.beginPath();
    ctx.arc(bx, by, 3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 224, 130, ${twinkle.toFixed(2)})`;
    ctx.fill();
  }
}

function drawFlameStreak(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  streak: number,
  timeMs: number,
): void {
  if (streak <= 0) return;
  const hot = streak >= 2;
  const flicker = Math.sin(timeMs * 0.015) * 2.2;

  ctx.save();
  drawRoundedRect(ctx, x, y, 108, 28, 14);
  ctx.fillStyle = hot ? 'rgba(247, 127, 0, 0.24)' : 'rgba(255, 209, 102, 0.14)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = hot ? '#ff9f1c' : 'rgba(255, 209, 102, 0.45)';
  ctx.stroke();

  // Stylized flame icon
  const fx = x + 16;
  const fy = y + 21;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.bezierCurveTo(fx - 8, fy - 4, fx - 6, fy - 14, fx + flicker * 0.35, fy - 17);
  ctx.bezierCurveTo(fx + 6, fy - 13, fx + 8, fy - 4, fx, fy);
  ctx.fillStyle = hot ? '#ff5400' : '#ffd166';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(fx, fy - 1);
  ctx.bezierCurveTo(fx - 4, fy - 4, fx - 3, fy - 10, fx + flicker * 0.2, fy - 12);
  ctx.bezierCurveTo(fx + 3, fy - 9, fx + 4, fy - 4, fx, fy - 1);
  ctx.fillStyle = '#ffe599';
  ctx.fill();

  ctx.font = '700 12px Inter, system-ui, sans-serif';
  ctx.fillStyle = hot ? '#ffe599' : '#f8f5ff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(hot ? `HOT STREAK x${streak}` : `STREAK x${streak}`, x + 28, y + 14.5);
  ctx.restore();
}

function drawScoreboardHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: HoopsState,
  roundIndex: number,
  totalRounds: number,
  phase: MiniGameProps['phase'],
  isMoneyballNow: boolean,
  timeMs: number,
): void {
  const topY = Math.max(28, h * 0.125);
  const leftX = 22;

  // Score plaque
  ctx.save();
  drawRoundedRect(ctx, leftX, topY, 156, 48, 10);
  ctx.fillStyle = 'rgba(17, 11, 31, 0.78)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
  ctx.stroke();

  ctx.font = '700 10px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#bfb4dc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SCORE', leftX + 12, topY + 7);
  ctx.fillText('SHOT', leftX + 86, topY + 7);

  ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(String(state.score).padStart(2, '0'), leftX + 12, topY + 21);

  const displayShot =
    phase === 'finished' ? totalRounds : Math.min(totalRounds, roundIndex + 1);
  ctx.fillStyle = '#f8f5ff';
  ctx.fillText(`${displayShot}/${totalRounds}`, leftX + 86, topY + 21);

  // Shot rack dots
  const rackX = leftX;
  const rackY = topY + 56;
  for (let i = 0; i < totalRounds; i++) {
    const cx = rackX + 11 + i * 24;
    const cy = rackY + 9;
    const isMbSlot = i === totalRounds - 1;
    const shot = state.shots.find((s) => s.roundIndex === i);

    ctx.beginPath();
    ctx.arc(cx, cy, isMbSlot ? 9 : 7.5, 0, Math.PI * 2);

    if (shot) {
      if (shot.shotType === 'swish') {
        ctx.fillStyle = '#06d6a0';
      } else if (shot.shotType === 'bank') {
        ctx.fillStyle = '#4cc9f0';
      } else {
        ctx.fillStyle = '#ef476f';
      }
      ctx.fill();
    } else if (i === roundIndex && phase !== 'finished') {
      const pulse = 0.55 + 0.45 * Math.sin(timeMs * 0.008);
      ctx.fillStyle = isMbSlot
        ? `rgba(255, 209, 102, ${0.4 + 0.4 * pulse})`
        : `rgba(247, 127, 0, ${0.35 + 0.35 * pulse})`;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = isMbSlot ? '#ffd166' : '#f77f00';
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = isMbSlot ? 'rgba(255, 209, 102, 0.65)' : 'rgba(255, 255, 255, 0.2)';
      ctx.stroke();
    }

    if (isMbSlot) {
      ctx.font = '800 8px Inter, system-ui, sans-serif';
      ctx.fillStyle = shot ? '#110b1f' : '#ffe599';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2x', cx, cy + 0.5);
    }
  }

  // Flame streak indicator
  drawFlameStreak(ctx, leftX + 168, topY + 10, state.streak, timeMs);

  // Moneyball glow badge
  if (isMoneyballNow && phase !== 'finished') {
    const pulse = 0.6 + 0.4 * Math.sin(timeMs * 0.009);
    const badgeX = Math.min(w - 178, leftX + 286);
    const badgeY = topY + 9;
    drawRoundedRect(ctx, badgeX, badgeY, 152, 30, 15);
    ctx.fillStyle = `rgba(255, 209, 102, ${0.18 + 0.14 * pulse})`;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = `rgba(255, 229, 153, ${0.65 + 0.35 * pulse})`;
    ctx.stroke();

    ctx.font = '800 11.5px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#ffe599';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ MONEYBALL 2x ★', badgeX + 76, badgeY + 15.5);
  }
  ctx.restore();
}

function drawBackboardAndStand(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hoopX: number,
  hoopY: number,
  backboardX: number,
  isMoneyball: boolean,
  timeMs: number,
): void {
  const floorY = h * 0.82;
  const postX = Math.min(w - 30, backboardX + 24);
  const bbTop = hoopY - 62;
  const bbBottom = hoopY + 18;

  ctx.save();
  // Support pole
  ctx.fillStyle = '#474966';
  ctx.fillRect(postX, hoopY - 38, 10, floorY - (hoopY - 38));
  ctx.fillStyle = '#2d2e45';
  ctx.fillRect(postX + 7, hoopY - 38, 3, floorY - (hoopY - 38));

  // Support arm to backboard
  ctx.fillStyle = '#5f6287';
  ctx.fillRect(backboardX + 4, hoopY - 30, postX - backboardX, 8);

  // Moneyball aura behind backboard
  if (isMoneyball) {
    const glowAlpha = 0.25 + 0.18 * Math.sin(timeMs * 0.008);
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = `rgba(255, 209, 102, ${glowAlpha.toFixed(2)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(backboardX - 4, bbTop - 2, 10, bbBottom - bbTop + 4);
    ctx.shadowBlur = 0;
  }

  // Backboard acrylic edge-on + slight perspective face
  ctx.fillStyle = 'rgba(218, 245, 255, 0.22)';
  ctx.strokeStyle = isMoneyball ? '#ffd166' : '#f8f5ff';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, backboardX - 4, bbTop, 10, bbBottom - bbTop, 3);
  ctx.fill();
  ctx.stroke();

  // Shooter's square indicator on backboard face
  ctx.fillStyle = isMoneyball ? '#ffd166' : '#ff6b35';
  ctx.fillRect(backboardX - 5, hoopY - 34, 4, 28);

  // Rim mount bracket
  ctx.fillStyle = '#d64522';
  ctx.fillRect(hoopX + 22, hoopY - 3, backboardX - (hoopX + 22), 6);
  ctx.restore();
}

function drawSwingingNet(
  ctx: CanvasRenderingContext2D,
  hoopX: number,
  hoopY: number,
  rimHalfW: number,
  netSwing: number,
  netSpread: number,
): void {
  const netHeight = 36;
  const topLeftX = hoopX - rimHalfW + 4;
  const topRightX = hoopX + rimHalfW - 4;
  const botLeftX = hoopX - rimHalfW * (0.48 + netSpread * 0.18) + netSwing * 14;
  const botRightX = hoopX + rimHalfW * (0.48 + netSpread * 0.18) + netSwing * 14;
  const botY = hoopY + netHeight - Math.abs(netSwing) * 4;

  const midLeftX = lerp(topLeftX, botLeftX, 0.5) + netSwing * 9 - netSpread * 4;
  const midRightX = lerp(topRightX, botRightX, 0.5) + netSwing * 9 + netSpread * 4;
  const midY = hoopY + netHeight * 0.48;

  ctx.save();
  ctx.strokeStyle = 'rgba(248, 245, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';

  const strands = 5;
  for (let i = 0; i < strands; i++) {
    const frac = i / (strands - 1);
    const sx = lerp(topLeftX, topRightX, frac);
    const mx = lerp(midLeftX, midRightX, frac);
    const ex = lerp(botLeftX, botRightX, frac);

    ctx.beginPath();
    ctx.moveTo(sx, hoopY + 2);
    ctx.quadraticCurveTo(mx, midY, ex, botY);
    ctx.stroke();

    // Diagonal diamond cross-mesh
    if (i < strands - 1) {
      const nextSx = lerp(topLeftX, topRightX, (i + 1) / (strands - 1));
      const nextMx = lerp(midLeftX, midRightX, (i + 1) / (strands - 1));
      const nextEx = lerp(botLeftX, botRightX, (i + 1) / (strands - 1));

      ctx.beginPath();
      ctx.moveTo(sx, hoopY + 2);
      ctx.lineTo(nextMx, midY);
      ctx.lineTo(ex, botY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(nextSx, hoopY + 2);
      ctx.lineTo(mx, midY);
      ctx.lineTo(nextEx, botY);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRimBack(
  ctx: CanvasRenderingContext2D,
  hoopX: number,
  hoopY: number,
  rimHalfW: number,
  rimVibY: number,
  isMoneyball: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = isMoneyball ? '#e09f1f' : '#cc3c16';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.ellipse(hoopX, hoopY + rimVibY, rimHalfW, 5.5, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawRimFront(
  ctx: CanvasRenderingContext2D,
  hoopX: number,
  hoopY: number,
  rimHalfW: number,
  rimVibY: number,
  isMoneyball: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = isMoneyball ? '#ffd166' : '#ff5e2b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(hoopX, hoopY + rimVibY, rimHalfW, 5.5, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawBasketball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  isMoneyball: boolean,
  trail: { x: number; y: number }[],
): void {
  ctx.save();

  // Motion trail
  for (let i = 0; i < trail.length; i++) {
    const pt = trail[i];
    const frac = (i + 1) / (trail.length + 1);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius * frac * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = isMoneyball
      ? `rgba(255, 209, 102, ${(frac * 0.34).toFixed(2)})`
      : `rgba(247, 127, 0, ${(frac * 0.25).toFixed(2)})`;
    ctx.fill();
  }

  // Soft shadow or Moneyball halo
  if (isMoneyball) {
    const halo = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * 1.9);
    halo.addColorStop(0, 'rgba(255, 229, 153, 0.55)');
    halo.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ball sphere
  const grad = ctx.createRadialGradient(
    x - radius * 0.32,
    y - radius * 0.32,
    radius * 0.15,
    x,
    y,
    radius,
  );
  if (isMoneyball) {
    grad.addColorStop(0, '#fff4b8');
    grad.addColorStop(0.45, '#ffd166');
    grad.addColorStop(1, '#c97b0a');
  } else {
    grad.addColorStop(0, '#ffb067');
    grad.addColorStop(0.45, '#f77f00');
    grad.addColorStop(1, '#9c3d0c');
  }

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Clip seams inside ball
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.strokeStyle = isMoneyball ? 'rgba(92, 46, 0, 0.72)' : 'rgba(35, 14, 6, 0.75)';
  ctx.lineWidth = 1.6;

  // Horizontal & vertical seams
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.lineTo(radius, 0);
  ctx.moveTo(0, -radius);
  ctx.lineTo(0, radius);
  ctx.stroke();

  // Side curves
  ctx.beginPath();
  ctx.arc(-radius * 0.72, 0, radius * 0.78, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(radius * 0.72, 0, radius * 0.78, Math.PI * 0.58, Math.PI * 1.42);
  ctx.stroke();

  ctx.restore();
}

function drawShooterBallRack(
  ctx: CanvasRenderingContext2D,
  startX: number,
  floorY: number,
  hasReadyBall: boolean,
  isMoneyball: boolean,
  timeMs: number,
): void {
  ctx.save();
  // Carnival ball rack stand
  ctx.fillStyle = '#3e2d5c';
  drawRoundedRect(ctx, startX - 24, floorY - 38, 48, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#291c40';
  ctx.fillRect(startX - 18, floorY - 30, 6, 30);
  ctx.fillRect(startX + 12, floorY - 30, 6, 30);

  if (hasReadyBall) {
    const bob = Math.sin(timeMs * 0.005) * 3;
    drawBasketball(ctx, startX, floorY - 52 + bob, 14, timeMs * 0.001, isMoneyball, []);
  }
  ctx.restore();
}

interface ShotBallPose {
  x: number;
  y: number;
  rotation: number;
  inFrontOfRim: boolean;
  netSwing: number;
  netSpread: number;
  rimVibY: number;
}

function computeShotPose(
  t: number,
  shotType: ShotOutcomeType,
  startX: number,
  startY: number,
  hoopX: number,
  hoopY: number,
  backboardX: number,
  floorY: number,
  rimHalfW: number,
  ballRadius: number,
): ShotBallPose {
  const impactT = IMPACT_PROGRESS_BY_TYPE[shotType];

  if (shotType === 'swish') {
    if (t < impactT) {
      const u = t / impactT;
      const x = lerp(startX, hoopX, u);
      const peakY = Math.min(hoopY - 76, startY - 96);
      const baseLine = lerp(startY, hoopY - 4, u);
      const arc = 4 * u * (1 - u) * (peakY - (startY + hoopY) * 0.5);
      return {
        x,
        y: baseLine + arc,
        rotation: u * 5.2,
        inFrontOfRim: true,
        netSwing: 0,
        netSpread: 0,
        rimVibY: 0,
      };
    }
    const postU = (t - impactT) / (1 - impactT);
    const dropPhase = clamp01(postU / 0.45);
    const netPhase = postU;
    const swishSwing = Math.sin(netPhase * Math.PI * 3.5) * Math.exp(-netPhase * 2.4) * 0.9;
    const spread = Math.sin(clamp01(postU / 0.35) * Math.PI) * 0.9;

    let y: number;
    if (postU < 0.45) {
      y = lerp(hoopY - 4, floorY - ballRadius, dropPhase * dropPhase);
    } else {
      const bounceU = (postU - 0.45) / 0.55;
      y = floorY - ballRadius - Math.abs(Math.sin(bounceU * Math.PI)) * 34 * (1 - bounceU * 0.5);
    }

    return {
      x: hoopX + Math.sin(postU * 2.2) * 3,
      y,
      rotation: 5.2 + postU * 2.4,
      inFrontOfRim: postU > 0.08,
      netSwing: swishSwing,
      netSpread: spread,
      rimVibY: 0,
    };
  }

  if (shotType === 'bank') {
    const bankHitX = backboardX - ballRadius - 4;
    const bankHitY = hoopY - 28;
    const sinkT = 0.66;

    if (t < impactT) {
      const u = t / impactT;
      const x = lerp(startX, bankHitX, u);
      const peakLift = -88;
      const y = lerp(startY, bankHitY, u) + 4 * u * (1 - u) * peakLift;
      return {
        x,
        y,
        rotation: u * 4.8,
        inFrontOfRim: true,
        netSwing: 0,
        netSpread: 0,
        rimVibY: 0,
      };
    }

    if (t < sinkT) {
      const u = (t - impactT) / (sinkT - impactT);
      const x = lerp(bankHitX, hoopX, u);
      const y = lerp(bankHitY, hoopY + 4, u * u);
      return {
        x,
        y,
        rotation: 4.8 - u * 1.4,
        inFrontOfRim: u < 0.72,
        netSwing: 0,
        netSpread: 0,
        rimVibY: 0,
      };
    }

    const postU = (t - sinkT) / (1 - sinkT);
    const swing = Math.sin(postU * Math.PI * 3) * Math.exp(-postU * 2.2) * 0.65;
    const spread = Math.sin(clamp01(postU / 0.4) * Math.PI) * 0.7;
    const y =
      postU < 0.5
        ? lerp(hoopY + 4, floorY - ballRadius, (postU / 0.5) * (postU / 0.5))
        : floorY - ballRadius - Math.sin(((postU - 0.5) / 0.5) * Math.PI) * 26;

    return {
      x: hoopX,
      y,
      rotation: 3.4 + postU * 1.8,
      inFrontOfRim: false,
      netSwing: swing,
      netSpread: spread,
      rimVibY: 0,
    };
  }

  if (shotType === 'rim-out') {
    const rimHitX = hoopX - rimHalfW + 3;
    const rimHitY = hoopY - 4;
    if (t < impactT) {
      const u = t / impactT;
      const x = lerp(startX, rimHitX, u);
      const y = lerp(startY, rimHitY, u) + 4 * u * (1 - u) * -66;
      return {
        x,
        y,
        rotation: u * 4.5,
        inFrontOfRim: true,
        netSwing: 0,
        netSpread: 0,
        rimVibY: 0,
      };
    }

    const postU = (t - impactT) / (1 - impactT);
    const rimVibY = Math.sin(postU * Math.PI * 6) * Math.exp(-postU * 4) * 3.5;
    const bounceX = rimHitX - postU * 105;
    const rawY = rimHitY - 42 * postU + 210 * postU * postU;
    const y = Math.min(floorY - ballRadius, rawY);
    return {
      x: bounceX,
      y,
      rotation: 4.5 - postU * 8.5,
      inFrontOfRim: true,
      netSwing: Math.sin(postU * Math.PI * 2) * Math.exp(-postU * 3) * 0.2,
      netSpread: 0,
      rimVibY,
    };
  }

  // airball
  const landX = lerp(startX, hoopX, 0.72);
  if (t < impactT) {
    const u = t / impactT;
    const x = lerp(startX, landX, u);
    const y = lerp(startY, floorY - ballRadius, u) + 4 * u * (1 - u) * -46;
    return {
      x,
      y,
      rotation: u * 3.2,
      inFrontOfRim: true,
      netSwing: 0,
      netSpread: 0,
      rimVibY: 0,
    };
  }

  const postU = (t - impactT) / (1 - impactT);
  const x = landX + postU * 48;
  const y = floorY - ballRadius - Math.abs(Math.sin(postU * Math.PI * 1.4)) * 22 * (1 - postU);
  return {
    x,
    y,
    rotation: 3.2 + postU * 3.4,
    inFrontOfRim: true,
    netSwing: 0,
    netSpread: 0,
    rimVibY: 0,
  };
}

function drawCalloutBanner(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  shot: HoopsShotResult,
  timedOut: boolean,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  let title = '';
  let sub = '';
  let fill = '#ffd166';

  if (shot.shotType === 'swish') {
    title = shot.isMoneyball ? 'MONEYBALL SWISH!' : 'SWISH!';
    sub = `+${shot.pointsEarned} PTS${shot.streakBonus > 0 ? ' (+1 STREAK)' : ''}`;
    fill = shot.isMoneyball ? '#ffe599' : '#06d6a0';
  } else if (shot.shotType === 'bank') {
    title = shot.isMoneyball ? 'MONEYBALL BANK!' : 'BANK SHOT!';
    sub = `+${shot.pointsEarned} PTS`;
    fill = '#4cc9f0';
  } else if (shot.shotType === 'rim-out') {
    title = 'RIM OUT!';
    sub = '0 PTS';
    fill = '#f77f00';
  } else {
    title = timedOut ? 'SHOT CLOCK!' : 'AIRBALL!';
    sub = '0 PTS';
    fill = '#ef476f';
  }

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '900 22px "Trebuchet MS", Inter, system-ui, sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(17, 11, 31, 0.92)';
  ctx.strokeText(title, centerX, centerY);
  ctx.fillStyle = fill;
  ctx.fillText(title, centerX, centerY);

  ctx.font = '800 13px Inter, system-ui, sans-serif';
  ctx.strokeText(sub, centerX, centerY + 22);
  ctx.fillStyle = '#f8f5ff';
  ctx.fillText(sub, centerX, centerY + 22);
  ctx.restore();
}

export const HoopsCanvas: React.FC<MiniGameProps> = ({
  roundIndex,
  totalRounds,
  phase,
  lastOutcome,
  history,
  onAnimationComplete,
  onFinishSummary,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 760,
    height: 280,
    dpr: 1,
  });

  const onAnimationCompleteRef = useRef(onAnimationComplete);
  onAnimationCompleteRef.current = onAnimationComplete;

  const onFinishSummaryRef = useRef(onFinishSummary);
  onFinishSummaryRef.current = onFinishSummary;

  const firedAnimationRoundRef = useRef<number | null>(null);
  const firedImpactSfxRoundRef = useRef<number | null>(null);
  const finishSummaryFiredRef = useRef<boolean>(false);

  const effectiveTotalRounds = totalRounds > 0 ? totalRounds : HOOPS_META.totalRounds;

  const stateBundle = useMemo(() => {
    if (phase === 'animating' && lastOutcome) {
      const preOutcomes = history.filter((o) => o.roundIndex !== lastOutcome.roundIndex);
      const preState = replayHoopsHistory(preOutcomes, effectiveTotalRounds);
      const postState = stepHoops(preState, lastOutcome, effectiveTotalRounds);
      const latestShot = postState.shots[postState.shots.length - 1] ?? null;
      return { preState, postState, latestShot };
    }

    const settledState = replayHoopsHistory(history, effectiveTotalRounds);
    return {
      preState: settledState,
      postState: settledState,
      latestShot: settledState.shots[settledState.shots.length - 1] ?? null,
    };
  }, [phase, lastOutcome, history, effectiveTotalRounds]);

  // Reset single-fire guards when starting a fresh game session
  useEffect(() => {
    if (phase === 'intro') {
      firedAnimationRoundRef.current = null;
      firedImpactSfxRoundRef.current = null;
      finishSummaryFiredRef.current = false;
    }
  }, [phase]);

  // Fire onFinishSummary at most once per finished session
  useEffect(() => {
    if (phase !== 'finished') return;
    if (finishSummaryFiredRef.current) return;
    finishSummaryFiredRef.current = true;
    const summary = summarizeHoops(stateBundle.postState, history);
    onFinishSummaryRef.current(summary);
  }, [phase, stateBundle.postState, history]);

  // Track canvas layout size & DPR cleanly
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateSize = (): void => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width > 20 ? rect.width : 760;
      const height = rect.height > 20 ? rect.height : 280;
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      sizeRef.current = { width, height, dpr };

      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    updateSize();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateSize());
      observer.observe(canvas);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', updateSize);
    }

    return () => {
      if (observer) observer.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', updateSize);
      }
    };
  }, []);

  // Main render & animation loop
  useEffect(() => {
    let rafId = 0;
    let fallbackTimerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const animStartPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const trail: { x: number; y: number }[] = [];

    const activeShotType: ShotOutcomeType =
      phase === 'animating' && lastOutcome
        ? classifyShot(lastOutcome.power01, lastOutcome.timedOut)
        : 'swish';
    const impactThreshold = IMPACT_PROGRESS_BY_TYPE[activeShotType];

    const triggerAnimationCompletionOnce = (): void => {
      if (cancelled) return;
      if (firedAnimationRoundRef.current === roundIndex) return;
      firedAnimationRoundRef.current = roundIndex;
      onAnimationCompleteRef.current();
    };

    if (phase === 'animating') {
      // Safety fallback in case rAF is throttled or absent
      fallbackTimerId = setTimeout(triggerAnimationCompletionOnce, ANIMATION_DURATION_MS + 40);
    }

    const renderFrame = (nowPerf: number): void => {
      if (cancelled) return;

      const elapsed = Math.max(0, nowPerf - animStartPerf);
      const animProgress = phase === 'animating' ? clamp01(elapsed / ANIMATION_DURATION_MS) : 0;

      // Trigger impact SFX once at impact frame
      if (
        phase === 'animating' &&
        lastOutcome &&
        animProgress >= impactThreshold &&
        firedImpactSfxRoundRef.current !== roundIndex
      ) {
        firedImpactSfxRoundRef.current = roundIndex;
        if (activeShotType === 'swish' || activeShotType === 'bank') {
          playSwish();
        } else if (activeShotType === 'rim-out') {
          playRimClank();
        } else {
          playBlunderBuzz();
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas ? canvas.getContext('2d') : null;

      if (ctx) {
        const { width: w, height: h, dpr } = sizeRef.current;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const isMoneyballRound =
          phase === 'animating' && stateBundle.latestShot
            ? stateBundle.latestShot.isMoneyball
            : roundIndex === effectiveTotalRounds - 1 && phase !== 'finished';

        const displayState =
          phase === 'animating' && animProgress < impactThreshold
            ? stateBundle.preState
            : stateBundle.postState;

        drawCarnivalBooth(ctx, w, h, nowPerf, isMoneyballRound);
        drawScoreboardHud(
          ctx,
          w,
          h,
          displayState,
          roundIndex,
          effectiveTotalRounds,
          phase,
          isMoneyballRound,
          nowPerf,
        );

        const floorY = h * 0.82;
        const startX = Math.max(70, w * 0.16);
        const startY = floorY - 52;
        const hoopX = Math.min(w - 92, w * 0.78);
        const hoopY = Math.max(104, h * 0.43);
        const backboardX = hoopX + 34;
        const rimHalfW = 24;
        const ballRadius = 14;

        drawBackboardAndStand(
          ctx,
          w,
          h,
          hoopX,
          hoopY,
          backboardX,
          isMoneyballRound,
          nowPerf,
        );

        if (phase === 'animating' && stateBundle.latestShot) {
          const pose = computeShotPose(
            animProgress,
            stateBundle.latestShot.shotType,
            startX,
            startY,
            hoopX,
            hoopY,
            backboardX,
            floorY,
            rimHalfW,
            ballRadius,
          );

          trail.push({ x: pose.x, y: pose.y });
          if (trail.length > 10) {
            trail.shift();
          }

          drawShooterBallRack(ctx, startX, floorY, false, isMoneyballRound, nowPerf);
          drawRimBack(ctx, hoopX, hoopY, rimHalfW, pose.rimVibY, isMoneyballRound);

          if (!pose.inFrontOfRim) {
            drawBasketball(
              ctx,
              pose.x,
              pose.y,
              ballRadius,
              pose.rotation,
              isMoneyballRound,
              trail,
            );
          }

          drawSwingingNet(ctx, hoopX, hoopY, rimHalfW, pose.netSwing, pose.netSpread);
          drawRimFront(ctx, hoopX, hoopY, rimHalfW, pose.rimVibY, isMoneyballRound);

          if (pose.inFrontOfRim) {
            drawBasketball(
              ctx,
              pose.x,
              pose.y,
              ballRadius,
              pose.rotation,
              isMoneyballRound,
              trail,
            );
          }

          // Impact burst particles + floating score callout
          if (animProgress >= impactThreshold) {
            const postT = (animProgress - impactThreshold) / (1 - impactThreshold);
            const burstOriginX =
              stateBundle.latestShot.shotType === 'airball' ? hoopX - 75 : hoopX;
            const burstOriginY =
              stateBundle.latestShot.shotType === 'airball' ? floorY - 18 : hoopY;

            const particles = createImpactParticles(
              burstOriginX,
              burstOriginY,
              stateBundle.latestShot.shotType,
              isMoneyballRound,
            );
            for (const p of particles) {
              const step = postT * 26;
              const px = p.x + p.vx * step;
              const py = p.y + p.vy * step + 0.08 * step * step;
              const pAlpha = Math.max(0, 1 - postT * 1.15);
              if (pAlpha <= 0) continue;
              ctx.globalAlpha = pAlpha;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(px, py, p.size * (1 - postT * 0.4), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;

            const calloutAlpha = postT < 0.78 ? 1 : Math.max(0, (1 - postT) / 0.22);
            drawCalloutBanner(
              ctx,
              w * 0.5,
              Math.max(92, h * 0.34) - postT * 16,
              stateBundle.latestShot,
              Boolean(lastOutcome?.timedOut),
              calloutAlpha,
            );
          }
        } else {
          // Idle / solving / finished booth state
          drawShooterBallRack(
            ctx,
            startX,
            floorY,
            phase !== 'finished',
            isMoneyballRound,
            nowPerf,
          );
          drawRimBack(ctx, hoopX, hoopY, rimHalfW, 0, isMoneyballRound);
          drawSwingingNet(
            ctx,
            hoopX,
            hoopY,
            rimHalfW,
            Math.sin(nowPerf * 0.002) * 0.04,
            0,
          );
          drawRimFront(ctx, hoopX, hoopY, rimHalfW, 0, isMoneyballRound);

          if (phase === 'finished') {
            ctx.font = '800 20px "Trebuchet MS", Inter, system-ui, sans-serif';
            ctx.fillStyle = '#ffd166';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              `FINAL SCORE: ${stateBundle.postState.score} / ${stateBundle.postState.maxPossibleScore}`,
              w * 0.5,
              h * 0.52,
            );
          }
        }

        ctx.restore();
      }

      if (phase === 'animating' && elapsed >= ANIMATION_DURATION_MS) {
        triggerAnimationCompletionOnce();
        return;
      }

      if (typeof requestAnimationFrame !== 'undefined') {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    if (typeof requestAnimationFrame !== 'undefined') {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      cancelled = true;
      if (rafId && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
      }
      if (fallbackTimerId !== null) {
        clearTimeout(fallbackTimerId);
      }
    };
  }, [phase, roundIndex, effectiveTotalRounds, lastOutcome, stateBundle]);

  return (
    <canvas
      ref={canvasRef}
      className="cf-stage-canvas"
      aria-label="Midway Hoops carnival basketball stage"
    />
  );
};
