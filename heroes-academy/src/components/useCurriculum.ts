// Round 7 bundle split: curriculum book JSONs (883KB) load on demand.
import { useEffect, useState } from 'react';

export type CurriculumModule = typeof import('../content/curriculumContent');

export function useCurriculum(): CurriculumModule['curriculumContent'] | null {
  const [mod, setMod] = useState<CurriculumModule['curriculumContent'] | null>(null);
  useEffect(() => {
    let live = true;
    import('../content/curriculumContent')
      .then((m) => { if (live) setMod(m.curriculumContent); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);
  return mod;
}
