/**
 * Procedural Web Audio API Fairground Carousel Waltz ("The Grandmaster Calliope").
 * Zero external audio assets — synthesizes a warm 3/4 twilight carnival organ melody,
 * bouncy oom-pah-pah waltz accompaniment, and delicate glockenspiel sparkles.
 */

const TEMPO_BPM = 136; // Classic cheerful carousel waltz feel (quarter notes)
const STEP_SEC = 60 / TEMPO_BPM / 2; // Eighth-note resolution (6 steps per 3/4 measure)
const LOOKAHEAD_MS = 90;
const SCHEDULE_AHEAD_SEC = 0.28;

// Note name -> Hz lookup for our waltz range
const NOTE_HZ: Record<string, number> = {
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  Ab4: 415.3,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
};

interface MelodyEvent {
  note: string;
  /** Duration in eighth-note steps */
  steps: number;
  /** Optional glockenspiel sparkle an octave up */
  sparkle?: boolean;
}

interface WaltzBar {
  bass: string;
  chord: [string, string];
  /** Map from step index (0..5) within the 3/4 measure to a melody note */
  melody: Partial<Record<number, MelodyEvent>>;
}

/**
 * 16-bar original twilight carnival carousel waltz in C major (3/4 time).
 * 6 eighth-note steps per bar:
 *   Beat 1 = steps 0-1 (Oom: bass)
 *   Beat 2 = steps 2-3 (Pah: chord)
 *   Beat 3 = steps 4-5 (Pah: chord)
 */
const WALTZ_SCORE: WaltzBar[] = [
  // Phrase A (bars 1-4): Bright welcoming carousel motif
  {
    bass: 'C3',
    chord: ['E4', 'G4'],
    melody: {
      0: { note: 'G4', steps: 2 },
      2: { note: 'C5', steps: 2, sparkle: true },
      4: { note: 'E5', steps: 2 },
    },
  },
  {
    bass: 'G2',
    chord: ['D4', 'G4'],
    melody: {
      0: { note: 'D5', steps: 3 },
      3: { note: 'E5', steps: 1 },
      4: { note: 'D5', steps: 2 },
    },
  },
  {
    bass: 'A2',
    chord: ['E4', 'A4'],
    melody: {
      0: { note: 'C5', steps: 2 },
      2: { note: 'A4', steps: 2 },
      4: { note: 'C5', steps: 2 },
    },
  },
  {
    bass: 'G2',
    chord: ['D4', 'G4'],
    melody: {
      0: { note: 'B4', steps: 4 },
      4: { note: 'G4', steps: 2 },
    },
  },

  // Phrase A' (bars 5-8): Playful rising answer
  {
    bass: 'F3',
    chord: ['C4', 'A4'],
    melody: {
      0: { note: 'A4', steps: 2 },
      2: { note: 'C5', steps: 2, sparkle: true },
      4: { note: 'F5', steps: 2 },
    },
  },
  {
    bass: 'C3',
    chord: ['E4', 'G4'],
    melody: {
      0: { note: 'E5', steps: 3 },
      3: { note: 'D5', steps: 1 },
      4: { note: 'C5', steps: 2 },
    },
  },
  {
    bass: 'D3',
    chord: ['F4', 'A4'],
    melody: {
      0: { note: 'D5', steps: 2 },
      2: { note: 'A4', steps: 2 },
      4: { note: 'B4', steps: 2 },
    },
  },
  {
    bass: 'G2',
    chord: ['D4', 'G4'],
    melody: {
      0: { note: 'G4', steps: 4, sparkle: true },
      4: { note: 'G4', steps: 2 },
    },
  },

  // Phrase B (bars 9-12): Twirling Ferris-wheel lift
  {
    bass: 'C3',
    chord: ['E4', 'G4'],
    melody: {
      0: { note: 'E5', steps: 2, sparkle: true },
      2: { note: 'G5', steps: 2 },
      4: { note: 'E5', steps: 2 },
    },
  },
  {
    bass: 'F3',
    chord: ['C4', 'A4'],
    melody: {
      0: { note: 'F5', steps: 2 },
      2: { note: 'A5', steps: 2, sparkle: true },
      4: { note: 'F5', steps: 2 },
    },
  },
  {
    bass: 'D3',
    chord: ['Fs4', 'A4'],
    melody: {
      0: { note: 'E5', steps: 2 },
      2: { note: 'D5', steps: 2 },
      4: { note: 'C5', steps: 2 },
    },
  },
  {
    bass: 'G2',
    chord: ['D4', 'G4'],
    melody: {
      0: { note: 'D5', steps: 4 },
      4: { note: 'B4', steps: 2 },
    },
  },

  // Phrase C (bars 13-16): Warm nostalgic carnival cadence
  {
    bass: 'A2',
    chord: ['E4', 'A4'],
    melody: {
      0: { note: 'C5', steps: 2 },
      2: { note: 'E5', steps: 2, sparkle: true },
      4: { note: 'D5', steps: 2 },
    },
  },
  {
    bass: 'F3',
    chord: ['C4', 'A4'],
    melody: {
      0: { note: 'C5', steps: 2 },
      2: { note: 'A4', steps: 2 },
      4: { note: 'C5', steps: 2 },
    },
  },
  {
    bass: 'G2',
    chord: ['D4', 'G4'],
    melody: {
      0: { note: 'B4', steps: 2 },
      2: { note: 'D5', steps: 2 },
      4: { note: 'B4', steps: 2 },
    },
  },
  {
    bass: 'C3',
    chord: ['E4', 'G4'],
    melody: {
      0: { note: 'C5', steps: 5, sparkle: true },
    },
  },
];

const STEPS_PER_BAR = 6;
const TOTAL_STEPS = WALTZ_SCORE.length * STEPS_PER_BAR;

const NORMAL_VOLUME = 0.13;
const DUCKED_VOLUME = 0.055;

let musicCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let warmFilter: BiquadFilterNode | null = null;
let schedulerId: ReturnType<typeof setInterval> | null = null;
let playing = false;
let ducked = false;
let nextStepTime = 0;
let currentStep = 0;

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function ensureGraph(): { ctx: AudioContext; destination: AudioNode } | null {
  if (!musicCtx) {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      musicCtx = new Ctor();
    } catch {
      return null;
    }
  }

  if (!masterGain || !warmFilter) {
    try {
      warmFilter = musicCtx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.setValueAtTime(2400, musicCtx.currentTime);
      warmFilter.Q.setValueAtTime(0.7, musicCtx.currentTime);

      masterGain = musicCtx.createGain();
      masterGain.gain.setValueAtTime(0.0001, musicCtx.currentTime);

      warmFilter.connect(masterGain);
      masterGain.connect(musicCtx.destination);
    } catch {
      return null;
    }
  }

  return { ctx: musicCtx, destination: warmFilter };
}

function targetVolume(): number {
  return ducked ? DUCKED_VOLUME : NORMAL_VOLUME;
}

function scheduleCalliopeNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  durationSec: number,
  gainPeak: number,
): void {
  // Blended flute-like organ: fundamental triangle + gently detuned sine pipe
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const env = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);

  osc2.type = 'sine';
  // Slight warm carousel-pipe chorus detune (+5 cents)
  osc2.frequency.setValueAtTime(freq * 1.003, startTime);

  const attack = Math.min(0.03, durationSec * 0.2);
  const release = Math.min(0.08, durationSec * 0.35);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainPeak, startTime + attack);
  env.gain.setValueAtTime(gainPeak * 0.85, Math.max(startTime + attack, startTime + durationSec - release));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc1.connect(env);
  osc2.connect(env);
  env.connect(dest);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + durationSec + 0.02);
  osc2.stop(startTime + durationSec + 0.02);
}

function scheduleBassNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const dur = STEP_SEC * 1.85;

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, startTime);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(0.24, startTime + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  osc.connect(env);
  env.connect(dest);

  osc.start(startTime);
  osc.stop(startTime + dur + 0.02);
}

function scheduleChordPah(
  ctx: AudioContext,
  dest: AudioNode,
  notes: [string, string],
  startTime: number,
): void {
  const dur = STEP_SEC * 1.15;
  for (const name of notes) {
    const freq = NOTE_HZ[name];
    if (!freq) continue;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.085, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(env);
    env.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }
}

function scheduleSparkle(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const dur = 0.28;

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 2, startTime);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(0.055, startTime + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  osc.connect(env);
  env.connect(dest);

  osc.start(startTime);
  osc.stop(startTime + dur + 0.02);
}

function scheduleStep(ctx: AudioContext, dest: AudioNode, stepIndex: number, time: number): void {
  const barIndex = Math.floor(stepIndex / STEPS_PER_BAR) % WALTZ_SCORE.length;
  const stepInBar = stepIndex % STEPS_PER_BAR;
  const bar = WALTZ_SCORE[barIndex];

  // Oom-pah-pah accompaniment
  if (stepInBar === 0) {
    const bassFreq = NOTE_HZ[bar.bass];
    if (bassFreq) {
      scheduleBassNote(ctx, dest, bassFreq, time);
    }
  } else if (stepInBar === 2 || stepInBar === 4) {
    scheduleChordPah(ctx, dest, bar.chord, time);
  }

  // Calliope lead melody
  const melodyEvent = bar.melody[stepInBar];
  if (melodyEvent) {
    const freq = NOTE_HZ[melodyEvent.note];
    if (freq) {
      const dur = Math.max(0.12, melodyEvent.steps * STEP_SEC * 0.92);
      scheduleCalliopeNote(ctx, dest, freq, time, dur, 0.16);
      if (melodyEvent.sparkle) {
        scheduleSparkle(ctx, dest, freq, time);
      }
    }
  }
}

function tickScheduler(): void {
  if (!playing || !musicCtx || !warmFilter) return;
  if (musicCtx.state === 'suspended') {
    musicCtx.resume().catch(() => {});
    return;
  }

  // Prevent huge catch-up bursts if browser tab was backgrounded
  if (nextStepTime < musicCtx.currentTime - 0.5) {
    nextStepTime = musicCtx.currentTime + 0.05;
  }

  while (nextStepTime < musicCtx.currentTime + SCHEDULE_AHEAD_SEC) {
    scheduleStep(musicCtx, warmFilter, currentStep, nextStepTime);
    nextStepTime += STEP_SEC;
    currentStep = (currentStep + 1) % TOTAL_STEPS;
  }
}

export function startFairMusic(): boolean {
  const graph = ensureGraph();
  if (!graph) return false;

  const { ctx } = graph;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  if (masterGain) {
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.linearRampToValueAtTime(targetVolume(), now + 0.35);
  }

  if (playing) {
    return true;
  }

  playing = true;
  nextStepTime = ctx.currentTime + 0.06;
  tickScheduler();
  schedulerId = setInterval(tickScheduler, LOOKAHEAD_MS);
  return true;
}

export function stopFairMusic(): void {
  playing = false;
  if (schedulerId !== null) {
    clearInterval(schedulerId);
    schedulerId = null;
  }
  if (musicCtx && masterGain) {
    const now = musicCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
  }
}

export function setFairMusicDucked(shouldDuck: boolean): void {
  ducked = shouldDuck;
  if (playing && musicCtx && masterGain) {
    const now = musicCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.linearRampToValueAtTime(targetVolume(), now + 0.3);
  }
}

export function isFairMusicPlaying(): boolean {
  return playing;
}

/** Test-only reset helper to clean up singleton state between unit tests. */
export function _resetFairMusicForTest(): void {
  stopFairMusic();
  ducked = false;
  currentStep = 0;
  nextStepTime = 0;
  musicCtx = null;
  masterGain = null;
  warmFilter = null;
}
