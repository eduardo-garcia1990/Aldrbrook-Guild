// tslint:disable
/* eslint-disable */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {getConfig} from './constants';
import {INPUT_CLEAR_EVENT} from './input';

export interface TouchState {
  stickX: number;
  stickY: number;
  stickActive: boolean;
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (
  usingTouch = isCoarsePointer(),
): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  held: {},
  taps: {},
  usingTouch,
});

/** Immediately zeroes thumbstick vectors, held touch buttons, and queued taps in-place. */
export function clearTouchState(
  touch: React.MutableRefObject<TouchState>,
): void {
  touch.current.stickX = 0;
  touch.current.stickY = 0;
  touch.current.stickActive = false;
  touch.current.held = {};
  touch.current.taps = {};
}

export function shapeStick(
  x: number,
  y: number,
  deadZone = 0.14,
  expo = 1.5,
): {x: number; y: number} {
  const r = Math.hypot(x, y);
  if (r <= deadZone) return {x: 0, y: 0};
  const norm = Math.min(1, (r - deadZone) / Math.max(0.001, 1 - deadZone));
  const k = Math.pow(norm, expo) / r;
  return {x: x * k, y: y * k};
}

export function approach(
  current: number,
  target: number,
  rate: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function useTouchMode(
  touch: React.MutableRefObject<TouchState>,
): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);

  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;

    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };

    const clearActiveTouches = () => {
      clearTouchState(touch);
    };

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      touch.current.usingTouch = isTouch;
      if (!isTouch) clearActiveTouches();
      const inModal = (e.target as Element | null)?.closest?.(
        '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
      );
      if (inModal) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };

    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };

    const onBlur = () => {
      clearActiveTouches();
      flushNow();
    };

    const onVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        clearActiveTouches();
      }
    };

    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [touch]);

  return showTouchControls;
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isBlocked?: boolean,
) {
  useEffect(() => {
    clearTouchState(touch);
  }, [touch, resetKey, isBlocked]);

  useEffect(() => {
    if (showTouchControls === false) {
      clearTouchState(touch);
    }
  }, [touch, showTouchControls]);

  useEffect(() => {
    const reset = () => {
      clearTouchState(touch);
    };
    const onVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') reset();
    };
    window.addEventListener('blur', reset);
    window.addEventListener('pagehide', reset);
    window.addEventListener(INPUT_CLEAR_EVENT, reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      window.removeEventListener('pagehide', reset);
      window.removeEventListener(INPUT_CLEAR_EVENT, reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}

const showPressed = (el: HTMLElement, pressed: boolean) => {
  el.style.opacity = pressed ? '0.9' : '';
};

export function FloatingStick({
  touch,
  radius,
  axis = 'xy',
  className = '',
  style,
}: {
  touch: React.MutableRefObject<TouchState>;
  radius?: number;
  axis?: 'xy' | 'x';
  className?: string;
  style?: React.CSSProperties;
}) {
  const effectiveRadius = radius ?? getConfig('stickRadiusPx');
  const pointerId = useRef<number | null>(null);
  const origin = useRef({x: 0, y: 0});
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  const centerStick = useCallback(() => {
    Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  }, [touch]);

  const forceRelease = useCallback(() => {
    pointerId.current = null;
    centerStick();
    if (baseRef.current) {
      Object.assign(baseRef.current.style, {left: '50%', top: '50%'});
    }
  }, [centerStick]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        forceRelease();
      }
    };
    window.addEventListener('blur', forceRelease);
    window.addEventListener('pagehide', forceRelease);
    window.addEventListener(INPUT_CLEAR_EVENT, forceRelease);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      forceRelease();
      window.removeEventListener('blur', forceRelease);
      window.removeEventListener('pagehide', forceRelease);
      window.removeEventListener(INPUT_CLEAR_EVENT, forceRelease);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [forceRelease]);

  const release = (e: React.PointerEvent) => {
    if (e.pointerId !== pointerId.current) return;
    forceRelease();
  };

  return (
    <div
      aria-label="Movement stick"
      className={`absolute touch-none select-none pointer-events-auto ${className}`}
      style={{WebkitTouchCallout: 'none', ...style}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        origin.current = {x: e.clientX, y: e.clientY};
        const rect = e.currentTarget.getBoundingClientRect();
        const half = 56;
        if (baseRef.current) {
          const cx = Math.max(
            half,
            Math.min(Math.max(half, rect.width - half), e.clientX - rect.left),
          );
          const cy = Math.max(
            half,
            Math.min(Math.max(half, rect.height - half), e.clientY - rect.top),
          );
          baseRef.current.style.left = `${cx}px`;
          baseRef.current.style.top = `${cy}px`;
        }
        centerStick();
        touch.current.stickActive = true;
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerId.current) return;
        const dx = e.clientX - origin.current.x;
        const dy = axis === 'x' ? 0 : e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy);
        const k = len > effectiveRadius ? effectiveRadius / len : 1;
        touch.current.stickX = (dx * k) / effectiveRadius;
        touch.current.stickY = (dy * k) / effectiveRadius;
        if (knobRef.current) {
          knobRef.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      <div
        ref={baseRef}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-white/85 bg-[#0d1f66]/60 opacity-75 shadow-[2px_2px_0_#070b1f]"
        style={{left: '50%', top: '50%'}}>
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 -ml-6 -mt-6 w-12 h-12 rounded-full bg-[#2f65e8]/90 border-2 border-white shadow-[2px_2px_0_#070b1f]"
        />
      </div>
    </div>
  );
}

export function TapButton({
  touch,
  name,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const unpress = (e: React.PointerEvent<HTMLButtonElement>) =>
    showPressed(e.currentTarget, false);

  useEffect(() => {
    const clearStyle = () => {
      if (btnRef.current) showPressed(btnRef.current, false);
    };
    const onVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') clearStyle();
    };
    window.addEventListener('blur', clearStyle);
    window.addEventListener(INPUT_CLEAR_EVENT, clearStyle);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', clearStyle);
      window.removeEventListener(INPUT_CLEAR_EVENT, clearStyle);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <button
      ref={btnRef}
      type="button"
      className={`touch-none select-none pointer-events-auto opacity-75 ${className}`}
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
      }}
      onPointerUp={unpress}
      onPointerCancel={unpress}
      onLostPointerCapture={unpress}>
      {children}
    </button>
  );
}

export function ExploreTouchControls({
  touchRef,
  interactLabel,
  sprintOn,
  onToggleSprint,
}: {
  touchRef: React.MutableRefObject<TouchState>;
  interactLabel: string | null;
  sprintOn: boolean;
  onToggleSprint: () => void;
}) {
  return (
    <div className="absolute inset-0 z-30 pointer-events-none select-none">
      <FloatingStick
        touch={touchRef}
        axis="xy"
        className="left-8 bottom-[calc(28px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:bottom-[calc(20px+env(safe-area-inset-bottom,0px))] w-[calc(50%-40px)] max-w-[220px] h-[45%] max-h-[200px] [@media(max-height:450px)]:max-h-[136px] min-h-[112px]"
      />
      <div className="absolute right-8 bottom-[calc(28px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:bottom-[calc(20px+env(safe-area-inset-bottom,0px))] flex flex-wrap justify-end items-end gap-2.5 max-w-[calc(50%-40px)]">
        <button
          type="button"
          aria-label="Toggle Sprint"
          aria-pressed={sprintOn}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleSprint();
          }}
          style={{WebkitTouchCallout: 'none'}}
          className={`touch-none select-none pointer-events-auto min-w-[48px] min-h-[48px] w-12 h-12 sm:w-14 sm:h-14 [@media(max-height:450px)]:w-12 [@media(max-height:450px)]:h-12 rounded-[4px] border-2 font-pixel-ui font-bold text-[10px] leading-tight flex flex-col items-center justify-center text-center shadow-[2px_2px_0_#070b1f] opacity-85 ${
            sprintOn
              ? 'border-white bg-[#2f65e8] text-[#fde047]'
              : 'border-white/75 bg-[#0d1f66]/80 text-white'
          }`}>
          <span>RUN</span>
          <span className="text-[8px] leading-none">
            {sprintOn ? 'ON' : 'OFF'}
          </span>
        </button>
        <TapButton
          touch={touchRef}
          name="interact"
          className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-20 sm:h-20 [@media(max-height:450px)]:w-16 [@media(max-height:450px)]:h-16 rounded-[4px] border-2 font-pixel-ui font-bold text-[10px] leading-tight px-1 flex items-center justify-center text-center shadow-[2px_2px_0_#070b1f] ${
            interactLabel
              ? 'border-white bg-[#2f65e8]/95 text-[#fde047]'
              : 'border-white/85 bg-[#0d1f66]/80 text-white'
          }`}>
          {interactLabel ? 'TALK/ACT' : 'ACT'}
        </TapButton>
      </div>
    </div>
  );
}
