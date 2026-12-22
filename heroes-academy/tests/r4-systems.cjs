// Round 4 systems tests (workstream C): parent summary comprehension,
// motivation fairness edge cases, game-transfer disjointness/gains.
// Run: npx tsc src/engine/*.ts --module commonjs --target es2020 --outDir /tmp/ha-test-r4
//      node tests/r4-systems.cjs
const assert = require('assert');
let passed = 0;
function eq(actual, expected, msg) { assert.strictEqual(actual, expected, msg); passed++; }
function ok(cond, msg) { assert.ok(cond, msg); passed++; }

const ps = require('/tmp/ha-test-r4/parentSummary.js');
const rw = require('/tmp/ha-test-r4/rewards.js');
const gt = require('/tmp/ha-test-r4/gameTransfer.js');

// ---------------------------------------------------------------- parentSummary
const thinSkill = {
  skillId: 'ar-letter-sounds', titleAr: 'أصوات الحروف', domain: 'arabic',
  attempts: 3, correct: 3, independentAttempts: 3, independentCorrect: 3, sessions: 1,
  history: [{ day: '2026-12-18', attempts: 3, correct: 3 }],
};
const thin = ps.buildParentSummary([thinSkill]);
ok(thin.uncertaintyAr && thin.uncertaintyAr.includes('قليلة'), 'thin data carries uncertainty wording');
eq(thin.masteredClaimedAr.length, 0, 'no mastery claim without evidence (3 independent, 1 session)');
ok(!thin.linesAr.join(' ').includes('أتقن بثقة'), 'thin summary never prints a mastery claim');
ok(thin.sampleAr.includes('3 محاولة مستقلة'), 'sample size stated with denominator');
ok(thin.linesAr.some((l) => l.includes('حجم العينة')), 'sample-size line rendered');

const strongSkill = {
  skillId: 'math-add-carry', titleAr: 'الجمع بالحمل', domain: 'math',
  attempts: 14, correct: 12, independentAttempts: 12, independentCorrect: 11, sessions: 3,
  history: [
    { day: '2026-12-15', attempts: 7, correct: 4 },
    { day: '2026-12-16', attempts: 7, correct: 6 },
    { day: '2026-12-17', attempts: 7, correct: 7 },
    { day: '2026-12-18', attempts: 7, correct: 7 },
  ],
};
const weakSkill = {
  skillId: 'ar-blending', titleAr: 'تركيب الكلمات', domain: 'arabic',
  attempts: 10, correct: 4, independentAttempts: 8, independentCorrect: 3, sessions: 2,
  history: [
    { day: '2026-12-17', attempts: 5, correct: 2 },
    { day: '2026-12-18', attempts: 5, correct: 2 },
  ],
};
const full = ps.buildParentSummary([strongSkill, weakSkill]);
eq(full.masteredClaimedAr.length, 1, 'mastery claimed only with sufficient independent evidence');
eq(full.masteredClaimedAr[0], 'الجمع بالحمل');
ok(full.improvedAr.some((l) => l.includes('الجمع بالحمل')), 'improvement detected vs own earlier attempts');
eq(full.needsWork.length, 1, 'weak skill listed for work');
ok(full.needsWork[0].actionAr.length > 20, 'weak skill gets one concrete home action');
ok(full.needsWork[0].sampleAr.includes('8 محاولة مستقلة'), 'weak-skill line carries its sample size');
eq(full.uncertaintyAr, null, 'sufficient data needs no uncertainty disclaimer');
ok(ps.hasMasteryEvidence(strongSkill) && !ps.hasMasteryEvidence(weakSkill), 'mastery evidence gate');
ok(ps.homeActionForSkill('math-money', 'النقود').includes('الدكان'), 'money skill home action is concrete');
ok(ps.homeActionForSkill('unknown-skill', 'مهارة ما').includes('مهارة ما'), 'fallback home action names the skill');

const empty = ps.buildParentSummary([]);
ok(empty.headlineAr.includes('لم يبدأ'), 'empty week headline is honest');
ok(empty.uncertaintyAr !== null, 'empty week is thin data');

// shared-report privacy: name excluded by default, opt-in only
const anon = ps.buildShareableReport(full, { childName: 'أحمد' });
ok(!anon.includes('أحمد'), 'shared report excludes child name by default');
ok(anon.includes('بطلنا'), 'pseudonym used by default');
ok(anon.includes('لا يحتوي على اسم الطفل'), 'privacy note present');
const named = ps.buildShareableReport(full, { childName: 'أحمد', includeName: true });
ok(named.includes('أحمد'), 'name appears only after explicit opt-in');
eq(ps.stripChildName('تقرير أحمد الأسبوعي', 'أحمد'), 'تقرير بطلنا الأسبوعي', 'stripChildName replaces every occurrence');
eq(ps.stripChildName('نص بلا اسم', null), 'نص بلا اسم', 'stripChildName tolerates missing name');

// ---------------------------------------------------------------- rewards fairness
const hintHeavy = rw.computeReward({ base: 20, independent: false, hintLevel: 4 });
const independent = rw.computeReward({ base: 20, independent: true, hintLevel: 0 });
eq(hintHeavy.participationXp, independent.participationXp, 'hints never reduce participation XP');
ok(hintHeavy.xp >= 10, 'hint-heavy child still earns at least the participation half');
ok(hintHeavy.xp > 0 && hintHeavy.coins >= 0, 'hint-heavy child never loses XP');
eq(hintHeavy.stars, 0, 'stars stay gated on independent work');
eq(independent.stars, 1, 'independent substantial work earns a star');
for (let lvl = 0; lvl <= 6; lvl++) {
  const r = rw.computeReward({ base: 20, independent: lvl === 0, hintLevel: lvl });
  ok(r.xp >= r.participationXp && r.participationXp >= 10, `hint level ${lvl} keeps the XP floor`);
}
// absence decay: none, any length
const before = { xp: 250, coins: 12, stars: 3 };
for (const days of [0, 1, 7, 30, 365]) {
  const after = rw.preserveRewardsAfterAbsence(before, days);
  eq(after.xp, 250, `absence ${days}d: XP preserved`);
  eq(after.coins, 12, `absence ${days}d: coins preserved`);
  eq(after.stars, 3, `absence ${days}d: stars preserved`);
}
// reload-farming idempotence: deterministic recompute + achievement grant once
const input = { base: 20, independent: true, hintLevel: 0, sameDayRepeats: 2 };
eq(JSON.stringify(rw.computeReward(input)), JSON.stringify(rw.computeReward(input)), 'reward recompute is deterministic');
const stats = { xp: 0, masteredCount: 0, stableCount: 0, lettersMastered: 7, unseenWordsRead: 0, storiesUnderstood: 0, additionMastered: false, tablesMastered: 0, reviewsCompleted: 0, weakImproved: 0 };
const first = rw.newlyEarnedAchievements(stats, []);
eq(first.length, 1, 'achievement earned once');
eq(rw.newlyEarnedAchievements(stats, first.map((a) => a.id)).length, 0, 'reload cannot re-grant an achievement');
// delayed-review bonus: retention pass pays more mastery XP than the same work fresh
const fresh = rw.computeReward({ base: 20, independent: true, hintLevel: 0 });
const delayed = rw.computeReward({ base: 20, independent: true, hintLevel: 0, retentionPass: true });
ok(delayed.masteryXp > fresh.masteryXp, 'delayed retention success earns a bonus');
ok(delayed.xp > fresh.xp, 'delayed bonus reaches total XP');
// repeat farming: mastery stops, participation diminishes but never below 1
const farmed = rw.computeReward({ base: 20, independent: true, hintLevel: 0, sameDayRepeats: 10 });
eq(farmed.masteryXp, 0, 'same-item farming stops earning mastery XP');
ok(farmed.participationXp >= 1 && farmed.participationXp < fresh.participationXp, 'participation diminishes, never negative');
// sticker pressure: no negative states anywhere in the reward grid
for (const base of [0, 5, 10, 20, 50]) {
  for (const hintLevel of [0, 2, 4]) {
    for (const sameDayRepeats of [0, 3, 10]) {
      const r = rw.computeReward({ base, independent: hintLevel === 0, hintLevel, sameDayRepeats, retentionPass: true, improvedWeak: true, weakReturn: true });
      ok(r.xp >= 0 && r.coins >= 0 && r.stars >= 0 && r.participationXp >= 0 && r.masteryXp >= 0, `no negative reward state (base=${base}, hint=${hintLevel}, repeats=${sameDayRepeats})`);
    }
  }
}
ok(rw.weakSkillReturnBonus({ wasWeak: false, daysAway: 30 }) === 0, 'no weak-return bonus for non-weak skills');
ok(rw.weakSkillReturnBonus({ wasWeak: true, daysAway: 30, independentCorrect: true }) > rw.weakSkillReturnBonus({ wasWeak: true, daysAway: 0 }), 'returning after absence is rewarded, not punished');

// ---------------------------------------------------------------- game transfer
for (const gameId of gt.GAME_IDS) {
  for (const seed of [1, 2, 3, 7, 42]) {
    const test = gt.buildTransferTest(gameId, seed);
    const dis = gt.checkTransferDisjointness(test);
    ok(dis.ok, `${gameId} seed ${seed}: pre/post/delayed disjoint (${dis.overlaps.join(',')})`);
    eq(test.pre.length, test.post.length, `${gameId}: pre/post equivalent size`);
    eq(test.post.length, test.delayed.length, `${gameId}: delayed equivalent size`);
    const keys = new Set([...test.pre, ...test.post, ...test.delayed].map((i) => i.itemKey));
    eq(keys.size, test.pre.length + test.post.length + test.delayed.length, `${gameId} seed ${seed}: no repeated itemKey`);
  }
}
// gain math: pre 2/8 -> post 6/8 = +0.5; delayed 5/8 retains +0.375
const t = gt.buildTransferTest('letter-hunter', 5);
const answerN = (items, n) => items.map((it, i) => (i < n ? it.answer : it.options.find((o) => o !== it.answer)));
const pre = gt.scoreTransferSet(t.pre, answerN(t.pre, 2));
const post = gt.scoreTransferSet(t.post, answerN(t.post, 6));
const delayedSet = gt.scoreTransferSet(t.delayed, answerN(t.delayed, 5));
eq(pre.accuracy, 0.25, 'pre accuracy math');
eq(post.accuracy, 0.75, 'post accuracy math');
const gain = gt.scoreTransfer(pre, post, delayedSet);
ok(Math.abs(gain.gain - 0.5) < 1e-9, 'transfer gain = post - pre');
ok(Math.abs(gain.retentionGain - 0.375) < 1e-9, 'retention gain = delayed - pre');
eq(gain.independentGainCount, 4, 'independent gain count');
ok(gain.improved && gain.retained === true, 'improved and retained verdicts');
// hinted answers never count as independent
const hinted = gt.scoreTransferSet(t.post, answerN(t.post, 8), t.post.map(() => true));
eq(hinted.independentCorrect, 0, 'hinted correct answers are not independent evidence');
eq(hinted.accuracy, null, 'all-hinted set has no independent accuracy');
// transferReport: sample sizes + uncertainty + unmeasured wording
const report = gt.transferReport([
  { gameId: 'letter-hunter', independentCorrect: 6, attempts: 8, preAccuracy: 0.25, postAccuracy: 0.75, delayedAccuracy: 0.625 },
  { gameId: 'shop', independentCorrect: 3, attempts: 8 },
]);
const lh = report.entries.find((e) => e.gameId === 'letter-hunter');
eq(lh.roundsMeasured, 1, 'measured rounds counted');
ok(Math.abs(lh.meanGain - 0.5) < 1e-9, 'report mean gain math');
ok(lh.summaryAr.includes('1 جولة مقاسة'), 'report states its sample size');
ok(lh.summaryAr.includes('إشارة أولية'), 'single-round gain carries uncertainty wording');
const shop = report.entries.find((e) => e.gameId === 'shop');
ok(shop.summaryAr.includes('لا نستطيع الحكم'), 'unmeasured game makes no effect claim');
eq(report.gamesWithGain.length, 1, 'games with gain listed');
ok(report.overallAr.includes('انتقال تعلم حقيقي'), 'overall verdict in parent Arabic');
const emptyReport = gt.transferReport([]);
ok(emptyReport.overallAr.includes('لا توجد قياسات'), 'empty report is honest about missing evidence');

console.log(`R4 SYSTEMS TESTS PASSED: ${passed} assertions`);
