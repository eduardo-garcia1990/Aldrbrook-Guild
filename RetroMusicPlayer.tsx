// tslint:disable
/* eslint-disable */
import React, {useEffect, useRef, useState} from 'react';

export type RetroThemeId =
  | 'town'
  | 'overworld'
  | 'voyage'
  | 'dungeon'
  | 'battle'
  | 'boss'
  | 'victory'
  | 'ending';

export interface RetroMusicPlayerProps {
  readonly theme: RetroThemeId;
  readonly isPlaying: boolean;
  readonly isMuted?: boolean;
  readonly volume?: number;
}

interface ThemeSequence {
  readonly bpm: number;
  readonly leadWave: OscillatorType;
  readonly harmWave: OscillatorType;
  readonly leadGain: number;
  readonly harmGain: number;
  readonly bassGain: number;
  readonly drumGain: number;
  // MIDI note numbers (0 = rest) at 8th-note steps (32 steps = 4 bars)
  readonly lead: readonly number[];
  readonly harmony: readonly number[];
  readonly bass: readonly number[];
  // 0 = none, 1 = kick, 2 = snare, 3 = hi-hat, 4 = kick+hat
  readonly drums: readonly number[];
}

const midiToFreq = (midi: number): number =>
  440 * Math.pow(2, (midi - 69) / 12);

// 4 handcrafted, looping 16-bit fantasy RPG themes (32 eighth-note steps each)
const THEMES: Record<RetroThemeId, ThemeSequence> = {
  // Alderbrook Hearth: Cozy pastoral 16-bit village flute & harp in G major
  town: {
    bpm: 108,
    leadWave: 'triangle',
    harmWave: 'sine',
    leadGain: 0.2,
    harmGain: 0.1,
    bassGain: 0.16,
    drumGain: 0.03,
    lead: [
      79, 0, 81, 83, 86, 0, 83, 0, 81, 0, 79, 76, 74, 0, 0, 0,
      79, 0, 81, 83, 88, 0, 86, 83, 81, 0, 83, 81, 79, 0, 0, 0,
    ],
    harmony: [
      67, 71, 74, 71, 67, 71, 74, 71, 69, 72, 76, 72, 66, 69, 74, 69,
      67, 71, 74, 71, 64, 67, 71, 67, 69, 72, 74, 72, 67, 71, 74, 71,
    ],
    bass: [
      55, 0, 0, 0, 55, 0, 59, 0, 57, 0, 0, 0, 54, 0, 57, 0,
      55, 0, 0, 0, 52, 0, 55, 0, 57, 0, 54, 0, 55, 0, 0, 0,
    ],
    drums: [
      0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0,
      0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0,
    ],
  },

  // Frontier Horizon: Heroic 16-bit overworld adventure march in D major
  overworld: {
    bpm: 128,
    leadWave: 'square',
    harmWave: 'triangle',
    leadGain: 0.12,
    harmGain: 0.11,
    bassGain: 0.17,
    drumGain: 0.08,
    lead: [
      74, 0, 78, 81, 86, 0, 85, 81, 83, 0, 81, 78, 76, 0, 0, 0,
      74, 0, 78, 81, 88, 0, 86, 85, 81, 83, 81, 78, 74, 0, 0, 0,
    ],
    harmony: [
      62, 66, 69, 66, 62, 66, 69, 66, 67, 71, 74, 71, 64, 69, 73, 69,
      62, 66, 69, 66, 67, 71, 74, 71, 69, 73, 76, 73, 62, 66, 69, 66,
    ],
    bass: [
      50, 0, 50, 0, 57, 0, 50, 0, 55, 0, 55, 0, 57, 0, 52, 0,
      50, 0, 50, 0, 55, 0, 55, 0, 57, 0, 57, 52, 50, 0, 57, 0,
    ],
    drums: [
      1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 3, 1, 2, 0, 3, 0,
      1, 0, 3, 0, 2, 0, 3, 0, 1, 1, 3, 0, 2, 0, 2, 3,
    ],
  },

  // Windward Horizon: Soaring 16-bit Sailing Ship & Airship theme in F major
  voyage: {
    bpm: 138,
    leadWave: 'square',
    harmWave: 'triangle',
    leadGain: 0.13,
    harmGain: 0.11,
    bassGain: 0.17,
    drumGain: 0.09,
    lead: [
      77, 0, 81, 84, 89, 0, 86, 84, 81, 0, 84, 86, 84, 0, 0, 0,
      77, 0, 81, 84, 91, 0, 89, 86, 84, 86, 84, 81, 77, 0, 0, 0,
    ],
    harmony: [
      65, 69, 72, 69, 65, 69, 72, 69, 70, 74, 77, 74, 67, 72, 76, 72,
      65, 69, 72, 69, 70, 74, 77, 74, 67, 72, 76, 72, 65, 69, 72, 69,
    ],
    bass: [
      53, 0, 53, 0, 60, 0, 53, 0, 58, 0, 58, 0, 60, 0, 55, 0,
      53, 0, 53, 0, 58, 0, 58, 0, 60, 0, 60, 55, 53, 0, 60, 0,
    ],
    drums: [
      1, 0, 3, 0, 2, 0, 3, 3, 1, 0, 3, 1, 2, 0, 3, 0,
      1, 0, 3, 0, 2, 0, 3, 3, 1, 1, 3, 0, 2, 0, 2, 3,
    ],
  },

  // Shadowed Depths: Atmospheric 16-bit dungeon delve theme in E minor
  dungeon: {
    bpm: 118,
    leadWave: 'triangle',
    harmWave: 'square',
    leadGain: 0.16,
    harmGain: 0.06,
    bassGain: 0.19,
    drumGain: 0.06,
    lead: [
      76, 0, 75, 76, 79, 0, 76, 0, 74, 0, 71, 72, 71, 0, 0, 0,
      76, 0, 79, 83, 81, 0, 79, 76, 75, 0, 71, 75, 76, 0, 0, 0,
    ],
    harmony: [
      64, 67, 71, 67, 64, 67, 71, 67, 62, 66, 71, 66, 59, 63, 66, 63,
      64, 67, 71, 67, 60, 64, 69, 64, 59, 63, 66, 63, 64, 67, 71, 67,
    ],
    bass: [
      40, 0, 47, 0, 40, 0, 43, 0, 42, 0, 47, 0, 35, 0, 42, 0,
      40, 0, 47, 0, 45, 0, 48, 0, 47, 0, 35, 0, 40, 0, 47, 0,
    ],
    drums: [
      1, 0, 3, 0, 0, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 0,
      1, 0, 3, 0, 0, 0, 3, 0, 1, 0, 2, 0, 1, 0, 3, 0,
    ],
  },

  // Steel & Valor: Crisp, upbeat classic 16-bit RPG battle theme in A minor
  battle: {
    bpm: 152,
    leadWave: 'square',
    harmWave: 'sawtooth',
    leadGain: 0.12,
    harmGain: 0.06,
    bassGain: 0.19,
    drumGain: 0.11,
    lead: [
      69, 72, 76, 0, 79, 76, 74, 72, 76, 0, 74, 72, 71, 0, 69, 0,
      69, 72, 76, 79, 81, 0, 79, 76, 74, 76, 79, 76, 74, 71, 69, 0,
    ],
    harmony: [
      64, 0, 69, 0, 72, 0, 69, 0, 65, 0, 69, 0, 64, 0, 68, 0,
      64, 0, 69, 0, 72, 0, 69, 0, 62, 0, 65, 0, 64, 68, 71, 0,
    ],
    bass: [
      45, 45, 57, 45, 45, 45, 57, 45, 41, 41, 53, 41, 40, 40, 52, 40,
      45, 45, 57, 45, 48, 48, 60, 48, 43, 43, 55, 43, 40, 44, 47, 52,
    ],
    drums: [
      4, 3, 2, 3, 4, 3, 2, 3, 4, 3, 2, 3, 4, 1, 2, 2,
      4, 3, 2, 3, 4, 3, 2, 3, 4, 1, 2, 3, 1, 2, 2, 2,
    ],
  },

  // Cinder Monarch: Intense driving 16-bit Boss Shrine showdown in D minor
  boss: {
    bpm: 168,
    leadWave: 'sawtooth',
    harmWave: 'square',
    leadGain: 0.12,
    harmGain: 0.08,
    bassGain: 0.21,
    drumGain: 0.14,
    lead: [
      74, 0, 75, 74, 77, 0, 81, 79, 77, 75, 74, 72, 73, 0, 76, 0,
      74, 77, 81, 0, 82, 81, 79, 77, 76, 79, 77, 76, 74, 0, 73, 0,
    ],
    harmony: [
      62, 65, 69, 65, 62, 65, 69, 65, 63, 67, 70, 67, 61, 64, 69, 64,
      62, 65, 69, 65, 67, 70, 74, 70, 64, 69, 73, 69, 62, 65, 61, 64,
    ],
    bass: [
      38, 50, 38, 50, 38, 50, 38, 50, 39, 51, 39, 51, 37, 49, 45, 49,
      38, 50, 38, 50, 43, 55, 43, 55, 45, 57, 45, 57, 38, 50, 45, 37,
    ],
    drums: [
      4, 1, 2, 3, 4, 1, 2, 1, 4, 1, 2, 3, 4, 2, 2, 2,
      4, 1, 2, 3, 4, 1, 2, 1, 4, 2, 1, 2, 4, 2, 2, 2,
    ],
  },

  // Triumph of Four: Classic 16-bit SNES RPG Victory Fanfare & Bouncy Celebration Loop in C major
  victory: {
    bpm: 146,
    leadWave: 'square',
    harmWave: 'triangle',
    leadGain: 0.14,
    harmGain: 0.11,
    bassGain: 0.17,
    drumGain: 0.1,
    lead: [
      84, 84, 84, 0, 84, 0, 80, 0, 82, 0, 84, 0, 82, 84, 0, 0,
      79, 81, 83, 84, 88, 0, 86, 84, 83, 84, 86, 88, 84, 0, 0, 0,
    ],
    harmony: [
      72, 76, 79, 0, 76, 0, 72, 0, 74, 0, 76, 0, 74, 76, 0, 0,
      71, 72, 74, 76, 79, 0, 77, 76, 74, 76, 79, 83, 76, 0, 0, 0,
    ],
    bass: [
      48, 0, 48, 0, 48, 0, 44, 0, 46, 0, 48, 0, 46, 48, 0, 55,
      48, 0, 55, 0, 53, 0, 55, 0, 50, 0, 55, 0, 48, 0, 55, 0,
    ],
    drums: [
      4, 2, 2, 0, 4, 0, 1, 0, 2, 0, 4, 0, 2, 4, 3, 0,
      4, 0, 3, 0, 2, 0, 3, 1, 4, 0, 2, 3, 4, 2, 2, 0,
    ],
  },

  // Crown of Alderbrook: Majestic 16-bit Ending Fanfare & Epilogue Anthem in G major
  ending: {
    bpm: 124,
    leadWave: 'square',
    harmWave: 'triangle',
    leadGain: 0.14,
    harmGain: 0.12,
    bassGain: 0.18,
    drumGain: 0.09,
    lead: [
      79, 0, 83, 86, 91, 0, 90, 86, 88, 0, 86, 83, 86, 0, 0, 0,
      84, 0, 86, 88, 91, 0, 93, 91, 90, 0, 86, 90, 91, 0, 0, 0,
    ],
    harmony: [
      67, 71, 74, 79, 71, 74, 79, 74, 72, 76, 79, 76, 71, 74, 79, 74,
      72, 76, 79, 84, 71, 74, 79, 74, 69, 74, 78, 74, 67, 71, 74, 79,
    ],
    bass: [
      43, 0, 55, 0, 47, 0, 55, 0, 48, 0, 55, 0, 47, 0, 55, 0,
      48, 0, 60, 0, 43, 0, 55, 0, 50, 0, 57, 0, 43, 0, 55, 0,
    ],
    drums: [
      4, 0, 3, 0, 2, 0, 3, 3, 4, 0, 3, 1, 2, 0, 2, 3,
      4, 0, 3, 0, 2, 0, 3, 3, 4, 1, 2, 3, 4, 2, 2, 0,
    ],
  },
};

const UNLOCK_EVENTS = [
  'pointerdown',
  'mousedown',
  'keydown',
  'touchstart',
  'touchend',
  'click',
] as const;

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function kickstartSilentMusicAudio(ctx: AudioContext): void {
  try {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore silent buffer unlock errors.
  }
}

/**
 * Dynamic 16-bit procedural Web Audio soundtrack engine.
 * Seamlessly transitions between Town, Overworld, Battle, and Boss themes
 * with zero external audio fetches, instant theme switches, and mobile-safe autoplay unlock.
 */
export function RetroMusicPlayer({
  theme,
  isPlaying,
  isMuted = false,
  volume = 0.2,
}: RetroMusicPlayerProps): React.ReactElement | null {
  const [platformMuted, setPlatformMuted] = useState(false);
  const effectiveMuted = isMuted || platformMuted;

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const noiseBufRef = useRef<AudioBuffer | null>(null);
  const timerRef = useRef<number | null>(null);
  const unlockCleanupRef = useRef<(() => void) | null>(null);

  const stepRef = useRef(0);
  const nextNoteTimeRef = useRef(0);
  const themeRef = useRef<RetroThemeId>(theme);
  const isPlayingRef = useRef(isPlaying);
  const mutedRef = useRef(effectiveMuted);
  const volumeRef = useRef(volume);

  isPlayingRef.current = isPlaying;
  mutedRef.current = effectiveMuted;
  volumeRef.current = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.2));

  // Sync with host playground-mute events
  useEffect(() => {
    const onPlatformMute = (e: Event) => {
      const ce = e as CustomEvent<{muted?: boolean}>;
      if (typeof ce.detail?.muted === 'boolean') {
        setPlatformMuted(ce.detail.muted);
      }
    };
    window.addEventListener('playground-mute', onPlatformMute);
    return () => window.removeEventListener('playground-mute', onPlatformMute);
  }, []);

  const ensureContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (ctxRef.current && ctxRef.current.state !== 'closed') {
      return ctxRef.current;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      const now = Math.max(0, ctx.currentTime);
      master.gain.setValueAtTime(
        mutedRef.current || !isPlayingRef.current ? 0 : volumeRef.current,
        now,
      );
      master.connect(ctx.destination);

      // Shared short white-noise buffer for crisp 16-bit snare & hi-hat
      const len = Math.floor(ctx.sampleRate * 0.14);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }

      ctxRef.current = ctx;
      masterGainRef.current = master;
      noiseBufRef.current = buf;
      return ctx;
    } catch {
      return null;
    }
  };

  const attachUnlock = () => {
    if (typeof window === 'undefined' || unlockCleanupRef.current) return;
    const cleanup = () => {
      for (const ev of UNLOCK_EVENTS) {
        window.removeEventListener(ev, unlock, true);
      }
      if (unlockCleanupRef.current === cleanup) {
        unlockCleanupRef.current = null;
      }
    };
    const unlock = () => {
      if (isDocumentHidden()) return;
      // Synchronously create and unlock AudioContext inside the user's very first click/tap/keypress
      // so mobile Safari & Chrome never block music when gameplay begins right after!
      const ctx = ensureContext();
      if (!ctx || ctx.state === 'closed') {
        cleanup();
        return;
      }
      kickstartSilentMusicAudio(ctx);
      const master = masterGainRef.current;
      if (master) {
        const shouldSound = isPlayingRef.current && !mutedRef.current;
        master.gain.setValueAtTime(
          shouldSound ? volumeRef.current : 0,
          Math.max(0, ctx.currentTime),
        );
      }
      if (ctx.state !== 'running') {
        void ctx
          .resume()
          .then(() => {
            if (ctx.state === 'running') {
              nextNoteTimeRef.current = ctx.currentTime + 0.04;
              cleanup();
            }
          })
          .catch(() => {});
      } else {
        nextNoteTimeRef.current = ctx.currentTime + 0.04;
        cleanup();
      }
    };
    unlockCleanupRef.current = cleanup;
    for (const ev of UNLOCK_EVENTS) {
      window.addEventListener(ev, unlock, {passive: true, capture: true});
    }
  };

  const scheduleTone = (
    ctx: AudioContext,
    out: GainNode,
    at: number,
    midi: number,
    dur: number,
    wave: OscillatorType,
    peak: number,
    cutoffHz: number,
  ) => {
    if (midi <= 0 || dur <= 0 || peak <= 0) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(midiToFreq(midi), at);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, at);

    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);

    osc.start(at);
    osc.stop(at + dur + 0.02);
  };

  const scheduleDrum = (
    ctx: AudioContext,
    out: GainNode,
    at: number,
    code: number,
    gainScale: number,
  ) => {
    if (code <= 0 || gainScale <= 0) return;
    // Kick (code 1 or 4)
    if (code === 1 || code === 4) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, at);
      osc.frequency.exponentialRampToValueAtTime(42, at + 0.09);
      g.gain.setValueAtTime(gainScale * 1.4, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(at);
      osc.stop(at + 0.12);
    }
    // Snare (code 2) or Hi-hat (code 3 or 4)
    const buf = noiseBufRef.current;
    if (buf && (code === 2 || code === 3 || code === 4)) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const isSnare = code === 2;
      filter.type = isSnare ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(isSnare ? 1400 : 5200, at);
      const dur = isSnare ? 0.1 : 0.045;
      g.gain.setValueAtTime(gainScale * (isSnare ? 0.85 : 0.42), at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(at);
      src.stop(at + dur + 0.01);
    }
  };

  // Smooth fade-dip & bar reset when transitioning between Town / Overworld / Battle / Boss
  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    stepRef.current = 0;

    const ctx = ctxRef.current;
    const master = masterGainRef.current;
    if (ctx && master && ctx.state === 'running' && !mutedRef.current && isPlayingRef.current) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0.001, now + 0.14);
      master.gain.linearRampToValueAtTime(volumeRef.current, now + 0.32);
      nextNoteTimeRef.current = now + 0.15;
    }
  }, [theme]);

  // Eagerly attach capture-phase first-gesture Web Audio unlock immediately on mount
  useEffect(() => {
    attachUnlock();
  }, []);

  // Smooth master gain updates on volume/mute/play changes
  useEffect(() => {
    const shouldPlay = isPlaying && !effectiveMuted && !isDocumentHidden();
    const ctx = shouldPlay ? ensureContext() : ctxRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master || ctx.state === 'closed') {
      if (shouldPlay) attachUnlock();
      return;
    }

    const now = Math.max(0, ctx.currentTime);
    const target = shouldPlay ? volumeRef.current : 0;
    master.gain.setTargetAtTime(target, now, 0.035);

    if (shouldPlay) {
      if (ctx.state !== 'running') {
        attachUnlock();
        void ctx
          .resume()
          .then(() => {
            if (ctx.state === 'running') {
              nextNoteTimeRef.current = ctx.currentTime + 0.04;
              unlockCleanupRef.current?.();
            }
          })
          .catch(() => {});
      } else if (nextNoteTimeRef.current < ctx.currentTime) {
        nextNoteTimeRef.current = ctx.currentTime + 0.04;
      }
    } else if (effectiveMuted && ctx.state === 'running') {
      void ctx.suspend().catch(() => {});
    }
  }, [isPlaying, effectiveMuted, volume]);

  // Lookahead Web Audio scheduler loop (sample-accurate 16-bit timing)
  useEffect(() => {
    const tick = () => {
      const ctx = ctxRef.current;
      const master = masterGainRef.current;
      if (
        !ctx ||
        !master ||
        ctx.state !== 'running' ||
        !isPlayingRef.current ||
        mutedRef.current ||
        isDocumentHidden()
      ) {
        return;
      }

      const seq = THEMES[themeRef.current];
      const stepSec = 60 / seq.bpm / 2; // 8th-note grid
      const lookahead = 0.16;

      if (nextNoteTimeRef.current < ctx.currentTime - 0.1) {
        nextNoteTimeRef.current = ctx.currentTime + 0.03;
      }

      while (nextNoteTimeRef.current < ctx.currentTime + lookahead) {
        const idx = stepRef.current % seq.lead.length;
        const at = nextNoteTimeRef.current;

        const leadNote = seq.lead[idx];
        const harmNote = seq.harmony[idx];
        const bassNote = seq.bass[idx];
        const drumCode = seq.drums[idx];

        if (leadNote > 0) {
          // Slight legato sustain if the following step is a rest
          const nextIsRest = seq.lead[(idx + 1) % seq.lead.length] === 0;
          scheduleTone(
            ctx,
            master,
            at,
            leadNote,
            stepSec * (nextIsRest ? 1.65 : 0.88),
            seq.leadWave,
            seq.leadGain,
            themeRef.current === 'boss' ? 3200 : 2600,
          );
        }
        if (harmNote > 0) {
          scheduleTone(
            ctx,
            master,
            at,
            harmNote,
            stepSec * 0.78,
            seq.harmWave,
            seq.harmGain,
            1900,
          );
        }
        if (bassNote > 0) {
          scheduleTone(
            ctx,
            master,
            at,
            bassNote,
            stepSec * 0.85,
            'triangle',
            seq.bassGain,
            900,
          );
        }
        if (drumCode > 0) {
          scheduleDrum(ctx, master, at, drumCode, seq.drumGain);
        }

        stepRef.current = (idx + 1) % seq.lead.length;
        nextNoteTimeRef.current += stepSec;
      }
    };

    const id = window.setInterval(tick, 45);
    timerRef.current = id;

    const onVis = () => {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state === 'closed') return;
      if (document.hidden) {
        if (ctx.state === 'running') void ctx.suspend().catch(() => {});
      } else if (isPlayingRef.current && !mutedRef.current) {
        void ctx
          .resume()
          .then(() => {
            nextNoteTimeRef.current = ctx.currentTime + 0.05;
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(id);
      timerRef.current = null;
      document.removeEventListener('visibilitychange', onVis);
      unlockCleanupRef.current?.();
      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        void ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
        masterGainRef.current = null;
      }
    };
  }, []);

  return null;
}

export default RetroMusicPlayer;
