import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SkillProgress { attempts: number; correct: number; streak: number; lastDay: string; sessions: number; nextReview: string; }
export interface Profile { name: string; age: string; grade: string; avatar: string; }
export interface RewardsState { xp: number; coins: number; stars: number; }

const today = () => new Date().toISOString().slice(0, 10);
function addDays(days: number): string { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
async function readJson<T>(key: string, fallback: T): Promise<T> {
  try { const raw = await AsyncStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
async function writeJson(key: string, value: unknown): Promise<void> { await AsyncStorage.setItem(key, JSON.stringify(value)); }

export async function getProfile(): Promise<Profile | null> { return readJson<Profile | null>('profile', null); }
export async function saveProfile(p: Profile): Promise<void> { await writeJson('profile', p); }

export async function getRewards(): Promise<RewardsState> { return readJson<RewardsState>('rewards', { xp: 0, coins: 0, stars: 0 }); }
export async function addXp(amount: number): Promise<RewardsState> {
  const r = await getRewards();
  r.xp += amount; r.coins += Math.floor(amount / 10); if (amount >= 20) r.stars += 1;
  await writeJson('rewards', r); return r;
}
export async function spendCoins(amount: number): Promise<boolean> {
  const r = await getRewards(); if (r.coins < amount) return false;
  r.coins -= amount; await writeJson('rewards', r); return true;
}

export async function getAllMastery(): Promise<Record<string, SkillProgress>> { return readJson('mastery', {}); }
export async function recordAttempt(skillId: string, correct: boolean): Promise<SkillProgress> {
  const all = await getAllMastery();
  const prev: SkillProgress = all[skillId] ?? { attempts: 0, correct: 0, streak: 0, lastDay: '', sessions: 0, nextReview: today() };
  const isNewDay = prev.lastDay !== today();
  const next: SkillProgress = {
    attempts: prev.attempts + 1,
    correct: prev.correct + (correct ? 1 : 0),
    streak: correct ? prev.streak + 1 : 0,
    lastDay: today(),
    sessions: prev.sessions + (isNewDay ? 1 : 0),
    nextReview: addDays(!correct ? 1 : prev.streak >= 3 ? 7 : prev.streak >= 2 ? 3 : 1),
  };
  all[skillId] = next; await writeJson('mastery', all); return next;
}
export function masteryScore(p: SkillProgress): number { return p.attempts ? p.correct / p.attempts : 0; }
export function isMastered(p: SkillProgress): boolean { return p.attempts >= 8 && p.sessions >= 2 && masteryScore(p) >= 0.8; }
export async function getDueReviews(): Promise<string[]> {
  const all = await getAllMastery();
  return Object.entries(all).filter(([, p]) => p.nextReview <= today() && !isMastered(p)).map(([id]) => id);
}
export async function getWeakSkills(limit = 8): Promise<string[]> {
  const all = await getAllMastery();
  return Object.entries(all).filter(([, p]) => p.attempts >= 2 && masteryScore(p) < 0.7)
    .sort((a, b) => masteryScore(a[1]) - masteryScore(b[1])).slice(0, limit).map(([id]) => id);
}
export async function getMasteredSkills(): Promise<string[]> {
  const all = await getAllMastery();
  return Object.entries(all).filter(([, p]) => isMastered(p)).map(([id]) => id);
}

function hashPin(pin: string): string { let h = 0; for (let i = 0; i < pin.length; i++) h = (h * 31 + pin.charCodeAt(i)) >>> 0; return String(h); }
export async function hasParentPin(): Promise<boolean> { return (await AsyncStorage.getItem('parentPin')) !== null; }
export async function setParentPin(pin: string): Promise<void> { await AsyncStorage.setItem('parentPin', hashPin(pin)); }
export async function checkParentPin(pin: string): Promise<boolean> { return (await AsyncStorage.getItem('parentPin')) === hashPin(pin); }

export async function addSessionSeconds(seconds: number): Promise<void> {
  const total = Number((await AsyncStorage.getItem('totalSeconds')) ?? 0);
  await AsyncStorage.setItem('totalSeconds', String(total + seconds));
}
export async function getTotalMinutes(): Promise<number> { return Math.round(Number((await AsyncStorage.getItem('totalSeconds')) ?? 0) / 60); }
export async function saveAssessment(subject: string, placedSkill: string): Promise<void> { await AsyncStorage.setItem(`placement:${subject}`, placedSkill); }
export async function getPlacement(subject: string): Promise<string | null> { return AsyncStorage.getItem(`placement:${subject}`); }
export async function resetAllProgress(): Promise<void> { await AsyncStorage.multiRemove(['mastery', 'rewards', 'totalSeconds', 'placement:arabic', 'placement:math', 'placement:english']); }
