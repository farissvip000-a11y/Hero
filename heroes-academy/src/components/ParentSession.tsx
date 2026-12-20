// Shared parent lock-session (SECURITY_PARENT_01 §7.3 / H3): ONE
// module-level session for the parent dashboard and every ParentPinGate
// tool, so an unlock can never leak between surfaces. Relocks on: app
// background/inactive, 120s idle (activity resets), leaving the parent
// area (focus loss via RelockOnLeave), and an explicit lock button.
// Pure rules in src/engine/parentSession.ts.
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  lockedSession,
  relockReason,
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

export function touchParentSession(): void {
  if (session.unlockedAt !== null) setSession(touchSession(session, Date.now()));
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
}

export interface ParentSessionApi {
  unlocked: boolean;
  unlock: () => void;
  lock: () => void;
  touch: () => void;
  needsReauth: () => boolean;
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
  return { unlocked: session.unlockedAt !== null, unlock, lock, touch, needsReauth };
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
