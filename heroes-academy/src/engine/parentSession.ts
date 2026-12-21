// Parent lock-session pure logic (SECURITY_PARENT_01 §6.1/§7.2–7.3,
// director decisions: exactly 4 digits, 60s lockout after 5 failures,
// relock on background / 120s idle / leaving the parent area).
// UI wiring lives in src/components/ParentSession.tsx.

export const PIN_PATTERN = /^\d{4}$/;
export const PIN_MAX_FAILURES = 5;
export const PIN_LOCK_MS = 60 * 1000;
export const PARENT_IDLE_RELOCK_MS = 120 * 1000;
export const PARENT_SUBTOOL_REAUTH_MS = 5 * 60 * 1000;
export const ADULT_LONG_PRESS_MS = 3000;

export function isValidPinFormat(pin: string): boolean {
  return PIN_PATTERN.test(pin);
}

/** Keep only digits, max 4 — used by every PIN input. */
export function sanitizePinInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

export type PinSetupError = 'format' | 'mismatch' | null;

export function validatePinSetup(pin: string, confirm: string): PinSetupError {
  if (!isValidPinFormat(pin)) return 'format';
  if (pin !== confirm) return 'mismatch';
  return null;
}

export interface PinGuardState {
  failures: number;
  lockedUntil: number;
}

export interface PinGuardOutcome {
  state: PinGuardState;
  ok: boolean;
  locked: boolean;
  retryAfterSec: number;
}

/** One guarded attempt: 5 failures lock for 60s (director decision). */
export function nextPinGuardState(
  state: PinGuardState,
  pinCorrect: boolean,
  nowMs: number,
): PinGuardOutcome {
  if (state.lockedUntil > nowMs) {
    return {
      state,
      ok: false,
      locked: true,
      retryAfterSec: Math.ceil((state.lockedUntil - nowMs) / 1000),
    };
  }
  if (pinCorrect) {
    return { state: { failures: 0, lockedUntil: 0 }, ok: true, locked: false, retryAfterSec: 0 };
  }
  const failures = state.failures + 1;
  if (failures >= PIN_MAX_FAILURES) {
    return {
      state: { failures: 0, lockedUntil: nowMs + PIN_LOCK_MS },
      ok: false,
      locked: true,
      retryAfterSec: PIN_LOCK_MS / 1000,
    };
  }
  return { state: { failures, lockedUntil: 0 }, ok: false, locked: false, retryAfterSec: 0 };
}

export interface ParentSessionState {
  unlockedAt: number | null;
  lastActivityAt: number | null;
}

export function lockedSession(): ParentSessionState {
  return { unlockedAt: null, lastActivityAt: null };
}

export function unlockSession(nowMs: number): ParentSessionState {
  return { unlockedAt: nowMs, lastActivityAt: nowMs };
}

export function touchSession(state: ParentSessionState, nowMs: number): ParentSessionState {
  if (state.unlockedAt === null) return state;
  return { ...state, lastActivityAt: nowMs };
}

/** Activity touches are throttled so scroll/touch storms cannot thrash renders. */
export const TOUCH_THROTTLE_MS = 5000;

/**
 * Should an activity event refresh the idle clock now? (Re-audit M-C:
 * touch() existed but was never wired, so the 120s relock was absolute
 * from unlock instead of idle-based.) Locked sessions never touch.
 */
export function shouldTouchSession(state: ParentSessionState, nowMs: number): boolean {
  if (state.unlockedAt === null) return false;
  if (state.lastActivityAt === null) return true;
  return nowMs - state.lastActivityAt >= TOUCH_THROTTLE_MS;
}

/**
 * Attribution for parent-observed measurements (re-audit M-D): a record
 * may claim `observedBy: 'parent'` ONLY while a parent PIN session is
 * actually unlocked. Derived from the session — never hardcoded.
 */
export function parentObservedBy(state: ParentSessionState): 'parent' | null {
  return state.unlockedAt !== null ? 'parent' : null;
}

export type RelockReason = 'background' | 'idle' | 'left-parent-area' | 'explicit' | null;

/**
 * Should the parent session relock now? Background/inactive always
 * relocks; 120s without activity relocks; leaving the parent area
 * relocks (handled by the caller passing leftArea=true).
 */
export function relockReason(
  state: ParentSessionState,
  opts: { appState: 'active' | 'background' | 'inactive'; nowMs: number; leftArea?: boolean },
): RelockReason {
  if (state.unlockedAt === null) return null;
  if (opts.leftArea) return 'left-parent-area';
  if (opts.appState !== 'active') return 'background';
  if (state.lastActivityAt !== null && opts.nowMs - state.lastActivityAt >= PARENT_IDLE_RELOCK_MS) {
    return 'idle';
  }
  return null;
}

/** Opening a parent sub-tool re-asks for the PIN after 5 minutes. */
export function subtoolNeedsReauth(state: ParentSessionState, nowMs: number): boolean {
  if (state.unlockedAt === null) return true;
  return nowMs - state.unlockedAt > PARENT_SUBTOOL_REAUTH_MS;
}

export function lockoutCountdownSec(lockedUntil: number, nowMs: number): number {
  return Math.max(0, Math.ceil((lockedUntil - nowMs) / 1000));
}

/** Forgot-PIN wipe confirmation: the parent must type «مسح» exactly. */
export function isWipeConfirmText(text: string): boolean {
  return text.trim() === 'مسح';
}

export type ForgotWipeStep = 'export' | 'wipe';

/**
 * Forgot-PIN commit plan (re-audit M-A): the backup export exists ONLY
 * as the first step of one atomic commit that ends in the wipe. No
 * steps are authorized until the «مسح» confirmation is typed, so
 * cancelling before the commit exports nothing, and once the commit
 * starts there is no cancellable state between export and wipe —
 * the unauthenticated export-then-cancel path is closed.
 */
export function forgotWipeSteps(wipeText: string, wantExport: boolean): ForgotWipeStep[] {
  if (!isWipeConfirmText(wipeText)) return [];
  return wantExport ? ['export', 'wipe'] : ['wipe'];
}
