let muted = false;
let sharedCtx: AudioContext | null = null;

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function getAudioContext(): AudioContext | null {
  if (muted) return null;
  if (!sharedCtx) {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  options: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    durationSec: number;
    gainPeak: number;
    startOffsetSec?: number;
  },
): void {
  const now = ctx.currentTime + (options.startOffsetSec ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options.type;
  osc.frequency.setValueAtTime(options.freqStart, now);
  if (options.freqEnd !== undefined && options.freqEnd !== options.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(1, options.freqEnd),
      now + options.durationSec,
    );
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(options.gainPeak, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + options.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + options.durationSec + 0.01);
}

function playNoiseBurst(
  ctx: AudioContext,
  options: {
    durationSec: number;
    gainPeak: number;
    filterType: BiquadFilterType;
    filterFreqStart: number;
    filterFreqEnd?: number;
    startOffsetSec?: number;
  },
): void {
  const now = ctx.currentTime + (options.startOffsetSec ?? 0);
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * options.durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.frequency.setValueAtTime(options.filterFreqStart, now);
  if (options.filterFreqEnd !== undefined && options.filterFreqEnd !== options.filterFreqStart) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(20, options.filterFreqEnd),
      now + options.durationSec,
    );
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(options.gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + options.durationSec);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  source.start(now);
  source.stop(now + options.durationSec + 0.01);
}

export function setMuted(nextMuted: boolean): void {
  muted = nextMuted;
}

export function isMuted(): boolean {
  return muted;
}

export function unlockAudio(): void {
  if (!sharedCtx) {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return;
    try {
      sharedCtx = new Ctor();
    } catch {
      return;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
}

export function playMove(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, {
    type: 'triangle',
    freqStart: 220,
    freqEnd: 110,
    durationSec: 0.065,
    gainPeak: 0.18,
  });
}

export function playCapture(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, {
    type: 'triangle',
    freqStart: 280,
    freqEnd: 95,
    durationSec: 0.09,
    gainPeak: 0.24,
  });
  playNoiseBurst(ctx, {
    durationSec: 0.06,
    gainPeak: 0.14,
    filterType: 'bandpass',
    filterFreqStart: 1200,
  });
}

export function playTick(urgent = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, {
    type: 'sine',
    freqStart: urgent ? 1120 : 840,
    freqEnd: urgent ? 880 : 660,
    durationSec: urgent ? 0.06 : 0.04,
    gainPeak: urgent ? 0.14 : 0.09,
  });
  if (urgent) {
    playTone(ctx, {
      type: 'sine',
      freqStart: 1320,
      freqEnd: 980,
      durationSec: 0.05,
      gainPeak: 0.1,
      startOffsetSec: 0.075,
    });
  }
}

export function playSwish(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playNoiseBurst(ctx, {
    durationSec: 0.22,
    gainPeak: 0.2,
    filterType: 'bandpass',
    filterFreqStart: 2800,
    filterFreqEnd: 950,
  });
}

export function playRimClank(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, {
    type: 'square',
    freqStart: 420,
    freqEnd: 310,
    durationSec: 0.14,
    gainPeak: 0.12,
  });
  playTone(ctx, {
    type: 'triangle',
    freqStart: 675,
    freqEnd: 510,
    durationSec: 0.18,
    gainPeak: 0.14,
  });
}

export function playBellDing(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const partials = [
    { freq: 1046.5, gain: 0.22, dur: 0.85 },
    { freq: 2093.0, gain: 0.12, dur: 0.65 },
    { freq: 3136.0, gain: 0.07, dur: 0.45 },
  ];
  for (const p of partials) {
    playTone(ctx, {
      type: 'sine',
      freqStart: p.freq,
      durationSec: p.dur,
      gainPeak: p.gain,
    });
  }
}

export function playCorkPop(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, {
    type: 'sine',
    freqStart: 180,
    freqEnd: 740,
    durationSec: 0.075,
    gainPeak: 0.22,
  });
  playNoiseBurst(ctx, {
    durationSec: 0.04,
    gainPeak: 0.16,
    filterType: 'highpass',
    filterFreqStart: 900,
    startOffsetSec: 0.03,
  });
}

export function playGallop(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const beats = [0, 0.09, 0.19];
  beats.forEach((offset, idx) => {
    playTone(ctx, {
      type: 'triangle',
      freqStart: 140 + idx * 15,
      freqEnd: 70,
      durationSec: 0.06,
      gainPeak: 0.18,
      startOffsetSec: offset,
    });
  });
}

export function playTicketChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(ctx, {
      type: 'sine',
      freqStart: freq,
      durationSec: 0.18,
      gainPeak: 0.13,
      startOffsetSec: idx * 0.065,
    });
  });
}

export function playBlunderBuzz(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, {
    type: 'sawtooth',
    freqStart: 155,
    freqEnd: 110,
    durationSec: 0.26,
    gainPeak: 0.14,
  });
  playTone(ctx, {
    type: 'sawtooth',
    freqStart: 148,
    freqEnd: 105,
    durationSec: 0.26,
    gainPeak: 0.1,
    startOffsetSec: 0.03,
  });
}
