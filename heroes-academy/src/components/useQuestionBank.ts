// Round 7 bundle split: questionBank (and the heavy packs behind it)
// loads on demand so game/review routes keep it out of the entry bundle.
import { useEffect, useState } from 'react';

export type QuestionBankModule = typeof import('./questionBank');

export function useQuestionBank(): QuestionBankModule | null {
  const [mod, setMod] = useState<QuestionBankModule | null>(null);
  useEffect(() => {
    let live = true;
    import('./questionBank')
      .then(async (m) => { await m.initQuestionBank(); if (live) setMod(m); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);
  return mod;
}
