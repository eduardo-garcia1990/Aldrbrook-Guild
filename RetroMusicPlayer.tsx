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

interface ActiveVoice {
  source: AudioScheduledSourceNode;
  cleanupNodes: AudioNode[];
}

interface MusicDeck {
  readonly id: 0 | 1;
  gainNode: GainNode;
  theme: RetroThemeId;
  step: number;
  nextNoteTime: number;
  active: boolean;
  stopAfterTime: number; // Infinity while playing, finite ctx time while fading out
  voices: Set<ActiveVoice>;
}

const midiToFreq = (midi: number): number =>
  440 * Math.pow(2, (midi - 69) / 12);

// 8 handcrafted, looping 16-bit fantasy RPG themes (32 eighth-note steps each)
const THEMES: Record<RetroThemeId, ThemeSequence> = {
  // Alderbrook Hearth: Cozy pastoral 16-bit village flute & harp in G major (also Start Screen title theme)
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

const UNLOCK_EVENTS = ['pointerdown', 'keydown'] as const;
const MIN_GAIN = 0.0001;

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function isCombatTheme(t: RetroThemeId): boolean {
  return t === 'battle' || t === 'boss';
}

function isFanfareOrTitleTheme(t: RetroThemeId): boolean {
  return t === 'victory' || t === 'ending' || t === 'town';
}

/**
 * Selects a smooth 300-500ms crossfade duration for ambient/exploration swaps.
 * Combat -> Victory / Ending / Title transitions use a dedicated sequential
 * fade-out-first handoff so Battle/Boss loops never overlap fanfare or title music.
 */
function getCrossfadeSeconds(
  fromTheme: RetroThemeId,
  toTheme: RetroThemeId,
): number {
  if (isCombatTheme(toTheme) || isCombatTheme(fromTheme)) {
    return 0.36;
  }
  return 0.46;
}

function stopAndDisconnectVoice(voice: ActiveVoice, atTime?: number): void {
  try {
    if (atTime !== undefined) {
      voice.source.stop(atTime);
    } else {
      voice.source.stop();
    }
  } catch {
    // Ignore if source already ended or never started.
  }
  if (atTime === undefined) {
    voice.source.onended = null;
    for (let i = 0; i < voice.cleanupNodes.length; i++) {
      try {
        voice.cleanupNodes[i].disconnect();
      } catch {
        // Ignore disconnect errors.
      }
    }
  }
}

/**
 * Hardened 16-bit procedural Web Audio soundtrack engine with Dual-Deck Crossfading.
 * - Single AudioContext, single masterGain, and two reusable deck GainNodes (zero duplication).
 * - Clean first-gesture resume without racing unlock promises or duplicate oscillators.
 * - Sequential fade-out-before-play whenever exiting Battle/Boss loops into Victory,
 *   Ending, Title/Start Screen, or Game Over.
 * - Strict single-deck exclusivity across Mute/Unmute and Pause/Resume toggles.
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
  const decksRef = useRef<[MusicDeck, MusicDeck] | null>(null);
  const activeDeckIdxRef = useRef<0 | 1>(0);
  const noiseBufRef = useRef<AudioBuffer | null>(null);
  const timerRef = useRef<number | null>(null);
  const suspendTimerRef = useRef<number | null>(null);
  const unlockCleanupRef = useRef<(() => void) | null>(null);
  const resumeInFlightRef = useRef(false);
  const silentKickstartedRef = useRef(false);

  const themeRef = useRef<RetroThemeId>(theme);
  const isPlayingRef = useRef(isPlaying);
  const mutedRef = useRef(effectiveMuted);
  const volumeRef = useRef(volume);
  const prevShouldPlayRef = useRef(false);

  isPlayingRef.current = isPlaying;
  mutedRef.current = effectiveMuted;
  volumeRef.current = Math.max(
    0,
    Math.min(1, Number.isFinite(volume) ? volume : 0.2),
  );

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

  const clearPendingSuspend = () => {
    if (suspendTimerRef.current !== null) {
      window.clearTimeout(suspendTimerRef.current);
      suspendTimerRef.current = null;
    }
  };

  /** Immediately silences and clears all scheduled voices on a single deck. */
  const hardClearDeck = (deck: MusicDeck, ctx: AudioContext) => {
    const now = Math.max(0, ctx.currentTime);
    deck.active = false;
    deck.stopAfterTime = 0;
    deck.gainNode.gain.cancelScheduledValues(now);
    deck.gainNode.gain.setValueAtTime(MIN_GAIN, now);
    deck.voices.forEach((v) => stopAndDisconnectVoice(v));
    deck.voices.clear();
  };

  /** Smoothly fades a deck down to silence and stops its in-flight voices right at fade completion. */
  const fadeOutDeck = (
    deck: MusicDeck,
    ctx: AudioContext,
    fadeSec: number,
  ) => {
    const now = Math.max(0, ctx.currentTime);
    const curGain = Math.max(MIN_GAIN, deck.gainNode.gain.value);
    deck.active = false;
    deck.stopAfterTime = now + fadeSec;
    deck.gainNode.gain.cancelScheduledValues(now);
    deck.gainNode.gain.setValueAtTime(curGain, now);
    deck.gainNode.gain.linearRampToValueAtTime(MIN_GAIN, now + fadeSec);
    const stopAt = now + fadeSec + 0.015;
    deck.voices.forEach((v) => stopAndDisconnectVoice(v, stopAt));
  };

  /** Creates the singleton AudioContext, masterGain, and fixed 2 deck GainNodes once. */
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
      master.gain.setValueAtTime(MIN_GAIN, now);
      master.connect(ctx.destination);

      // Fixed pair of reusable deck GainNodes (never re-allocated on resume or mute/unmute)
      const gainA = ctx.createGain();
      const gainB = ctx.createGain();
      gainA.gain.setValueAtTime(1.0, now);
      gainB.gain.setValueAtTime(MIN_GAIN, now);
      gainA.connect(master);
      gainB.connect(master);

      const deckA: MusicDeck = {
        id: 0,
        gainNode: gainA,
        theme: themeRef.current,
        step: 0,
        nextNoteTime: now + 0.05,
        active: true,
        stopAfterTime: Infinity,
        voices: new Set<ActiveVoice>(),
      };
      const deckB: MusicDeck = {
        id: 1,
        gainNode: gainB,
        theme: themeRef.current,
        step: 0,
        nextNoteTime: now + 0.05,
        active: false,
        stopAfterTime: 0,
        voices: new Set<ActiveVoice>(),
      };

      // Shared white-noise buffer for crisp 16-bit snare & hi-hat
      const len = Math.floor(ctx.sampleRate * 0.14);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }

      ctxRef.current = ctx;
      masterGainRef.current = master;
      decksRef.current = [deckA, deckB];
      activeDeckIdxRef.current = 0;
      noiseBufRef.current = buf;
      silentKickstartedRef.current = false;
      return ctx;
    } catch {
      return null;
    }
  };

  /**
   * Restores clean single-deck playback on the current theme after resume/unmute
   * with zero duplicate tracks or overlapping previously queued voices.
   */
  const syncSingleActiveDeckForPlayback = (
    ctx: AudioContext,
    rampSec = 0.08,
  ) => {
    const decks = decksRef.current;
    const master = masterGainRef.current;
    if (!decks || !master) return;

    const now = Math.max(0, ctx.currentTime);
    const activeIdx = activeDeckIdxRef.current;
    const inactiveIdx: 0 | 1 = activeIdx === 0 ? 1 : 0;

    // Guarantee the inactive deck is 100% silent & cleared so tracks can never overlap
    hardClearDeck(decks[inactiveIdx], ctx);

    const activeDeck = decks[activeIdx];
    // Clear any stale pre-suspend voices from the active deck so unmuting never doubles notes
    activeDeck.voices.forEach((v) => stopAndDisconnectVoice(v));
    activeDeck.voices.clear();

    if (activeDeck.theme !== themeRef.current) {
      activeDeck.theme = themeRef.current;
      activeDeck.step = 0;
    }
    activeDeck.active = true;
    activeDeck.stopAfterTime = Infinity;
    activeDeck.nextNoteTime = now + 0.045;
    activeDeck.gainNode.gain.cancelScheduledValues(now);
    activeDeck.gainNode.gain.setValueAtTime(1.0, now);

    // Smooth master gain ramp up to target volume
    const curMaster = Math.max(MIN_GAIN, master.gain.value);
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(curMaster, now);
    master.gain.linearRampToValueAtTime(
      Math.max(MIN_GAIN, volumeRef.current),
      now + rampSec,
    );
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
      if (resumeInFlightRef.current) return;

      const ctx = ensureContext();
      if (!ctx || ctx.state === 'closed') {
        cleanup();
        return;
      }

      // Single one-shot silent buffer unlock for mobile Safari/Chrome (never duplicated)
      if (!silentKickstartedRef.current) {
        silentKickstartedRef.current = true;
        try {
          const silent = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.onended = () => {
            try {
              src.disconnect();
            } catch {
              // Ignore disconnect errors.
            }
          };
          src.start(0);
        } catch {
          // Ignore unlock errors.
        }
      }

      const shouldSound = isPlayingRef.current && !mutedRef.current;

      if (ctx.state !== 'running') {
        resumeInFlightRef.current = true;
        void ctx
          .resume()
          .then(() => {
            resumeInFlightRef.current = false;
            if (ctx.state === 'running') {
              cleanup();
              if (isPlayingRef.current && !mutedRef.current && !isDocumentHidden()) {
                syncSingleActiveDeckForPlayback(ctx, 0.12);
              } else if (masterGainRef.current) {
                const now = Math.max(0, ctx.currentTime);
                masterGainRef.current.gain.cancelScheduledValues(now);
                masterGainRef.current.gain.setValueAtTime(MIN_GAIN, now);
              }
            }
          })
          .catch(() => {
            resumeInFlightRef.current = false;
          });
      } else {
        cleanup();
        if (shouldSound) {
          // Only sync if no voices are currently running; never duplicate active playback
          const decks = decksRef.current;
          const activeDeck = decks?.[activeDeckIdxRef.current];
          if (activeDeck && !activeDeck.active) {
            syncSingleActiveDeckForPlayback(ctx, 0.1);
          }
        }
      }
    };

    unlockCleanupRef.current = cleanup;
    for (const ev of UNLOCK_EVENTS) {
      window.addEventListener(ev, unlock, {passive: true, capture: true});
    }
  };

  const trackVoice = (
    deck: MusicDeck,
    source: AudioScheduledSourceNode,
    cleanupNodes: AudioNode[],
  ) => {
    const voice: ActiveVoice = {source, cleanupNodes};
    deck.voices.add(voice);
    source.onended = () => {
      deck.voices.delete(voice);
      source.onended = null;
      for (let i = 0; i < cleanupNodes.length; i++) {
        try {
          cleanupNodes[i].disconnect();
        } catch {
          // Ignore disconnect errors.
        }
      }
    };
  };

  const scheduleTone = (
    ctx: AudioContext,
    deck: MusicDeck,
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

    g.gain.setValueAtTime(MIN_GAIN, at);
    g.gain.linearRampToValueAtTime(peak, at + 0.012);
    g.gain.exponentialRampToValueAtTime(MIN_GAIN, at + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(deck.gainNode);

    trackVoice(deck, osc, [osc, filter, g]);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  };

  const scheduleDrum = (
    ctx: AudioContext,
    deck: MusicDeck,
    at: number,
    code: number,
    gainScale: number,
  ) => {
    if (code <= 0 || gainScale <= 0) return;
    if (code === 1 || code === 4) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, at);
      osc.frequency.exponentialRampToValueAtTime(42, at + 0.09);
      g.gain.setValueAtTime(gainScale * 1.4, at);
      g.gain.exponentialRampToValueAtTime(MIN_GAIN, at + 0.11);
      osc.connect(g);
      g.connect(deck.gainNode);
      trackVoice(deck, osc, [osc, g]);
      osc.start(at);
      osc.stop(at + 0.12);
    }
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
      g.gain.exponentialRampToValueAtTime(MIN_GAIN, at + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(deck.gainNode);
      trackVoice(deck, src, [src, filter, g]);
      src.start(at);
      src.stop(at + dur + 0.01);
    }
  };

  // Theme Transitions:
  // - Battle/Boss -> Victory / Ending / Title (Start Screen): immediately fades out
  //   the Battle/Boss loop completely BEFORE starting the fanfare or title theme!
  // - All other transitions (Town <-> Overworld <-> Voyage <-> Dungeon <-> Battle/Boss):
  //   smooth 360-460ms dual-deck crossfade with strict voice cleanup.
  useEffect(() => {
    const prevTheme = themeRef.current;
    if (prevTheme === theme) return;
    themeRef.current = theme;

    const ctx = ctxRef.current;
    const decks = decksRef.current;
    if (!ctx || !decks || ctx.state === 'closed') return;

    const now = Math.max(0, ctx.currentTime);
    const curIdx = activeDeckIdxRef.current;
    const nextIdx: 0 | 1 = curIdx === 0 ? 1 : 0;
    const outDeck = decks[curIdx];
    const inDeck = decks[nextIdx];

    // Always clear any leftover stale voices on the target incoming deck first
    hardClearDeck(inDeck, ctx);

    if (
      ctx.state === 'running' &&
      !mutedRef.current &&
      isPlayingRef.current &&
      !isDocumentHidden()
    ) {
      // Leaving Battle/Boss for Victory, Ending, or Title/Start Screen:
      // fade out Battle/Boss completely FIRST so fanfare / title theme never clashes!
      const sequentialHandoff =
        isCombatTheme(prevTheme) && isFanfareOrTitleTheme(theme);

      if (sequentialHandoff) {
        const outFadeSec = 0.18;
        const inDelaySec = outFadeSec + 0.04;
        const inRampSec = 0.14;

        fadeOutDeck(outDeck, ctx, outFadeSec);

        inDeck.theme = theme;
        inDeck.step = 0;
        inDeck.nextNoteTime = now + inDelaySec;
        inDeck.active = true;
        inDeck.stopAfterTime = Infinity;
        inDeck.gainNode.gain.cancelScheduledValues(now);
        inDeck.gainNode.gain.setValueAtTime(MIN_GAIN, now);
        inDeck.gainNode.gain.setValueAtTime(MIN_GAIN, now + inDelaySec);
        inDeck.gainNode.gain.linearRampToValueAtTime(
          1.0,
          now + inDelaySec + inRampSec,
        );
        activeDeckIdxRef.current = nextIdx;
      } else {
        const fadeSec = getCrossfadeSeconds(prevTheme, theme); // 360ms..460ms smooth crossfade
        const curOutGain = Math.max(MIN_GAIN, outDeck.gainNode.gain.value);

        outDeck.gainNode.gain.cancelScheduledValues(now);
        outDeck.gainNode.gain.setValueAtTime(curOutGain, now);
        outDeck.gainNode.gain.linearRampToValueAtTime(MIN_GAIN, now + fadeSec);
        outDeck.stopAfterTime = now + fadeSec + 0.02;

        inDeck.theme = theme;
        inDeck.step = 0;
        inDeck.nextNoteTime = now + 0.025;
        inDeck.active = true;
        inDeck.stopAfterTime = Infinity;
        inDeck.gainNode.gain.cancelScheduledValues(now);
        inDeck.gainNode.gain.setValueAtTime(MIN_GAIN, now);
        inDeck.gainNode.gain.linearRampToValueAtTime(1.0, now + fadeSec);

        activeDeckIdxRef.current = nextIdx;
      }
    } else {
      // Context suspended/muted/paused: hard-switch cleanly with zero overlap
      hardClearDeck(outDeck, ctx);
      inDeck.theme = theme;
      inDeck.step = 0;
      inDeck.nextNoteTime = now + 0.05;
      inDeck.active = true;
      inDeck.stopAfterTime = Infinity;
      inDeck.gainNode.gain.cancelScheduledValues(now);
      inDeck.gainNode.gain.setValueAtTime(1.0, now);
      activeDeckIdxRef.current = nextIdx;
    }
  }, [theme]);

  // Eagerly attach single capture-phase first-gesture unlock on mount
  useEffect(() => {
    attachUnlock();
  }, []);

  // Playback, Mute/Unmute, Game Over Fade-Out & Master Volume transitions
  useEffect(() => {
    const shouldPlay = isPlaying && !effectiveMuted && !isDocumentHidden();
    const wasPlaying = prevShouldPlayRef.current;
    prevShouldPlayRef.current = shouldPlay;

    const ctx = shouldPlay ? ensureContext() : ctxRef.current;
    const master = masterGainRef.current;
    const decks = decksRef.current;

    if (!ctx || !master || !decks || ctx.state === 'closed') {
      if (shouldPlay) attachUnlock();
      return;
    }

    const now = Math.max(0, ctx.currentTime);

    if (shouldPlay) {
      clearPendingSuspend();

      if (ctx.state !== 'running') {
        attachUnlock();
        if (!resumeInFlightRef.current) {
          resumeInFlightRef.current = true;
          void ctx
            .resume()
            .then(() => {
              resumeInFlightRef.current = false;
              if (
                ctx.state === 'running' &&
                isPlayingRef.current &&
                !mutedRef.current &&
                !isDocumentHidden()
              ) {
                unlockCleanupRef.current?.();
                syncSingleActiveDeckForPlayback(ctx, 0.1);
              }
            })
            .catch(() => {
              resumeInFlightRef.current = false;
            });
        }
      } else if (!wasPlaying) {
        // Resuming from mute, pause, or Game Over -> enforce single clean deck with zero overlap
        syncSingleActiveDeckForPlayback(ctx, 0.1);
      } else {
        // Already playing cleanly: only smooth-adjust volume without disturbing active decks
        const curVol = Math.max(MIN_GAIN, master.gain.value);
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(curVol, now);
        master.gain.linearRampToValueAtTime(
          Math.max(MIN_GAIN, volumeRef.current),
          now + 0.08,
        );
      }
    } else {
      // Stopping / Muting / Game Over / Pause:
      // Immediately fade out active Battle/Boss or exploration deck, clear scheduled voices,
      // and suspend cleanly after the fade finishes so unmuting never overlaps stale tracks!
      clearPendingSuspend();
      const fadeSec = effectiveMuted ? 0.075 : 0.14;
      const curMaster = Math.max(MIN_GAIN, master.gain.value);

      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(curMaster, now);
      master.gain.linearRampToValueAtTime(MIN_GAIN, now + fadeSec);

      // Immediately fade out BOTH decks and stop in-flight voices at the end of the ramp
      fadeOutDeck(decks[0], ctx, fadeSec);
      fadeOutDeck(decks[1], ctx, fadeSec);

      if (ctx.state === 'running') {
        suspendTimerRef.current = window.setTimeout(() => {
          suspendTimerRef.current = null;
          const curCtx = ctxRef.current;
          const curDecks = decksRef.current;
          if (!curCtx || curCtx.state === 'closed') return;
          // Double-check state didn't flip back to playing during the fade
          if (!isPlayingRef.current || mutedRef.current || isDocumentHidden()) {
            if (curDecks) {
              hardClearDeck(curDecks[0], curCtx);
              hardClearDeck(curDecks[1], curCtx);
            }
            if (curCtx.state === 'running') {
              void curCtx.suspend().catch(() => {});
            }
          }
        }, Math.round((fadeSec + 0.04) * 1000));
      }
    }
  }, [isPlaying, effectiveMuted, volume]);

  // Lookahead Web Audio scheduler loop driving active decks cleanly during playback & crossfades
  useEffect(() => {
    const scheduleDeck = (ctx: AudioContext, deck: MusicDeck) => {
      if (!deck.active) return;

      // Once a fading-out deck finishes its ramp, hard-clear it so zero voices linger
      if (ctx.currentTime >= deck.stopAfterTime) {
        hardClearDeck(deck, ctx);
        return;
      }

      const seq = THEMES[deck.theme];
      const stepSec = 60 / seq.bpm / 2; // 8th-note grid
      const lookahead = 0.14;

      // Only catch up if nextNoteTime fell behind currentTime (never rewind ahead-scheduled handoffs!)
      if (deck.nextNoteTime < ctx.currentTime - 0.08) {
        deck.nextNoteTime = ctx.currentTime + 0.03;
      }

      while (
        deck.nextNoteTime < ctx.currentTime + lookahead &&
        deck.nextNoteTime < deck.stopAfterTime
      ) {
        const idx = deck.step % seq.lead.length;
        const at = deck.nextNoteTime;

        const leadNote = seq.lead[idx];
        const harmNote = seq.harmony[idx];
        const bassNote = seq.bass[idx];
        const drumCode = seq.drums[idx];

        if (leadNote > 0) {
          const nextIsRest = seq.lead[(idx + 1) % seq.lead.length] === 0;
          scheduleTone(
            ctx,
            deck,
            at,
            leadNote,
            stepSec * (nextIsRest ? 1.65 : 0.88),
            seq.leadWave,
            seq.leadGain,
            deck.theme === 'boss' ? 3200 : 2600,
          );
        }
        if (harmNote > 0) {
          scheduleTone(
            ctx,
            deck,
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
            deck,
            at,
            bassNote,
            stepSec * 0.85,
            'triangle',
            seq.bassGain,
            900,
          );
        }
        if (drumCode > 0) {
          scheduleDrum(ctx, deck, at, drumCode, seq.drumGain);
        }

        deck.step = (idx + 1) % seq.lead.length;
        deck.nextNoteTime += stepSec;
      }
    };

    const tick = () => {
      const ctx = ctxRef.current;
      const decks = decksRef.current;
      if (
        !ctx ||
        !decks ||
        ctx.state !== 'running' ||
        !isPlayingRef.current ||
        mutedRef.current ||
        isDocumentHidden()
      ) {
        return;
      }

      scheduleDeck(ctx, decks[0]);
      scheduleDeck(ctx, decks[1]);
    };

    const id = window.setInterval(tick, 42);
    timerRef.current = id;

    const onVis = () => {
      const ctx = ctxRef.current;
      const decks = decksRef.current;
      if (!ctx || ctx.state === 'closed') return;
      if (document.hidden) {
        clearPendingSuspend();
        if (decks) {
          hardClearDeck(decks[0], ctx);
          hardClearDeck(decks[1], ctx);
        }
        if (ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      } else if (isPlayingRef.current && !mutedRef.current) {
        clearPendingSuspend();
        if (!resumeInFlightRef.current) {
          resumeInFlightRef.current = true;
          void ctx
            .resume()
            .then(() => {
              resumeInFlightRef.current = false;
              if (
                ctx.state === 'running' &&
                isPlayingRef.current &&
                !mutedRef.current &&
                !document.hidden
              ) {
                syncSingleActiveDeckForPlayback(ctx, 0.1);
              }
            })
            .catch(() => {
              resumeInFlightRef.current = false;
            });
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(id);
      timerRef.current = null;
      clearPendingSuspend();
      document.removeEventListener('visibilitychange', onVis);
      unlockCleanupRef.current?.();
      const curCtx = ctxRef.current;
      const curDecks = decksRef.current;
      if (curCtx && curCtx.state !== 'closed') {
        if (curDecks) {
          hardClearDeck(curDecks[0], curCtx);
          hardClearDeck(curDecks[1], curCtx);
        }
        void curCtx.close().catch(() => {});
        ctxRef.current = null;
        masterGainRef.current = null;
        decksRef.current = null;
      }
    };
  }, []);

  return null;
}

export default RetroMusicPlayer;
