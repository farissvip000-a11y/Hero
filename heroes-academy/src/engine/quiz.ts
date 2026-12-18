export interface Choice { id: string; label: string; emoji?: string; }
export function makeChoices<T extends Choice>(correct: T, pool: T[], count = 4, seed = 1): T[] {
  const others = pool.filter((p) => p.id !== correct.id);
  const picked: T[] = [];
  let s = seed;
  while (picked.length < count - 1 && others.length) {
    s = (s * 9301 + 49297) % 233280;
    picked.push(others.splice(s % others.length, 1)[0]);
  }
  const all = [correct, ...picked];
  return all.sort((a, b) => ((a.id.charCodeAt(0) + seed) % 7) - ((b.id.charCodeAt(0) + seed) % 7));
}
