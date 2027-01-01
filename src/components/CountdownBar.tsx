import React, { useEffect, useRef, useState } from 'react';

export interface CountdownBarProps {
  roundIndex: number;
  totalMs: number;
  active: boolean;
  frozenRemainingMs?: number | null;
  onTickSecond?: (wholeSecondsLeft: number) => void;
  onTimeout: () => void;
}

export const CountdownBar: React.FC<CountdownBarProps> = ({
  roundIndex,
  totalMs,
  active,
  frozenRemainingMs = null,
  onTickSecond,
  onTimeout,
}) => {
  const safeTotalMs = Math.max(0, totalMs);
  const [remainingMs, setRemainingMs] = useState<number>(safeTotalMs);

  const onTickSecondRef = useRef(onTickSecond);
  onTickSecondRef.current = onTickSecond;

  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  const timedOutRoundRef = useRef<number | null>(null);
  const lastTickedSecondRef = useRef<number | null>(null);

  useEffect(() => {
    timedOutRoundRef.current = null;
    lastTickedSecondRef.current = null;
    if (!active) {
      setRemainingMs(
        typeof frozenRemainingMs === 'number'
          ? Math.max(0, Math.min(safeTotalMs, frozenRemainingMs))
          : safeTotalMs,
      );
    } else {
      setRemainingMs(safeTotalMs);
    }
  }, [roundIndex, safeTotalMs]);

  useEffect(() => {
    if (!active) {
      if (typeof frozenRemainingMs === 'number') {
        setRemainingMs(Math.max(0, Math.min(safeTotalMs, frozenRemainingMs)));
      }
      return;
    }

    if (safeTotalMs <= 0) {
      setRemainingMs(0);
      if (timedOutRoundRef.current !== roundIndex) {
        timedOutRoundRef.current = roundIndex;
        onTimeoutRef.current();
      }
      return;
    }

    let cancelled = false;
    const startPerfMs = performance.now();
    lastTickedSecondRef.current = null;
    setRemainingMs(safeTotalMs);

    let rafId = 0;

    const tick = (nowPerfMs: number) => {
      if (cancelled) return;
      const elapsed = Math.max(0, nowPerfMs - startPerfMs);
      const nextRemaining = Math.max(0, safeTotalMs - elapsed);
      setRemainingMs(nextRemaining);

      if (nextRemaining > 0) {
        const wholeSecondsLeft = Math.ceil(nextRemaining / 1000);
        if (
          wholeSecondsLeft >= 1 &&
          wholeSecondsLeft <= 3 &&
          lastTickedSecondRef.current !== wholeSecondsLeft
        ) {
          lastTickedSecondRef.current = wholeSecondsLeft;
          onTickSecondRef.current?.(wholeSecondsLeft);
        }
        rafId = window.requestAnimationFrame(tick);
      } else if (timedOutRoundRef.current !== roundIndex) {
        timedOutRoundRef.current = roundIndex;
        onTimeoutRef.current();
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [active, roundIndex, safeTotalMs]);

  const displayedMs =
    !active && typeof frozenRemainingMs === 'number'
      ? Math.max(0, Math.min(safeTotalMs, frozenRemainingMs))
      : remainingMs;

  const pct = safeTotalMs > 0 ? Math.max(0, Math.min(100, (displayedMs / safeTotalMs) * 100)) : 0;

  let fillClass = 'cf-countdown-fill';
  if (displayedMs <= 1500) {
    fillClass = 'cf-countdown-fill is-crimson';
  } else if (displayedMs <= 3000) {
    fillClass = 'cf-countdown-fill is-amber';
  }

  return (
    <div className="cf-countdown-wrap" role="timer" aria-label="Round countdown timer">
      <div
        className="cf-countdown-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={safeTotalMs}
        aria-valuenow={Math.round(displayedMs)}
      >
        <div className={fillClass} style={{ width: `${pct.toFixed(2)}%` }} />
      </div>
      <span className="cf-countdown-label">{(displayedMs / 1000).toFixed(1)}s</span>
    </div>
  );
};
