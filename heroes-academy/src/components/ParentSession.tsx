// Shared parent lock-session (SECURITY_PARENT_01 §7.3 / H3): ONE
// module-level session for the parent dashboard and every ParentPinGate
// tool, so an unlock can never leak between surfaces. Relocks on: app
// background/inactive, 120s idle (activity resets — re-audit M-C:
// touch is wired to parent-area interactions below and in
// ParentPinGate, so the 120s window is idle-based, not absolute from
// unlock), leaving the parent area (focus loss via RelockOnLeave),
// and an explicit lock button. Pure rules in
// src/engine/parentSession.ts.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  lockedSession,
  parentObservedBy,
  relockReason,
  shouldTouchSession,
  subtoolNeedsReauth,
  touchSession,
  unlockSession,
  type ParentSessionState,
} from '../engine/parentSession';

let session: ParentSessionState = lockedSession();
const listeners = new Set<() => void>();
let watchersStarted = false;

function emit(): void {
  listeners.forEach((fn) => fn());
}

function setSession(next: ParentSessionState): void {
  session = next;
  emit();
}

export function lockParentSession(): void {
  if (session.unlockedAt !== null) setSession(lockedSession());
}

export function unlockParentSession(): void {
  setSession(unlockSession(Date.now()));
}

/**
 * Activity heartbeat (M-C): parent-area touches/keys/scrolls call this
 * so an active parent is not relocked 120s after unlock. Throttled by
 * shouldTouchSession; a locked session is never revived by activity.
 */
export function touchParentSession(): void {
  const now = Date.now();
  if (shouldTouchSession(session, now)) setSession(touchSession(session, now));
}

export function getParentSessionState(): ParentSessionState {
  return session;
}

export function parentSessionNeedsReauth(): boolean {
  return subtoolNeedsReauth(session, Date.now());
}

function startWatchers(): void {
  if (watchersStarted) return;
  watchersStarted = true;
  AppState.addEventListener('change', (next) => {
    const reason = relockReason(session, {
      appState: next === 'active' ? 'active' : next === 'background' ? 'background' : 'inactive',
      nowMs: Date.now(),
    });
    if (reason) lockParentSession();
  });
  setInterval(() => {
    const reason = relockReason(session, {
      appState: AppState.currentState === 'active' ? 'active' : 'background',
      nowMs: Date.now(),
    });
    if (reason) lockParentSession();
  }, 5000);
  // M-C: real activity (pointer, keys, wheel, touch) refreshes the idle
  // clock on web; native touches are wired via ParentPinGate's wrapper.
  // Listeners only ever touch an UNLOCKED session (see touchParentSession).
  if (Platform.OS === 'web') {
    const w = globalThis as { addEventListener?: (t: string, fn: () => void, o?: { passive: boolean }) => void };
    if (w.addEventListener) {
      for (const evt of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
        w.addEventListener(evt, touchParentSession, { passive: true });
      }
    }
  }
}

export interface ParentSessionApi {
  unlocked: boolean;
  unlock: () => void;
  lock: () => void;
  touch: () => void;
  needsReauth: () => boolean;
  /**
   * Session-derived measurement attribution (M-D): 'parent' only while
   * this PIN session is unlocked, otherwise null — never hardcoded.
   */
  observedBy: () => 'parent' | null;
}

export function useParentSession(): ParentSessionApi {
  const [, setTick] = useState(0);
  useEffect(() => {
    startWatchers();
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  const lock = useCallback(lockParentSession, []);
  const unlock = useCallback(unlockParentSession, []);
  const touch = useCallback(touchParentSession, []);
  const needsReauth = useCallback(parentSessionNeedsReauth, []);
  const observedBy = useCallback(() => parentObservedBy(session), []);
  return { unlocked: session.unlockedAt !== null, unlock, lock, touch, needsReauth, observedBy };
}

/**
 * Render inside a parent-area screen: losing focus (navigating to any
 * child world) relocks the shared session.
 */
export function RelockOnLeave() {
  useFocusEffect(
    useCallback(() => {
      return () => lockParentSession();
    }, []),
  );
  return null;
}
