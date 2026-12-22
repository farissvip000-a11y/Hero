// Round 7 bundle split: heavy content packs load on demand. Screens use
// this hook instead of statically importing contentHeavy, so Metro keeps
// the packs in an async chunk instead of the entry bundle. While the
// chunk loads, screens show a short loading line.
import { useEffect, useState } from 'react';
import { loadHeavyContent, type HeavyContent } from './heavyLoader';

export type { HeavyContent };

export function useHeavyContent(): HeavyContent | null {
  const [mod, setMod] = useState<HeavyContent | null>(null);
  useEffect(() => {
    let live = true;
    loadHeavyContent()
      .then((m) => { if (live) setMod(m); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);
  return mod;
}
