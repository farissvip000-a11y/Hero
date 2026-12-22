// Single async boundary for heavy content packs (Round 7). Every
// dynamic import of contentHeavy goes through here so Metro emits one
// async segment instead of hoisting the packs into the entry bundle.
export type HeavyContent = typeof import('./contentHeavy');

let promise: Promise<HeavyContent> | null = null;

export function loadHeavyContent(): Promise<HeavyContent> {
  if (!promise) promise = import('./contentHeavy');
  return promise;
}
