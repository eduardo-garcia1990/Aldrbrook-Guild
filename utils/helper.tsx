// tslint:disable
/* eslint-disable */
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';

/**  --- Overlay component ---
 * A full-screen UI overlay component used to display game states
 * such as Start Menus, Pause Screens, Game Over, and Victory screens.
 * It renders a semi-transparent background with a title, optional description,
 * and a primary action button.
 */

export type OverlayTone = 'neutral' | 'danger' | 'victory';

export interface OverlayProps {
  title: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
  tone?: OverlayTone;
  autoFocus?: boolean;
  children?: React.ReactNode;
}

const TONE_CLASS: Record<OverlayTone, string> = {
  neutral: 'bg-black/70',
  danger: 'bg-red-900/80',
  victory: 'bg-emerald-900/80',
};

const BUTTON_CLASS: Record<OverlayTone, string> = {
  neutral: 'hover:bg-yellow-400',
  danger: 'hover:bg-red-400',
  victory: 'hover:bg-emerald-400',
};

/**
 * @param title - The main, large heading text to display (e.g., "GAME OVER").
 * @param description - Optional subtitle text to display below the title (e.g., "Final Score: 42").
 * @param actionLabel - The text to display inside the primary action button (e.g., "PLAY AGAIN").
 * @param onAction - Callback function executed when the user clicks the primary action button.
 * @param icon - Optional React node (like a Lucide icon) rendered inside the action button next to the label.
 * @param tone - The visual theme of the overlay which dictates background and hover colors. Defaults to 'neutral'. ('neutral' | 'danger' | 'victory')
 */
/** Focuses the referenced element on mount to ensure Enter works. */
export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    // Only focus if enabled is true
    if (enabled && ref.current) {
      ref.current.focus();
    }
  }, [enabled]);
  return ref;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    !el.closest('[inert]')
  );
}

function getActiveTvScope(): HTMLElement | null {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-scope]'),
  ).filter(isVisible);
  return scopes.length ? scopes[scopes.length - 1] : null;
}

function getTopmostOverlay(): HTMLElement | null {
  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>('[data-overlay-container]'),
  ).filter(isVisible);
  if (!overlays.length) return null;
  let top = overlays[0];
  let topZ = Number.parseInt(window.getComputedStyle(top).zIndex || '0', 10) || 0;
  for (let i = 1; i < overlays.length; i++) {
    const el = overlays[i];
    const z = Number.parseInt(window.getComputedStyle(el).zIndex || '0', 10) || 0;
    if (z >= topZ) {
      top = el;
      topZ = z;
    }
  }
  return top;
}

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.isContentEditable ||
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT'
  );
}

function pickSpatialNext(
  items: HTMLElement[],
  current: HTMLElement,
  dir: 'up' | 'down' | 'left' | 'right',
): HTMLElement {
  const index = items.indexOf(current);
  if (items.length <= 1) return items[0] ?? current;
  if (index < 0) return items[0];

  const rect = current.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  if (dir === 'left' || dir === 'right') {
    let bestSameRow: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of items) {
      if (el === current) continue;
      const r = el.getBoundingClientRect();
      const ecx = r.left + r.width / 2;
      const ecy = r.top + r.height / 2;
      const dx = ecx - cx;
      const dy = Math.abs(ecy - cy);
      if (dir === 'right' && dx <= 4) continue;
      if (dir === 'left' && dx >= -4) continue;
      if (dy > Math.max(rect.height, r.height) * 0.78) continue;
      const score = Math.abs(dx) + dy * 2.2;
      if (score < bestScore) {
        bestScore = score;
        bestSameRow = el;
      }
    }
    if (bestSameRow) return bestSameRow;
    const step = dir === 'right' ? 1 : -1;
    return items[(index + step + items.length) % items.length];
  }

  // Vertical navigation (up / down): prefer closest element above or below
  let bestVert: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const ecx = r.left + r.width / 2;
    const ecy = r.top + r.height / 2;
    const dy = ecy - cy;
    if (dir === 'down' && dy <= 4) continue;
    if (dir === 'up' && dy >= -4) continue;
    const overlapsX = r.left < rect.right && r.right > rect.left;
    const dx = Math.abs(ecx - cx);
    const score = Math.abs(dy) + dx * (overlapsX ? 0.55 : 2.1);
    if (score < bestScore) {
      bestScore = score;
      bestVert = el;
    }
  }
  if (bestVert) return bestVert;

  // Wrap around vertically to the opposite edge (closest horizontally)
  let wrapTarget = items[0];
  let bestWrapScore = Infinity;
  for (const el of items) {
    const r = el.getBoundingClientRect();
    const ecx = r.left + r.width / 2;
    const ecy = r.top + r.height / 2;
    const edgeDist = dir === 'down' ? ecy : -ecy;
    const score = edgeDist * 3 + Math.abs(ecx - cx);
    if (score < bestWrapScore) {
      bestWrapScore = score;
      wrapTarget = el;
    }
  }
  return wrapTarget;
}

/**
 * Auto-focuses the primary action button inside an overlay on mount and enables
 * Arrow + WASD 2D focus navigation across focusable controls while cooperating
 * with `tv.tsx` (`useTvFocusRover`, `useTvModalStack`, and `TvScrollArea`).
 */
export function useOverlayFocusNavigation(
  containerRef: RefObject<HTMLElement>,
  autoFocus = true,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (autoFocus && container) {
      const activeScope = getActiveTvScope();
      const isBlockedByExternalScope =
        activeScope != null &&
        !container.contains(activeScope) &&
        !activeScope.contains(container);
      const active = document.activeElement;
      const alreadyFocusedInside =
        active instanceof HTMLElement &&
        active !== document.body &&
        container.contains(active);
      if (!isBlockedByExternalScope && !alreadyFocusedInside) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), [data-tv-focusable]',
          ),
        ).filter(isVisible);
        const target =
          container.querySelector<HTMLElement>(
            '[data-testid="start-button"]',
          ) ??
          container.querySelector<HTMLElement>('[autofocus]') ??
          focusables[0];
        target?.focus();
      }
    }

    const TABBABLE_SELECTOR =
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"]), [data-tv-focusable]';

    const handleFocusIn = (e: FocusEvent) => {
      const currentContainer = containerRef.current;
      if (!currentContainer || !isVisible(currentContainer)) return;
      const topmost = getTopmostOverlay();
      if (topmost && topmost !== currentContainer) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        !currentContainer.contains(target) &&
        !target.closest('[data-overlay-container]')
      ) {
        const tabbables = Array.from(
          currentContainer.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR),
        ).filter(isVisible);
        tabbables[0]?.focus();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const currentContainer = containerRef.current;
      if (!currentContainer || !isVisible(currentContainer)) return;

      // Only the topmost visible overlay handles keyboard navigation & Tab focus trapping
      const topmost = getTopmostOverlay();
      if (topmost && topmost !== currentContainer) return;

      // Strict Tab / Shift+Tab focus trap inside the topmost modal overlay
      if (e.key === 'Tab' || e.code === 'Tab') {
        const tabbables = Array.from(
          currentContainer.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR),
        ).filter(isVisible);
        if (tabbables.length === 0) {
          e.preventDefault();
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        const curIdx = activeEl ? tabbables.indexOf(activeEl) : -1;
        e.preventDefault();
        if (e.shiftKey) {
          const prevIdx = curIdx <= 0 ? tabbables.length - 1 : curIdx - 1;
          tabbables[prevIdx]?.focus();
          tabbables[prevIdx]?.scrollIntoView({block: 'nearest'});
        } else {
          const nextIdx =
            curIdx < 0 || curIdx >= tabbables.length - 1 ? 0 : curIdx + 1;
          tabbables[nextIdx]?.focus();
          tabbables[nextIdx]?.scrollIntoView({block: 'nearest'});
        }
        return;
      }

      const active = document.activeElement;
      const editing = isEditableElement(active);

      const isDown =
        e.key === 'ArrowDown' ||
        e.code === 'ArrowDown' ||
        (!editing && (e.key === 's' || e.key === 'S' || e.code === 'KeyS'));
      const isUp =
        e.key === 'ArrowUp' ||
        e.code === 'ArrowUp' ||
        (!editing && (e.key === 'w' || e.key === 'W' || e.code === 'KeyW'));
      const isRight =
        (!editing && (e.key === 'ArrowRight' || e.code === 'ArrowRight')) ||
        (!editing && (e.key === 'd' || e.key === 'D' || e.code === 'KeyD'));
      const isLeft =
        (!editing && (e.key === 'ArrowLeft' || e.code === 'ArrowLeft')) ||
        (!editing && (e.key === 'a' || e.key === 'A' || e.code === 'KeyA'));

      const isConfirm =
        !editing &&
        (e.key === 'Enter' ||
          e.code === 'Enter' ||
          e.key === ' ' ||
          e.code === 'Space');

      if (!isDown && !isUp && !isRight && !isLeft && !isConfirm) return;

      const activeScope = getActiveTvScope();
      if (
        activeScope != null &&
        !currentContainer.contains(activeScope) &&
        !activeScope.contains(currentContainer)
      ) {
        return;
      }

      const scopeRoot =
        activeScope != null && currentContainer.contains(activeScope)
          ? activeScope
          : currentContainer;
      const items = Array.from(
        scopeRoot.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [data-tv-focusable]',
        ),
      ).filter(isVisible);
      if (!items.length) return;

      // If user hits Space/Enter when focus drifted outside the overlay, activate the primary item
      if (isConfirm) {
        if (
          !(active instanceof HTMLElement) ||
          !currentContainer.contains(active)
        ) {
          e.preventDefault();
          const primary =
            currentContainer.querySelector<HTMLElement>(
              '[data-testid="start-button"]',
            ) ?? items[0];
          primary.focus();
          primary.click();
        }
        return;
      }

      if (editing && (isDown || isUp)) {
        (active as HTMLElement).blur();
      }

      const dir: 'up' | 'down' | 'left' | 'right' = isDown
        ? 'down'
        : isUp
          ? 'up'
          : isRight
            ? 'right'
            : 'left';

      const next =
        active instanceof HTMLElement && items.includes(active)
          ? pickSpatialNext(items, active, dir)
          : items[0];
      e.preventDefault();
      next.focus();
      next.scrollIntoView({block: 'nearest'});
      gameAudio.playMenuNav();
    };

    document.addEventListener('focusin', handleFocusIn, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('focusin', handleFocusIn, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, autoFocus]);
}

/**
 * Opens the referenced `<dialog>` element as a top-layer modal (`showModal()`)
 * and keeps it open while mounted.
 *
 * Sets `closedby="none"` (Chrome 134+, including Android TV WebView) so the
 * browser's `CloseWatcher` does not consume `Escape` / Android TV Back keys or
 * close the dialog on `START` screens, while keeping `cancel` / `close`
 * fallback listeners for engines without `closedby`.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement>): void {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let mounted = true;
    dialog.setAttribute('closedby', 'none');
    const openModal = () => {
      if (!mounted || !dialog.isConnected) return;
      if (typeof dialog.showModal === 'function') {
        const isNativeModal =
          typeof dialog.matches === 'function' && dialog.matches(':modal');
        if (dialog.open && !isNativeModal) {
          dialog.removeAttribute('open');
        }
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
    };
    const handleClose = () => {
      if (mounted && dialog.isConnected && !dialog.open) {
        openModal();
      }
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    openModal();
    return () => {
      mounted = false;
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    };
  }, [dialogRef]);
}

/**
 * Full-screen terminal state modal (Start Menu, Pause Screen, Game Over, Victory).
 *
 * Renders a native `<dialog>` opened via `showModal()` in the browser top layer
 * so background canvas and HUD elements are automatically marked `inert`.
 * Because `showModal()` places `<dialog>` in the top layer above all CSS
 * `z-index` stacking contexts, pass any secondary buttons or panels (such as a
 * "Quit to Menu" or "How to Play" button) as `children` inside `<Overlay>`—or
 * use `MenuOverlay`—rather than rendering sibling `z-index` elements outside it.
 */
export function Overlay({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = 'neutral',
  autoFocus = true,
  children,
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef);
  useOverlayFocusNavigation(dialogRef, autoFocus);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-overlay-container=""
      data-playground-modal="true"
      className={`fixed inset-0 z-50 m-0 p-0 max-w-none max-h-none w-full h-full border-0 text-inherit backdrop:bg-transparent ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto flex flex-col items-center w-full max-w-md">
          <h1
            id={titleId}
            className="text-3xl md:text-5xl font-black mb-4 text-yellow-400 text-center">
            {title}
          </h1>
          {description && (
            <p className="text-lg md:text-2xl mb-8 text-center">
              {description}
            </p>
          )}
          <button
            autoFocus={autoFocus}
            onClick={onAction}
            data-testid="start-button"
            className={`bg-white text-black px-6 md:px-8 py-2 md:py-3 rounded-full font-bold text-lg md:text-xl transition-colors flex items-center gap-2 ${BUTTON_CLASS[tone]}`}>
            {icon}
            {actionLabel}
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export interface MenuOverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  autoFocus?: boolean;
  /** Classes of the backdrop. Defaults to the dim of `tone`. */
  backdropClassName?: string;
  /**
   * `card` centres the children in a narrow column. `fill` gives them the
   * whole overlay to lay out themselves.
   */
  layout?: 'card' | 'fill';
}

/**
 * A highly resilient menu wrapper that statically decouples scrolling from flexbox alignment.
 * It strictly avoids the clipping bug on mobile by preventing flex justify-center from being assigned
 * to the overflow-y-auto boundary. Plugs seamlessly into the AI's generation workflows.
 * The inner children should provide their own box styling (e.g., w-full max-w-md bg-slate-900 rounded).
 *
 * Kept as a `zIndex`-positioned `<div role="dialog" aria-modal="true" data-playground-modal="true">`
 * (backed by the host modal containment runtime) rather than a top-layer `showModal()` `<dialog>`,
 * so custom settings panels, confirmation `div`s, or toasts with a higher `zIndex` can still stack
 * above `MenuOverlay` without being trapped underneath the browser top layer.
 */
export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 40,
  autoFocus = true,
  backdropClassName,
  layout = 'card',
}: MenuOverlayProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackTitleId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  useOverlayFocusNavigation(containerRef, autoFocus);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const heading = container.querySelector<HTMLElement>(
      'h1, h2, h3, [role="heading"]',
    );
    if (heading && heading.textContent?.trim()) {
      if (!heading.id) {
        heading.id = fallbackTitleId;
      }
      setTitleId(heading.id);
    } else {
      setTitleId(undefined);
    }
  }, [children, fallbackTitleId]);

  useLayoutEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    return () => {
      const remainingTopmost = getTopmostOverlay();
      if (remainingTopmost) {
        // Restoring focus inside a parent stacked modal (e.g. Confirm Dialog -> Pause Menu)
        if (
          previousActive &&
          previousActive.isConnected &&
          remainingTopmost.contains(previousActive) &&
          isVisible(previousActive)
        ) {
          previousActive.focus();
          return;
        }
        const fallback = Array.from(
          remainingTopmost.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [data-tv-focusable]',
          ),
        ).find(isVisible);
        fallback?.focus();
        return;
      }

      // No modal remains open: restore focus to gameplay viewport so Space/Enter
      // never accidentally re-clicks a HUD button (e.g. Map/Menu/Run) on resume.
      const viewport = document.querySelector<HTMLElement>(
        '[data-game-viewport="true"]',
      );
      if (viewport) {
        viewport.focus({preventScroll: true});
      } else if (
        previousActive &&
        previousActive.isConnected &&
        isVisible(previousActive)
      ) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : 'Game menu'}
      data-overlay-container=""
      data-playground-modal="true"
      className={`absolute inset-0 ${backdropClassName ?? TONE_CLASS[tone]} overflow-y-auto touch-auto`}
      style={{zIndex}}>
      {layout === 'fill' ? (
        <div className="min-h-full w-full flex flex-col">{children}</div>
      ) : (
        <div className="min-h-full flex flex-col items-center px-3 sm:px-4 pt-[calc(60px+env(safe-area-inset-top,0px))] pb-[calc(14px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pt-[calc(10px+env(safe-area-inset-top,0px))] [@media(max-height:450px)]:pb-[calc(10px+env(safe-area-inset-bottom,0px))] [@media(max-height:450px)]:pr-[calc(76px+env(safe-area-inset-right,0px))]">
          <div className="m-auto w-full max-w-2xl flex flex-col items-center">
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse or touch). */
export interface PointerState {
  /** The X coordinate of the pointer. */
  x: number;
  /** The Y coordinate of the pointer. */
  y: number;
  /** Whether the pointer is currently pressed down. */
  down: boolean;
}

/** A snapshot of the input state at a specific frame. */
export interface InputSnapshot {
  /** Map of actions to their active state. */
  actions: Record<InputAction, boolean>;
  /** The current state of the pointer. */
  pointer: PointerState;
}

interface LogicalSize {
  width: number;
  height: number;
}

interface AndroidTvWindow extends Window {
  /** Injected by Android TV WebView when the host handles the Back key. */
  canHandleBackKey?: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

/**
 * Initializes all input actions to a default 'false' state.
 */
const createEmptyActions = (): Record<InputAction, boolean> => ({
  left: false,
  right: false,
  up: false,
  down: false,
  confirm: false,
  cancel: false,
  tap: false,
});

/**
 * Calculates the pointer's logical X/Y coordinates on the canvas.
 */
const getPointerPosition = (
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  logicalSize?: LogicalSize,
): {x: number; y: number} => {
  const rect = canvas.getBoundingClientRect();
  const width = logicalSize?.width ?? rect.width;
  const height = logicalSize?.height ?? rect.height;
  const x = (event.clientX - rect.left) * (width / rect.width);
  const y = (event.clientY - rect.top) * (height / rect.height);
  return {x, y};
};

/**
 * Hook to capture and manage user input (keyboard and pointer).
 * @param canvasRef Reference to the game canvas element.
 * @param enabled Whether input capture is enabled.
 * @param logicalSize Optional logical size of the canvas for coordinate scaling.
 * @returns A mutable ref containing the current input snapshot.
 */
export const useInput = (
  canvasRef: RefObject<HTMLCanvasElement>,
  enabled = true,
  logicalSize?: LogicalSize,
): MutableRefObject<InputSnapshot> => {
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: {x: 0, y: 0, down: false},
  });

  useEffect(() => {
    if (!enabled) {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = {x: 0, y: 0, down: false};
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      const isArrowOrSpace =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(
          event.key,
        ) ||
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          event.code,
        );
      const isEscapeWithHandshake =
        (event.key === 'Escape' || event.code === 'Escape') &&
        Boolean((window as AndroidTvWindow).canHandleBackKey);
      if (isEscapeWithHandshake) {
        event.preventDefault();
      } else if (isArrowOrSpace) {
        const active = document.activeElement;
        const isUiControlFocused =
          active instanceof HTMLElement &&
          active.matches(
            'button:not([disabled]), [data-tv-focusable], input, select, textarea',
          );
        const hasVisibleOverlayOrModal = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-overlay-container], [data-tv-scope]',
          ),
        ).some(isVisible);
        if (!isUiControlFocused && !hasVisibleOverlayOrModal) {
          event.preventDefault();
        }
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const canvas = canvasRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          canvas.isConnected &&
          typeof canvas.setPointerCapture === 'function'
        ) {
          canvas.setPointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError from synthetic or stale pointerIds.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: true,
      };
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canvas) return;
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: inputRef.current.pointer.down,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!canvas) return;
      try {
        if (
          typeof canvas.releasePointerCapture === 'function' &&
          canvas.hasPointerCapture(event.pointerId)
        ) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore InvalidStateError when pointer capture was already lost.
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: false,
      };
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      inputRef.current.actions = createEmptyActions();
      if (inputRef.current.pointer) {
        inputRef.current.pointer.down = false;
      }
      inputRef.current.actions.tap = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [canvasRef, enabled]);

  return inputRef;
};

/**
 * audio.ts — procedural sound effects via the Web Audio API.
 *
 * No asset files, no network: every sound is synthesized on the fly. Import the
 * shared `gameAudio` singleton, insert required SFX methods, and call them:
 *
 *   import { gameAudio } from './utils/helper';
 *
 *   // After inserting playArcadeLaser:
 *   gameAudio.playArcadeLaser();         // on shoot
 *
 * Autoplay: browsers block audio until the first user gesture. This module
 * unlocks itself on the first pointer/key/touch event, and every play call also
 * resumes the context — so it is safe to call any method at any time; calls made
 * before the first interaction simply no-op instead of throwing.
 *
 * Volume & mute are global (master): gameAudio.setVolume(0.4),
 * gameAudio.toggleMute().
 */

interface Beat {
  ctx: AudioContext;
  out: GainNode;
  now: number;
}

const UNLOCK_EVENTS = [
  'pointerdown',
  'mousedown',
  'keydown',
  'touchstart',
  'touchend',
  'click',
] as const;

function isResumableAudioState(state: AudioContextState): boolean {
  return state !== 'running' && state !== 'closed';
}

function isInterruptedAudioState(state: AudioContextState): boolean {
  // iOS Safari emits 'interrupted' on background/calls, omitted from lib.dom.d.ts.
  return (state as string) === 'interrupted';
}

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function kickstartSilentAudio(ctx: AudioContext): void {
  try {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore silent unlock kickstart errors.
  }
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxMaster: GainNode | null = null;
  private muted = false; // SFX muted
  private volume = 0.6; // master volume, 0..1
  private unlockCleanup: (() => void) | null = null;
  private suspendedByHidden = false;

  constructor() {
    if (
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function'
    ) {
      window.addEventListener('playground-mute', (e: Event) => {
        const customEvent = e as CustomEvent<{muted?: boolean}>;
        if (typeof customEvent.detail?.muted === 'boolean') {
          this.setMuted(customEvent.detail.muted);
        }
      });
      // Eagerly unlock Web Audio in capture phase on the user's very first click/tap/keypress
      // so SFX never stall behind browser autoplay blocks or stopPropagation() on touch controls.
      this.attachPreInitGestureUnlock();
    }
    if (
      typeof document !== 'undefined' &&
      typeof document.addEventListener === 'function'
    ) {
      document.addEventListener('visibilitychange', () =>
        this.handleVisibilityChange(),
      );
    }
  }

  private attachPreInitGestureUnlock(): void {
    const onFirstGesture = () => {
      if (isDocumentHidden()) return;
      const ctx = this.ensure();
      if (!ctx || ctx.state === 'closed') {
        for (const ev of UNLOCK_EVENTS) {
          window.removeEventListener(ev, onFirstGesture, true);
        }
        return;
      }
      if (!this.muted) {
        kickstartSilentAudio(ctx);
        if (isResumableAudioState(ctx.state)) {
          void ctx.resume().catch(() => {});
        }
      }
      if (ctx.state === 'running') {
        for (const ev of UNLOCK_EVENTS) {
          window.removeEventListener(ev, onFirstGesture, true);
        }
      }
    };
    for (const ev of UNLOCK_EVENTS) {
      window.addEventListener(ev, onFirstGesture, {
        passive: true,
        capture: true,
      });
    }
  }

  private handleVisibilityChange(): void {
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (document.hidden) {
      if (this.ctx.state === 'running') {
        this.suspendedByHidden = true;
        this.suspendAndReconcile(this.ctx);
      } else if (!this.muted && isInterruptedAudioState(this.ctx.state)) {
        this.suspendedByHidden = true;
      }
      return;
    }
    const shouldResume =
      this.suspendedByHidden || isInterruptedAudioState(this.ctx.state);
    this.suspendedByHidden = false;
    if (shouldResume && isResumableAudioState(this.ctx.state) && !this.muted) {
      this.resumeWithUnlock(this.ctx);
    }
  }

  private suspendAndReconcile(ctx: AudioContext): void {
    if (!this.muted && isDocumentHidden()) {
      this.suspendedByHidden = true;
    }
    void ctx
      .suspend()
      .then(() => {
        if (
          this.ctx !== ctx ||
          !isResumableAudioState(ctx.state) ||
          this.muted
        ) {
          return;
        }
        if (isDocumentHidden()) {
          this.suspendedByHidden = true;
          return;
        }
        this.suspendedByHidden = false;
        this.resumeWithUnlock(ctx);
      })
      .catch(() => {
        // Ignore suspend() failures on closing or unsupported AudioContexts.
      });
  }

  private reconcilePostResume(
    ctx: AudioContext,
    onInvalid: () => void,
  ): boolean {
    if (this.ctx !== ctx || ctx.state === 'closed') {
      onInvalid();
      return false;
    }
    const isHidden = isDocumentHidden();
    if (this.muted || isHidden) {
      if (!this.muted && isHidden) {
        this.suspendedByHidden = true;
      }
      if (ctx.state === 'running') {
        this.suspendAndReconcile(ctx);
      }
      return false;
    }
    return true;
  }

  private resumeWithUnlock(ctx: AudioContext): void {
    if (
      this.ctx !== ctx ||
      ctx.state === 'closed' ||
      this.muted ||
      isDocumentHidden()
    ) {
      return;
    }
    if (isResumableAudioState(ctx.state)) {
      this.attachUnlock();
    }
    void ctx
      .resume()
      .then(() => {
        if (this.reconcilePostResume(ctx, () => this.unlockCleanup?.())) {
          if (ctx.state === 'running') {
            this.unlockCleanup?.();
          }
        }
      })
      .catch(() => {
        // Autoplay policy blocks AudioContext.resume() until a user gesture.
        if (this.ctx !== ctx || ctx.state === 'closed') {
          this.unlockCleanup?.();
        }
      });
  }

  // --- Context lifecycle -----------------------------------------------------

  /**
   * Lazily create the AudioContext + master gain on first use. Returns null when
   * Web Audio is unavailable (e.g. during SSR), in which case all play calls
   * become no-ops.
   */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const Ctor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!Ctor) {
      console.warn('[audio] Web Audio API not supported');
      return null;
    }

    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.sfxMaster = this.ctx.createGain();
    this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.sfxMaster.gain.setValueAtTime(
      this.muted ? 0 : 1,
      this.ctx.currentTime,
    );
    this.sfxMaster.connect(this.master);
    this.master.connect(this.ctx.destination);
    if (!this.muted && !isDocumentHidden()) {
      if (isResumableAudioState(this.ctx.state)) {
        this.attachUnlock();
      }
    } else if (this.ctx.state === 'running') {
      this.suspendAndReconcile(this.ctx);
    }
    return this.ctx;
  }

  /** Resumes the context on the first user gesture (one-shot, iOS Safari safe). */
  private attachUnlock() {
    if (
      typeof window === 'undefined' ||
      !this.ctx ||
      this.ctx.state === 'closed'
    ) {
      return;
    }
    if (this.unlockCleanup) {
      return;
    }
    const ctx = this.ctx;
    const cleanup = () => {
      for (const ev of UNLOCK_EVENTS) {
        window.removeEventListener(ev, unlock, true);
      }
      if (this.unlockCleanup === cleanup) {
        this.unlockCleanup = null;
      }
    };
    const unlock = () => {
      if (
        this.ctx !== ctx ||
        ctx.state === 'running' ||
        ctx.state === 'closed'
      ) {
        cleanup();
        return;
      }
      if (this.muted || isDocumentHidden()) {
        return;
      }
      kickstartSilentAudio(ctx);
      void ctx
        .resume()
        .then(() => {
          if (this.reconcilePostResume(ctx, cleanup)) {
            if (ctx.state === 'running') cleanup();
          }
        })
        .catch(() => {
          // Autoplay policy blocks AudioContext.resume() until a user gesture.
          if (this.ctx !== ctx || ctx.state === 'closed') cleanup();
        });
    };
    this.unlockCleanup = cleanup;
    for (const ev of UNLOCK_EVENTS) {
      window.addEventListener(ev, unlock, {passive: true, capture: true});
    }
  }

  /**
   * Manually resumes the context — call from a click handler if needed.
   * No-ops while muted or `document.hidden` is true.
   */
  resume() {
    if (this.muted || isDocumentHidden()) {
      return;
    }
    const ctx = this.ensure();
    if (ctx && isResumableAudioState(ctx.state)) {
      this.resumeWithUnlock(ctx);
    }
  }

  /** Prepares to play a one-shot. Returns null when muted, hidden, or unavailable. */
  private begin(): Beat | null {
    if (this.muted || isDocumentHidden()) {
      return null;
    }
    const ctx = this.ensure();
    const out = this.sfxMaster;
    if (!ctx || !out) return null;
    if (isResumableAudioState(ctx.state)) {
      this.resumeWithUnlock(ctx);
    }
    return {ctx, out, now: ctx.currentTime};
  }

  // --- Master controls -------------------------------------------------------

  /** Set master volume (0..1). Affects SFX. */
  setVolume(v: number) {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    if (
      this.master &&
      this.ctx &&
      !this.muted &&
      Number.isFinite(this.ctx.currentTime)
    ) {
      this.master.gain.setValueAtTime(
        this.volume,
        Math.max(0, this.ctx.currentTime),
      );
    }
  }

  /** Toggle global SFX mute. Returns the new muted state. */
  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.sfxMaster && this.ctx && Number.isFinite(this.ctx.currentTime)) {
      this.sfxMaster.gain.setValueAtTime(
        muted ? 0 : 1,
        Math.max(0, this.ctx.currentTime),
      );
    }
    if (!this.ctx || this.ctx.state === 'closed') return;
    if (muted) {
      this.suspendedByHidden = false;
      if (this.ctx.state === 'running') {
        this.suspendAndReconcile(this.ctx);
      }
      return;
    }
    if (isResumableAudioState(this.ctx.state)) {
      if (isDocumentHidden()) {
        this.suspendedByHidden = true;
        return;
      }
      this.suspendedByHidden = false;
      this.resumeWithUnlock(this.ctx);
    }
  }

  getMuteState(): boolean {
    return this.muted;
  }

  // --- Synthesis helpers -----------------------------------------------------

  /** Schedule one enveloped oscillator. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private blip(
    b: Beat,
    at: number,
    o: {
      freq: number;
      freqTo?: number;
      dur: number;
      type?: OscillatorType;
      gain?: number;
      glide?: 'exp' | 'lin';
    },
  ) {
    if (
      !Number.isFinite(at) ||
      !Number.isFinite(o.freq) ||
      !Number.isFinite(o.dur) ||
      o.dur <= 0
    ) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const isLinear = (o.glide ?? 'exp') === 'lin';
    const startFreq = isLinear ? o.freq : Math.max(1, o.freq);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(startFreq, startAt);
    if (o.freqTo !== undefined && Number.isFinite(o.freqTo)) {
      if (isLinear) {
        osc.frequency.linearRampToValueAtTime(o.freqTo, startAt + dur);
      } else {
        // Exponential ramps cannot target <= 0.
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, o.freqTo),
          startAt + dur,
        );
      }
    }

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.15;
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    osc.connect(g);
    g.connect(out);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
  }

  /** Schedule a filtered white-noise burst (impacts, explosions). */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private noiseBurst(
    b: Beat,
    at: number,
    o: {dur: number; gain?: number; from?: number; to?: number},
  ) {
    if (!Number.isFinite(at) || !Number.isFinite(o.dur) || o.dur <= 0) {
      return;
    }
    const {ctx, out} = b;
    const startAt = Math.max(0, at);
    const dur = o.dur;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const fromFreq =
      o.from !== undefined && Number.isFinite(o.from)
        ? Math.max(1, o.from)
        : 1000;
    const toFreq =
      o.to !== undefined && Number.isFinite(o.to) ? Math.max(1, o.to) : 80;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(fromFreq, startAt);
    filter.frequency.exponentialRampToValueAtTime(toFreq, startAt + dur);

    const peak =
      o.gain !== undefined && Number.isFinite(o.gain)
        ? Math.max(0.0001, o.gain)
        : 0.18;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(startAt);
    src.stop(startAt + dur);
  }

  /** Small random multiplier so rapid-fire sounds don't feel robotic. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private vary(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  /**
   * Requests a brief, smooth background music duck from RetroMusicPlayer when
   * an important SFX fanfare or dramatic stinger plays. No-ops when SFX are muted.
   */
  private emitMusicDuck(gain: number, holdMs: number, releaseMs = 340): void {
    if (
      this.muted ||
      isDocumentHidden() ||
      typeof window === 'undefined' ||
      typeof window.dispatchEvent !== 'function'
    ) {
      return;
    }
    try {
      window.dispatchEvent(
        new CustomEvent('alderbrook-audio-duck', {
          detail: {gain, holdMs, releaseMs},
        }),
      );
    } catch {
      // Ignore event dispatch errors in restricted runtimes.
    }
  }

  // --- Sound effects ---------------------------------------------------------

  /** Generic one-shot tone — escape hatch for custom blips. */
  playTone(o: {
    type?: OscillatorType;
    freq: number;
    freqTo?: number;
    dur?: number;
    gain?: number;
  }) {
    const b = this.begin();
    if (!b) return;
    this.blip(b, b.now, {
      type: o.type,
      freq: o.freq,
      freqTo: o.freqTo,
      dur: o.dur ?? 0.15,
      gain: o.gain,
    });
  }

  // INSERT_SFX_HERE
  playCrispClick() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 1200 * v, dur: 0.015, gain: 0.1 });
  }

  playConfirmSelect() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 523.25 * v, dur: 0.1, gain: 0.08 });
    this.blip(b, b.now + 0.08, { type: 'sine', freq: 783.99 * v, dur: 0.15, gain: 0.1 });
  }

  playErrorBuzz() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sawtooth', freq: 150 * v, dur: 0.2, gain: 0.08 });
    this.blip(b, b.now, { type: 'sawtooth', freq: 159 * v, dur: 0.2, gain: 0.08 });
  }

  playSwordClash() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 2800 * v, dur: 0.25, gain: 0.05 });
    this.blip(b, b.now, { type: 'sine', freq: 3420 * v, dur: 0.2, gain: 0.04 });
    this.blip(b, b.now, { type: 'sine', freq: 4150 * v, dur: 0.15, gain: 0.03 });
    this.blip(b, b.now, { type: 'sine', freq: 4980 * v, dur: 0.1, gain: 0.02 });
    this.noiseBurst(b, b.now, { dur: 0.08, gain: 0.08, from: 3000, to: 800 });
  }

  playMeleePunch() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'triangle', freq: 140 * v, freqTo: 30 * v, dur: 0.15, gain: 0.18 });
    this.noiseBurst(b, b.now, { dur: 0.08, gain: 0.1, from: 600, to: 80 });
  }

  playArcadeLaser() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const dur = 0.2;

    const osc = b.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1800 * v, b.now);
    osc.frequency.exponentialRampToValueAtTime(80 * v, b.now + dur);

    const filter = b.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(2000 * v, b.now);
    filter.frequency.exponentialRampToValueAtTime(100 * v, b.now + dur);

    const gain = b.ctx.createGain();
    gain.gain.setValueAtTime(0.12, b.now);
    gain.gain.exponentialRampToValueAtTime(0.0001, b.now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(b.out);

    osc.start(b.now);
    osc.stop(b.now + dur);
  }

  playShieldBlock() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 100 * v, freqTo: 30 * v, dur: 0.2, gain: 0.2 });
    this.noiseBurst(b, b.now, { dur: 0.15, gain: 0.12, from: 500, to: 100 });
  }

  playPotionGulp() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'sine', freq: 320 * v, freqTo: 140 * v, dur: 0.15, gain: 0.1 });
    this.blip(b, b.now + 0.12, { type: 'sine', freq: 280 * v, freqTo: 120 * v, dur: 0.18, gain: 0.08 });
  }

  playCoinPickup() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, { type: 'square', freq: 987.77 * v, dur: 0.1, gain: 0.08 });
    this.blip(b, b.now + 0.08, { type: 'square', freq: 1318.51 * v, dur: 0.2, gain: 0.08 });
  }

  playPowerupChime() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary();
    const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.06, { type: 'sine', freq: freq * v, dur: 0.15, gain: 0.06 });
    });
  }

  playLevelUpStinger() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.32, 950, 380);
    const v = this.vary();
    const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.07, { type: 'sine', freq: freq * v, dur: 0.25, gain: 0.06 });
    });
    const tailTime = notes.length * 0.07;
    this.noiseBurst(b, b.now + tailTime, { dur: 0.8, gain: 0.05, from: 3000, to: 6000 });
    for (let i = 0; i < 5; i++) {
      this.blip(b, b.now + tailTime + i * 0.1, {
        type: 'sine',
        freq: (2000 + i * 500) * this.vary(0.1),
        dur: 0.2,
        gain: 0.03
      });
    }
  }

  playVictoryFanfare() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.28, 1050, 420);
    const v = this.vary();
    const notes = [261.63, 329.63, 392.00, 523.25];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.1, { type: 'sawtooth', freq: freq * v, dur: 0.4, gain: 0.06 });
      this.blip(b, b.now + i * 0.1, { type: 'sine', freq: freq * v, dur: 0.4, gain: 0.04 });
    });
    const chordTime = notes.length * 0.1;
    notes.forEach((freq) => {
      this.blip(b, b.now + chordTime, { type: 'triangle', freq: freq * v, dur: 0.8, gain: 0.06 });
    });
  }

  playDefeatMotif() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.22, 1050, 420);
    const v = this.vary();
    const notes = [311.13, 261.63, 246.94, 196.00];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.15, { type: 'sawtooth', freq: freq * v, dur: 0.3, gain: 0.08 });
      this.blip(b, b.now + i * 0.15, { type: 'sine', freq: freq * 0.5 * v, dur: 0.35, gain: 0.06 });
    });
  }

  // --- Retro 16-bit Fantasy RPG SFX Suite ---

  /** Crisp 16-bit RPG menu cursor / navigation tick. */
  playMenuNav() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.03);
    this.blip(b, b.now, { type: 'square', freq: 880 * v, freqTo: 1175 * v, dur: 0.032, gain: 0.065 });
  }

  /** Metallic armor/weapon latch clink + crisp equip chime. */
  playEquipGear() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.04);
    this.noiseBurst(b, b.now, { dur: 0.04, gain: 0.07, from: 3800, to: 1400 });
    this.blip(b, b.now, { type: 'square', freq: 587.33 * v, dur: 0.06, gain: 0.08 });
    this.blip(b, b.now + 0.055, { type: 'square', freq: 880 * v, dur: 0.11, gain: 0.085 });
    this.blip(b, b.now + 0.055, { type: 'triangle', freq: 1760 * v, dur: 0.09, gain: 0.05 });
  }

  /** Classic 16-bit shop coin jingle & purchase confirm. */
  playShopBuy() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.03);
    this.blip(b, b.now, { type: 'square', freq: 987.77 * v, dur: 0.065, gain: 0.085 });
    this.blip(b, b.now + 0.06, { type: 'square', freq: 1318.51 * v, dur: 0.09, gain: 0.09 });
    this.blip(b, b.now + 0.13, { type: 'triangle', freq: 1567.98 * v, dur: 0.14, gain: 0.08 });
  }

  /** Retro 16-bit blade whoosh + steel slash impact. */
  playSwordSlash() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.05);
    this.noiseBurst(b, b.now, { dur: 0.11, gain: 0.14, from: 4200, to: 520 });
    this.blip(b, b.now + 0.015, { type: 'sawtooth', freq: 620 * v, freqTo: 140 * v, dur: 0.095, gain: 0.11 });
    this.blip(b, b.now + 0.02, { type: 'square', freq: 1760 * v, freqTo: 1120 * v, dur: 0.075, gain: 0.05 });
  }

  /** Shimmering 16-bit arcane/holy spell cast sweep. */
  playSpellCast() {
    const b = this.begin();
    if (!b) return;
    const v = this.vary(0.04);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this.blip(b, b.now + i * 0.032, {
        type: 'square',
        freq: f * v,
        freqTo: f * 1.12 * v,
        dur: 0.09,
        gain: 0.065,
      });
    });
    this.noiseBurst(b, b.now + 0.04, { dur: 0.16, gain: 0.06, from: 2600, to: 6200 });
  }

  /** Dramatic 16-bit elemental weakness / critical hit chime. */
  playWeaknessHit(delaySec = 0) {
    const b = this.begin();
    if (!b) return;
    const t0 = b.now + Math.max(0, delaySec);
    const v = this.vary(0.03);
    this.noiseBurst(b, t0, { dur: 0.12, gain: 0.12, from: 4800, to: 950 });
    this.blip(b, t0, { type: 'triangle', freq: 180 * v, freqTo: 52 * v, dur: 0.14, gain: 0.16 });
    this.blip(b, t0 + 0.02, { type: 'square', freq: 1174.66 * v, dur: 0.08, gain: 0.085 });
    this.blip(b, t0 + 0.075, { type: 'square', freq: 1567.98 * v, dur: 0.14, gain: 0.09 });
  }

  /** Crisp 16-bit Shield Crack SFX (weakness hit chipping an enemy's shield pips without breaking). */
  playShieldCrack(delaySec = 0) {
    const b = this.begin();
    if (!b) return;
    const t0 = b.now + Math.max(0, delaySec);
    const v = this.vary(0.04);
    // Sharp ceramic/crystalline fracture snap
    this.noiseBurst(b, t0, { dur: 0.065, gain: 0.14, from: 5200, to: 1800 });
    // High metallic hairline crack ping + resonant drop
    this.blip(b, t0, { type: 'square', freq: 1567.98 * v, freqTo: 987.77 * v, dur: 0.085, gain: 0.095 });
    this.blip(b, t0 + 0.022, { type: 'triangle', freq: 2349.32 * v, freqTo: 1479.98 * v, dur: 0.1, gain: 0.08 });
    this.blip(b, t0 + 0.055, { type: 'square', freq: 1174.66 * v, dur: 0.075, gain: 0.065 });
  }

  /** Explosive 16-bit Shield Break Shatter SFX (shield drops to 0 -> enemy enters BROKEN stun). */
  playShieldBreakShatter(delaySec = 0) {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.42, 420 + Math.round(Math.max(0, delaySec) * 1000), 280);
    const t0 = b.now + Math.max(0, delaySec);
    const v = this.vary(0.025);
    // Deep bass stun thud
    this.blip(b, t0, { type: 'triangle', freq: 210 * v, freqTo: 38 * v, dur: 0.25, gain: 0.23 });
    // Dual cascading glass/crystal shatter bursts
    this.noiseBurst(b, t0, { dur: 0.15, gain: 0.18, from: 6600, to: 1200 });
    this.noiseBurst(b, t0 + 0.075, { dur: 0.19, gain: 0.13, from: 5800, to: 1500 });
    // Sparkling scattered pixel crystal shards
    const shards = [2637.02, 2093.0, 3135.96, 1760.0, 2349.32, 3520.0];
    shards.forEach((f, i) => {
      this.blip(b, t0 + 0.018 + i * 0.026, {
        type: i % 2 === 0 ? 'square' : 'triangle',
        freq: f * v,
        freqTo: f * 0.86 * v,
        dur: 0.085,
        gain: 0.06,
      });
    });
    // Heroic break confirmation chime (D6 -> A6)
    this.blip(b, t0 + 0.06, { type: 'square', freq: 1174.66 * v, dur: 0.11, gain: 0.095 });
    this.blip(b, t0 + 0.14, { type: 'square', freq: 1760.0 * v, dur: 0.22, gain: 0.1 });
    this.blip(b, t0 + 0.14, { type: 'triangle', freq: 2349.32 * v, dur: 0.24, gain: 0.075 });
  }

  /** Ominous 16-bit Boss Charge Telegraph warning chime (warns 1 turn before party-wide AoE). */
  playBossChargeTelegraph() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.36, 560, 320);
    const t0 = b.now;
    const v = this.vary(0.02);
    // Menacing rising low-end energy charge swell
    this.blip(b, t0, { type: 'sawtooth', freq: 98 * v, freqTo: 233.08 * v, dur: 0.5, gain: 0.085 });
    this.blip(b, t0 + 0.04, { type: 'triangle', freq: 146.83 * v, freqTo: 293.66 * v, dur: 0.44, gain: 0.08 });
    // Three urgent 16-bit metallic tritone danger chimes (G5 + Db6 warning bell)
    const pulses = [0.0, 0.155, 0.31];
    pulses.forEach((at, i) => {
      const pitchBoost = 1 + i * 0.05;
      this.blip(b, t0 + at, { type: 'square', freq: 783.99 * pitchBoost * v, dur: 0.11, gain: 0.085 });
      this.blip(b, t0 + at + 0.015, { type: 'triangle', freq: 1108.73 * pitchBoost * v, dur: 0.12, gain: 0.075 });
    });
  }

  /** Warm 16-bit Campfire wood crackle + cozy pastoral hearth rest jingle. */
  playCampfireRest() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.24, 960, 460);
    const t0 = b.now;
    const v = this.vary(0.025);
    // Warm hearth crackle pops & soft ember glow
    const crackles: Array<[number, number, number]> = [
      [0.0, 0.045, 3600],
      [0.07, 0.035, 4800],
      [0.15, 0.05, 3100],
      [0.26, 0.04, 4400],
      [0.39, 0.055, 3400],
      [0.54, 0.045, 4200],
    ];
    for (const [at, dur, freq] of crackles) {
      this.noiseBurst(b, t0 + at, { dur, gain: 0.075, from: freq, to: 900 });
    }
    // Cozy 16-bit harp/flute campfire rest motif in G major (G4-B4-D5-G5-A5-G5)
    const motif: Array<[number, number, number]> = [
      [392.0, 0.06, 0.14],
      [493.88, 0.16, 0.14],
      [587.33, 0.26, 0.14],
      [783.99, 0.36, 0.16],
      [880.0, 0.48, 0.14],
      [783.99, 0.6, 0.34],
    ];
    for (const [freq, at, dur] of motif) {
      this.blip(b, t0 + at, { type: 'triangle', freq: freq * v, dur, gain: 0.1 });
      this.blip(b, t0 + at, { type: 'sine', freq: freq * 0.5 * v, dur: dur + 0.05, gain: 0.065 });
    }
    this.blip(b, t0 + 0.6, { type: 'triangle', freq: 587.33 * v, dur: 0.36, gain: 0.07 });
    this.blip(b, t0 + 0.6, { type: 'sine', freq: 493.88 * v, dur: 0.36, gain: 0.06 });
  }

  /** Classic 16-bit RPG Inn Sleep Melody (gentle night lullaby into bright morning chord). */
  playInnSleepMelody() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.18, 1720, 520);
    const t0 = b.now;
    const v = this.vary(0.015);
    // Soft descending evening lullaby (C major: G5 -> E5 -> C5 -> D5 -> B4 -> A4 -> G4)
    const lullaby: Array<[number, number, number]> = [
      [783.99, 0.0, 0.15],
      [659.25, 0.14, 0.15],
      [523.25, 0.28, 0.17],
      [587.33, 0.44, 0.15],
      [493.88, 0.58, 0.18],
      [392.0, 0.75, 0.22],
    ];
    for (const [freq, at, dur] of lullaby) {
      this.blip(b, t0 + at, { type: 'triangle', freq: freq * v, dur, gain: 0.105 });
      this.blip(b, t0 + at, { type: 'sine', freq: freq * 0.5 * v, dur: dur + 0.06, gain: 0.065 });
    }
    // Bright morning wake-up arpeggio & sunlit C-major chord resolution
    const morning: Array<[number, number, number]> = [
      [523.25, 1.0, 0.12],
      [659.25, 1.1, 0.12],
      [783.99, 1.2, 0.12],
      [1046.5, 1.31, 0.42],
    ];
    for (const [freq, at, dur] of morning) {
      this.blip(b, t0 + at, { type: 'square', freq: freq * v, dur, gain: 0.065 });
      this.blip(b, t0 + at, { type: 'triangle', freq: freq * v, dur: dur + 0.04, gain: 0.08 });
    }
    // Warm morning chord sustain
    this.blip(b, t0 + 1.31, { type: 'triangle', freq: 523.25 * v, dur: 0.44, gain: 0.07 });
    this.blip(b, t0 + 1.31, { type: 'triangle', freq: 659.25 * v, dur: 0.44, gain: 0.065 });
    this.blip(b, t0 + 1.31, { type: 'triangle', freq: 783.99 * v, dur: 0.44, gain: 0.065 });
  }

  /** Iconic ascending 16-bit RPG level-up fanfare with brassy square harmony. */
  playLevelUpFanfare() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.24, 1120, 440);
    const v = this.vary(0.02);
    const seq: Array<[number, number, number]> = [
      [523.25, 0.0, 0.09],
      [523.25, 0.095, 0.09],
      [523.25, 0.19, 0.09],
      [659.25, 0.29, 0.14],
      [587.33, 0.44, 0.14],
      [659.25, 0.59, 0.12],
      [783.99, 0.72, 0.36],
    ];
    for (const [freq, at, dur] of seq) {
      this.blip(b, b.now + at, { type: 'square', freq: freq * v, dur, gain: 0.085 });
      this.blip(b, b.now + at, { type: 'triangle', freq: freq * 0.5 * v, dur: dur + 0.04, gain: 0.07 });
    }
    this.blip(b, b.now + 0.72, { type: 'square', freq: 1046.5 * v, dur: 0.38, gain: 0.06 });
  }

  /** Heavy 16-bit dungeon stone-grinding mechanism SFX + secret gate unlock chime. */
  playStoneGrind() {
    const b = this.begin();
    if (!b) return;
    this.emitMusicDuck(0.35, 1180, 400);
    const t0 = b.now;
    const v = this.vary(0.03);
    // Floor pressure-plate click latch
    this.blip(b, t0, { type: 'square', freq: 340 * v, freqTo: 180 * v, dur: 0.06, gain: 0.09 });
    // Deep continuous stone-on-stone rumbling scrape bursts
    this.noiseBurst(b, t0 + 0.04, { dur: 0.68, gain: 0.18, from: 420, to: 115 });
    this.noiseBurst(b, t0 + 0.12, { dur: 0.56, gain: 0.12, from: 860, to: 210 });
    // Low gritty grinding stone slab resonances (pulsing friction chunks)
    const grindSteps: Array<[number, number, number]> = [
      [0.05, 84, 62],
      [0.18, 78, 56],
      [0.32, 92, 66],
      [0.46, 74, 52],
    ];
    for (const [at, f0, f1] of grindSteps) {
      this.blip(b, t0 + at, { type: 'sawtooth', freq: f0 * v, freqTo: f1 * v, dur: 0.15, gain: 0.075 });
      this.blip(b, t0 + at, { type: 'triangle', freq: f0 * 0.75 * v, freqTo: f1 * 0.7 * v, dur: 0.16, gain: 0.11 });
    }
    // Heavy final stone-gate stop thud as vines/bars part fully open
    this.blip(b, t0 + 0.64, { type: 'triangle', freq: 135 * v, freqTo: 36 * v, dur: 0.22, gain: 0.22 });
    this.noiseBurst(b, t0 + 0.64, { dur: 0.14, gain: 0.14, from: 320, to: 70 });
    // Classic 16-bit RPG puzzle-solved unlock chime (G5 -> B5 -> D6 -> G6)
    const chime: Array<[number, number, number]> = [
      [783.99, 0.78, 0.11],
      [987.77, 0.87, 0.11],
      [1174.66, 0.96, 0.12],
      [1567.98, 1.06, 0.26],
    ];
    for (const [freq, at, dur] of chime) {
      this.blip(b, t0 + at, { type: 'triangle', freq: freq * v, dur, gain: 0.095 });
      this.blip(b, t0 + at, { type: 'square', freq: freq * 0.5 * v, dur: dur * 0.85, gain: 0.045 });
    }
  }
}

/** Shared singleton — import and use anywhere. */
export const gameAudio = new GameAudio();

// ============================================================================
// GENERAL UTILITIES & MATH HELPERS
// ============================================================================

export const clamp = (value: number, min: number, max: number): number => {
  return Math.max(min, Math.min(max, value));
};

export const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const formatTime = (seconds: number): string => {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export const prepareCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void => {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const displayWidth = Math.floor(width * scale);
  const displayHeight = Math.floor(height * scale);

  if (
    ctx.canvas.width !== displayWidth ||
    ctx.canvas.height !== displayHeight
  ) {
    ctx.canvas.width = displayWidth;
    ctx.canvas.height = displayHeight;
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

export const createFixedStepper = (stepMs: number, maxSubSteps = 5) => {
  let lastTime = 0;
  let accumulator = 0;

  return (time: number, onStep: (deltaSeconds: number) => void): void => {
    if (lastTime === 0) {
      lastTime = time;
      return;
    }

    const frameMs = Math.min(time - lastTime, stepMs * maxSubSteps);
    lastTime = time;
    accumulator += frameMs;

    let steps = 0;
    while (accumulator >= stepMs && steps < maxSubSteps) {
      onStep(stepMs / 1000);
      accumulator -= stepMs;
      steps += 1;
    }
  };
};

/**
 * A 2D coordinate representing a position in the game world.
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * An entity within the game.
 */
export interface Entity extends Position {
  id: string;
  type: string;
  width: number;
  height: number;
  vx: number;
  vy: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The current phase of the game.
 */
export type GamePhase =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'VICTORY'
  | 'LEVEL_COMPLETE';

/**
 * The overall state of the game.
 */
export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
  timer?: number;
  moves?: number;
  lives?: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The music track to be used in the game.
 */
export interface MusicTrack {
  name: string;
  url: string;
  description: string;
}

declare global {
  interface Window {
    PlaygroundSDK: any;
  }
}

/**
 * Configuration for a sprite sheet.
 */
export interface SpriteConfig {
  url: string;
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
}

/**
 * Preloads all assets defined in the manifest.
 * Returns a dictionary of loaded images (keyed by manifest ID) and a loading state.
 *
 * WARNING: Generated sprites already have transparent backgrounds removed server-side.
 * Do not run client-side `ctx.getImageData()` loops to strip backgrounds. If you ever
 * call `ctx.getImageData()`, wrap it in `try / catch` and fall back to raw `ctx.drawImage()`
 * in case an external asset fell back to `no-cors` loading.
 */
export function useAssets(manifest: Record<string, string>) {
  const [assets, setAssets] = useState<Record<string, HTMLImageElement | null>>(
    {},
  );
  const [isReady, setIsReady] = useState(false);

  // Stringify the manifest to prevent infinite re-renders if an inline object is passed
  const manifestStr = JSON.stringify(manifest);

  useEffect(() => {
    const currentManifest = JSON.parse(manifestStr) as Record<string, string>;
    const urls = Object.entries(currentManifest);
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }

    let loadedCount = 0;
    const loadedAssets: Record<string, HTMLImageElement | null> = {};

    urls.forEach(([id, url]) => {
      const img = new Image();
      let retriedWithoutCors = false;
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedAssets[id] = img; // Keyed by manifest ID for easy lookup
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.onerror = () => {
        if (!retriedWithoutCors) {
          retriedWithoutCors = true;
          img.removeAttribute('crossorigin');
          img.src = url;
          return;
        }
        console.warn(`[AssetPreloader] Failed to load asset: ${id} at ${url}`);
        loadedAssets[id] = null;
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.src = url;
    });
  }, [manifestStr]);

  return {assets, isReady};
}

/**
 * Safely draws an entire image asset on the canvas. If the asset failed to load,
 * falls back to rendering a primitive geometric shape to prevent crashing.
 *
 * Note: Draws from top-left (consistent with standard Canvas drawImage).
 *
 * WARNING: This draws the WHOLE source image (5-arg drawImage) and does not support
 * frame extraction. For animated spritesheets, use the `html-sprite-renderer` skill
 * (`SpriteRenderer` class) instead.
 */
export function drawAsset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    fallbackDraw(ctx);
  }
}

/**
 * Robust background drawing function.
 * If a background image is provided, it draws it covering the full canvas width and height.
 * If camera coordinates are provided, it can optionally do parallax scrolling.
 * If the image fails to load, it falls back to a solid color.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null | undefined,
  canvasWidth: number,
  canvasHeight: number,
  fallbackColor = '#222222',
  camX = 0,
  camY = 0,
) {
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    // Parallax logic: scroll the background slightly slower than the camera
    const parallaxFactor = 0.5;
    const bgX = (camX * parallaxFactor) % canvasWidth;
    const bgY = (camY * parallaxFactor) % canvasHeight;

    // Draw a 2x2 grid of the background image to ensure the whole screen is covered during scrolling
    ctx.drawImage(bgImg, -bgX, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX + canvasWidth, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX, -bgY + canvasHeight, canvasWidth, canvasHeight);
    ctx.drawImage(
      bgImg,
      -bgX + canvasWidth,
      -bgY + canvasHeight,
      canvasWidth,
      canvasHeight,
    );
  } else {
    // Fallback to solid color
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

const MOBILE_MAX_WIDTH_PX = 768;
const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 960;
const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 540;

function computeIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
  const isIpadOs =
    /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const touchPhoneLandscape =
    hasTouch &&
    window.innerWidth <= MOBILE_LANDSCAPE_MAX_WIDTH_PX &&
    window.innerHeight <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX;
  const small = window.innerWidth < MOBILE_MAX_WIDTH_PX;
  return ua || isIpadOs || coarsePointer || touchPhoneLandscape || small;
}

/**
 * Detects mobile/touch devices, including landscape phone viewports in
 * Chrome DevTools touch emulation without activating on full-size touch
 * laptops. Reacts to viewport resize, orientation changes, and DevTools
 * touch-emulation media query changes.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(computeIsMobile);

  useEffect(() => {
    const update = () => {
      setIsMobile(computeIsMobile());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mql?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);

  return isMobile;
}

/**
 * Tracks whether the document is visible (`!document.hidden`) so render loops,
 * physics, and post-processing can sleep while the tab or WebView is hidden.
 */
export function usePageVisibility(): boolean {
  const [visible, setVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setVisible(!document.hidden);
    };
    const handlePageHide = () => {
      setVisible(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', handleVisibilityChange);
      window.addEventListener('pagehide', handlePageHide);
    }
    handleVisibilityChange();
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pageshow', handleVisibilityChange);
        window.removeEventListener('pagehide', handlePageHide);
      }
    };
  }, []);

  return visible;
}
