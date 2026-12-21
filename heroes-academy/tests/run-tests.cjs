const assert = require('assert');
let passed = 0;
function eq(actual, expected, msg) { assert.strictEqual(actual, expected, msg); passed++; }
function ok(cond, msg) { assert.ok(cond, msg); passed++; }
function deepEq(actual, expected, msg) { assert.deepStrictEqual(actual, expected, msg); passed++; }

const mastery = require('/tmp/ha-test/mastery.js');
const { updateMastery, isMastered, nextReviewDays, levelForXp, XP, emptyEvidence, applyAttempt, applyIndependentTest, getMasteryState, meetsTempMastery } = mastery;
const { makeChoices } = require('/tmp/ha-test/quiz.js');
const { getHint, rewardFactorForHints, MAX_HINT_BEFORE_REVEAL } = require('/tmp/ha-test/hints.js');
const { createLessonProgress, canAdvance, advanceLesson, recordStageResult, lessonComplete, currentStage } = require('/tmp/ha-test/lessonFlow.js');
const { evaluatePlacement } = require('/tmp/ha-test/placement.js');
const { generateMathExercise, verifyMathExercise, classifyMathError, MATH_SKILLS } = require('/tmp/ha-test/mathGen.js');
const { splitSyllables, checkDictation, analyzeReadingAttempt } = require('/tmp/ha-test/arabic.js');
const { diagnoseSkill, lessonRouteForSkill } = require('/tmp/ha-test/diagnostics.js');
const { sha256Hex } = require('/tmp/ha-test/sha256.js');
const { serializeBackup, parseBackup, canonicalStringify } = require('/tmp/ha-test/backup.js');
const { migrateMasteryV1toV2, migrateMasteryRecord, isLegacyRecord } = require('/tmp/ha-test/migrate.js');
const { computeReward, ACHIEVEMENTS, ACHIEVEMENTS_V2, SHOP_ITEMS } = require('/tmp/ha-test/rewards.js');

// ---- legacy mastery API (must keep working) ----
let m = { score: 0, streak: 0, attempts: 0, sessions: 2 };
for (let i = 0; i < 8; i++) m = updateMastery(m, i !== 3);
eq(m.attempts, 8);
ok(Math.abs(m.score - 0.875) < 1e-9, 'score 87.5%');
eq(isMastered(m), true, 'mastered after 8 attempts 2 sessions 87.5%');
let m1 = { score: 0, streak: 0, attempts: 0, sessions: 1 };
for (let i = 0; i < 8; i++) m1 = updateMastery(m1, true);
eq(isMastered(m1), false, 'one session is not mastery');
eq(nextReviewDays(m, false), 1, 'wrong answer reviews tomorrow');
eq(levelForXp(0), 'مبتدئ');
eq(levelForXp(1000), 'أسطورة الأكاديمية');
eq(XP.lesson, 10);
const pool = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id }));
const choices = makeChoices(pool[0], pool, 4, 3);
eq(choices.length, 4);
eq(choices.filter((c) => c.id === 'a').length, 1);

// ---- mastery v2 states & retention ladder ----
const D = (s) => new Date(s);
let ev = emptyEvidence();
eq(getMasteryState(ev), 'not-started');
for (let i = 0; i < 4; i++) ev = applyAttempt(ev, { correct: true, now: D('2026-01-01T10:00:00Z') });
eq(getMasteryState(ev, D('2026-01-01T12:00:00Z')), 'learning', '4 attempts one day = learning');
for (let i = 0; i < 4; i++) ev = applyAttempt(ev, { correct: true, now: D('2026-01-02T10:00:00Z') });
eq(ev.independentAttempts, 8);
eq(ev.sessions, 2);
ok(meetsTempMastery(ev), 'temp criteria met');
eq(getMasteryState(ev, D('2026-01-02T12:00:00Z')), 'temp-mastered');
eq(ev.retention.nextDueAt, '2026-01-03T10:00:00.000Z', 'first retention check +1d');
eq(getMasteryState(ev, D('2026-01-03T11:00:00Z')), 'needs-review', 'overdue retention = needs-review');
ev = applyAttempt(ev, { correct: true, now: D('2026-01-03T11:00:00Z') });
eq(ev.retention.stage, 1, 'passing due check advances to stage 1');
eq(ev.retention.nextDueAt, '2026-01-10T11:00:00.000Z', 'stage 1 check +7d');
eq(getMasteryState(ev, D('2026-01-05T10:00:00Z')), 'temp-mastered', 'stage 1 is not stable yet');
ev = applyAttempt(ev, { correct: true, now: D('2026-01-10T12:00:00Z') });
eq(ev.retention.stage, 2, 'second pass advances to stage 2');
eq(ev.retention.nextDueAt, '2026-02-09T12:00:00.000Z', 'stage 2 check +30d');
eq(getMasteryState(ev, D('2026-01-15T10:00:00Z')), 'stable-mastered', 'stage>=2 passed >=7d after temp = stable');
// retention failure resets the ladder
let evFail = emptyEvidence();
for (let i = 0; i < 4; i++) evFail = applyAttempt(evFail, { correct: true, now: D('2026-01-01T10:00:00Z') });
for (let i = 0; i < 4; i++) evFail = applyAttempt(evFail, { correct: true, now: D('2026-01-02T10:00:00Z') });
evFail = applyAttempt(evFail, { correct: true, now: D('2026-01-03T11:00:00Z') }); // stage 1
evFail = applyAttempt(evFail, { correct: false, now: D('2026-01-10T12:00:00Z') }); // fail due check
eq(evFail.retention.stage, 0, 'failed retention resets stage to 0');
eq(evFail.retention.nextDueAt, '2026-01-11T12:00:00.000Z', 'after failure next check +1d');
eq(getMasteryState(evFail, D('2026-01-12T10:00:00Z')), 'needs-review', 'overdue after failure');
// hinted attempts never build independent mastery
let evHint = emptyEvidence();
for (let i = 0; i < 4; i++) evHint = applyAttempt(evHint, { correct: true, hintLevel: 2, now: D('2026-01-01T10:00:00Z') });
for (let i = 0; i < 4; i++) evHint = applyAttempt(evHint, { correct: true, hintLevel: 2, now: D('2026-01-02T10:00:00Z') });
eq(evHint.independentAttempts, 0);
eq(evHint.hintedCorrect, 8);
eq(evHint.hintsUsed, 8);
eq(evHint.maxHintLevel, 2);
eq(getMasteryState(evHint, D('2026-01-02T12:00:00Z')), 'learning', 'hinted success is not mastery');
// recent accuracy drop -> needs-review
let evDrop = emptyEvidence();
for (let i = 0; i < 5; i++) evDrop = applyAttempt(evDrop, { correct: i === 0, now: D('2026-01-01T10:00:00Z') });
eq(getMasteryState(evDrop, D('2026-01-01T12:00:00Z')), 'needs-review', 'recent accuracy <60% over >=5 attempts');
// independent test recording
let evTest = applyIndependentTest(emptyEvidence(), 9, 10, D('2026-01-01T10:00:00Z'));
eq(evTest.independentAttempts, 10);
eq(evTest.lastIndependentTest.score, 9);
eq(evTest.lastIndependentTest.total, 10);
// error types counted
let evErr = applyAttempt(emptyEvidence(), { correct: false, errorType: 'carry-borrow', now: D('2026-01-01T10:00:00Z') });
eq(evErr.errorCounts['carry-borrow'], 1);

// ---- hint ladder ----
for (let lvl = 1; lvl <= MAX_HINT_BEFORE_REVEAL; lvl++) eq(getHint(lvl, { skillId: 'x' }).revealAnswer, false, `level ${lvl} must not reveal`);
const reveal = getHint(5, { skillId: 'x', correctAnswer: 'ب' });
eq(reveal.revealAnswer, true, 'level 5 reveals');
ok(reveal.text.includes('ب'), 'reveal text contains the answer');
eq(getHint(3, { skillId: 'x', similarExample: 'مثال مشابه' }).text, 'مثال مشابه');
ok(getHint(1, { skillId: 'x' }).text.length > 0, 'fallback hint text exists');
eq(rewardFactorForHints(0, true), 1);
eq(rewardFactorForHints(0, false), 0.6);
eq(rewardFactorForHints(1, true), 0.85);
eq(rewardFactorForHints(4, true), 0.3);

// ---- lesson flow gating ----
let lp = createLessonProgress();
eq(currentStage(lp), 'concept');
eq(canAdvance(lp), true, 'concept always advances');
lp = advanceLesson(lp);
eq(currentStage(lp), 'example');
lp = advanceLesson(lp);
eq(currentStage(lp), 'guided');
eq(canAdvance(lp), false, 'guided needs attempts');
lp = recordStageResult(recordStageResult(recordStageResult(lp, true), true), false);
eq(canAdvance(lp), true, 'guided 2/3 >= 60% advances');
lp = advanceLesson(lp);
eq(currentStage(lp), 'semi');
lp = recordStageResult(recordStageResult(recordStageResult(lp, true), true), true);
lp = advanceLesson(lp);
eq(currentStage(lp), 'independent');
lp = recordStageResult(recordStageResult(recordStageResult(recordStageResult(lp, true), true), true), false);
eq(canAdvance(lp), false, 'independent 3/4 = 75% does not advance');
lp = recordStageResult(lp, true);
eq(canAdvance(lp), true, 'independent 4/5 = 80% advances');
lp = advanceLesson(lp);
eq(currentStage(lp), 'test');
eq(lessonComplete(lp), false);
lp = recordStageResult(recordStageResult(recordStageResult(recordStageResult(lp, true), true), true), true);
eq(lessonComplete(lp), true, 'test 4/4 completes the lesson');
lp = advanceLesson(advanceLesson(lp));
eq(currentStage(lp), 'done');
eq(canAdvance(lp), false);

// ---- placement ----
const placement = evaluatePlacement('math', [
  { skillId: 's1', correct: true }, { skillId: 's1', correct: true }, { skillId: 's1', correct: true }, { skillId: 's1', correct: false },
  { skillId: 's2', correct: true }, { skillId: 's2', correct: true }, { skillId: 's2', correct: false }, { skillId: 's2', correct: false },
  { skillId: 's3', correct: true }, { skillId: 's3', correct: true }, { skillId: 's3', correct: true }, { skillId: 's3', correct: true },
], ['s1', 's2', 's3']);
deepEq(placement.masteredSkillIds, ['s1', 's3']);
eq(placement.startSkillId, 's2', 'starts at first unpassed skill');
const allPassed = evaluatePlacement('arabic', [
  { skillId: 's1', correct: true }, { skillId: 's1', correct: true }, { skillId: 's1', correct: true },
], ['s1']);
eq(allPassed.startSkillId, null);
const tooFew = evaluatePlacement('english', [{ skillId: 's1', correct: true }, { skillId: 's1', correct: true }], ['s1']);
eq(tooFew.perSkill[0].passed, false, 'fewer than 3 answers cannot pass');
eq(tooFew.startSkillId, 's1');

// ---- math generator: every skill x difficulty x seeds 1..50 ----
let mathCases = 0;
for (const skill of MATH_SKILLS) {
  for (const diff of [1, 2, 3]) {
    for (let seed = 1; seed <= 50; seed++) {
      const ex = generateMathExercise(skill, diff, seed);
      ok(verifyMathExercise(ex), `verify ${skill} d${diff} seed ${seed}: ${ex.prompt} ans=${ex.answer} opts=${ex.options}`);
      eq(ex.options.length, 4);
      eq(new Set(ex.options).size, 4, 'options unique');
      ok(ex.options.includes(ex.answer), 'answer in options');
      ok(Number.isInteger(ex.answer) && ex.answer >= 0, 'answer is a non-negative integer');
      mathCases++;
    }
  }
}
// word problems must not name the operation in the prompt
for (let seed = 1; seed <= 30; seed++) {
  const ex = generateMathExercise('word-problems', 2, seed);
  ok(!/اجمع|اطرح|اضرب|اقسم|جمع|طرح|ضرب|قسمة/.test(ex.prompt), `word prompt names no operation: ${ex.prompt}`);
  eq(ex.steps.length, 4, 'word problems carry the 4-step scaffold');
}
// error classification (handcrafted exercises)
const subEx = { id: 't', skill: 'subtraction', type: 'subtract', prompt: '52 - 28', answer: 24, options: [24, 80, 34, 42], stage: 'pictorial', meta: { a: 52, b: 28, op: '-' } };
eq(classifyMathError(subEx, 80), 'operation-confusion', 'a+b instead of a-b');
eq(classifyMathError(subEx, 34), 'carry-borrow', 'answer+10 borrow slip');
eq(classifyMathError(subEx, 36), 'carry-borrow', 'per-digit subtraction without borrow');
eq(classifyMathError(subEx, 42), 'place-value', 'digit swap');
const addEx = { id: 't', skill: 'addition', type: 'add', prompt: '47 + 38', answer: 85, options: [85, 75, 9, 58], stage: 'pictorial', meta: { a: 47, b: 38, op: '+' } };
eq(classifyMathError(addEx, 75), 'carry-borrow', 'forgot the carried ten');
eq(classifyMathError(addEx, 9), 'operation-confusion', 'a-b instead of a+b');
eq(classifyMathError(addEx, 58), 'place-value', 'digit swap in addition');
const mulEx = { id: 't', skill: 'multiplication', type: 'multiply', prompt: '6 × 7', answer: 42, options: [42, 48, 13, 36], stage: 'pictorial', meta: { a: 6, b: 7, op: '*' } };
eq(classifyMathError(mulEx, 48), 'tables', 'neighboring table fact');
eq(classifyMathError(mulEx, 13), 'operation-confusion', 'a+b instead of a×b');
const wordEx = { id: 't', skill: 'word-problems', type: 'word-sub', prompt: '...', answer: 7, options: [7, 17, 8, 5], stage: 'pictorial', meta: { a: 12, b: 5, op: '-' } };
eq(classifyMathError(wordEx, 17), 'word-problem', 'wrong operation in a word problem');
eq(classifyMathError(wordEx, 8), 'counting', 'off by one in a word problem');
const countEx = { id: 't', skill: 'numbers-0-20', type: 'count', prompt: '...', answer: 7, options: [7, 8, 12, 5], stage: 'concrete', meta: { a: 7, op: 'count' } };
eq(classifyMathError(countEx, 8), 'counting');
eq(classifyMathError(countEx, 12), 'number-sense');
eq(classifyMathError(countEx, 7), 'unknown', 'correct choice is not an error');

// ---- Arabic engine ----
deepEq(splitSyllables('كِتَاب'), ['كِ', 'تَاب']);
deepEq(splitSyllables('مَدْرَسَة'), ['مَدْ', 'رَ', 'سَة']);
deepEq(splitSyllables('بَابٌ'), ['بَا', 'بٌ']);
deepEq(splitSyllables('مُدَرِّس'), ['مُ', 'دَرْ', 'رِس']);
deepEq(splitSyllables('شَمْس'), ['شَمْس']);
deepEq(splitSyllables('قَمَر'), ['قَ', 'مَر']);
eq(checkDictation('كتاب', 'كتاب').correct, true);
eq(checkDictation('كِتَاب', 'كتاب').correct, true, 'diacritics ignored');
const omission = checkDictation('كتاب', 'كتب');
eq(omission.correct, false);
eq(omission.errors[0].type, 'omission');
eq(omission.errors[0].expected, 'ا');
const addition = checkDictation('كتاب', 'كتااب');
eq(addition.errors[0].type, 'addition');
eq(addition.errors[0].got, 'ا');
const substitution = checkDictation('قلم', 'كلم');
eq(substitution.errors[0].type, 'substitution');
eq(substitution.errors[0].expected, 'ق');
eq(substitution.errors[0].got, 'ك');
const order = checkDictation('كتاب', 'كتبا');
eq(order.errors[0].type, 'order', 'adjacent swap is an order error');
eq(checkDictation('كتاب', 'كتب').corrected, 'كتاب');
eq(analyzeReadingAttempt('باب', 'تاب'), 'similar-shape');
eq(analyzeReadingAttempt('سيف', 'صيف'), 'similar-sound');
eq(analyzeReadingAttempt('باب', 'ماب'), 'other');
eq(analyzeReadingAttempt('باب', 'باب'), 'other');

// ---- diagnostics ----
const soundEv = { ...emptyEvidence(), attempts: 6, correct: 3, independentAttempts: 6, independentCorrect: 3, sessions: 2, lastDay: '2026-01-02', history: [{ day: '2026-01-02', attempts: 6, correct: 3 }], errorCounts: { sound: 3 } };
ok(diagnoseSkill('arabic-letters', soundEv).some((d) => d.code === 'letter-not-sound'), 'sound errors -> letter-not-sound');
let memEv = emptyEvidence();
for (let i = 0; i < 6; i++) memEv = applyAttempt(memEv, { correct: true, hintLevel: 1, now: D('2026-01-01T10:00:00Z') });
for (let i = 0; i < 6; i++) memEv = applyAttempt(memEv, { correct: i < 2, now: D('2026-01-02T10:00:00Z') });
ok(diagnoseSkill('reading', memEv).some((d) => d.code === 'memorized-only'), 'hinted success + independent struggle -> memorized-only');
const borrowEv = { ...emptyEvidence(), attempts: 8, correct: 4, independentAttempts: 8, independentCorrect: 4, sessions: 2, history: [{ day: '2026-01-02', attempts: 8, correct: 4 }], errorCounts: { 'carry-borrow': 3 } };
const borrowDiag = diagnoseSkill('subtraction', borrowEv).find((d) => d.code === 'borrow-carry');
ok(borrowDiag, 'carry-borrow errors -> borrow-carry');
eq(borrowDiag.recommendation.prerequisiteSkillId, 'place-value');
eq(borrowDiag.recommendation.lessonRoute, '/math');
const fallbackEv = { ...emptyEvidence(), attempts: 3, correct: 2, independentAttempts: 3, independentCorrect: 2, sessions: 1, history: [{ day: '2026-01-01', attempts: 3, correct: 2 }] };
deepEq(diagnoseSkill('addition', fallbackEv).map((d) => d.code), ['needs-practice']);
eq(diagnoseSkill('addition', emptyEvidence())[0].code, 'not-started');
eq(lessonRouteForSkill('word-problems'), '/math');
eq(lessonRouteForSkill('arabic-letters'), '/arabic');
eq(lessonRouteForSkill('en-letters'), '/english');
for (const d of [...diagnoseSkill('arabic-letters', soundEv), ...diagnoseSkill('subtraction', borrowEv), ...diagnoseSkill('reading', memEv), ...diagnoseSkill('addition', fallbackEv)]) {
  const text = `${d.messageAr} ${d.recommendation.causeAr} ${d.recommendation.homeActivityAr}`;
  ok(!text.includes('فاشل') && !text.includes('ضعيف'), `gentle wording in ${d.code}`);
  ok(d.recommendation.durationMin > 0 && d.recommendation.homeActivityAr.length > 0, `complete recommendation in ${d.code}`);
}

// ---- sha256 ----
eq(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
eq(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
eq(sha256Hex('بطل'), sha256Hex('بطل'), 'deterministic for Arabic input');
eq(sha256Hex('بطل').length, 64);

// ---- backup round-trip ----
const backupData = {
  profile: { name: 'بطل', age: '9', grade: '4', avatar: '🦸' },
  rewards: { xp: 120, coins: 12, stars: 3 },
  mastery: { addition: { attempts: 10, correct: 9 } },
  settings: { textScale: 1.2, reduceMotion: false, soundOn: true },
  placements: { arabic: 'arabic-letters', math: null, english: null },
};
const backupJson = serializeBackup(backupData, '2026-01-01T00:00:00.000Z');
const parsedBackup = parseBackup(backupJson);
eq(parsedBackup.ok, true, 'valid backup parses');
eq(canonicalStringify(parsedBackup.data), canonicalStringify(backupData), 'round-trip preserves data');
eq(parseBackup(backupJson.replace('"xp": 120', '"xp": 121')).ok, false, 'tampered data rejected');
eq(parseBackup(backupJson.replace('heroes-academy', 'other-app')).ok, false, 'wrong app rejected');
eq(parseBackup('{not json').ok, false, 'invalid JSON rejected');
eq(parseBackup(backupJson.replace('"version": 3', '"version": 99')).ok, false, 'unsupported version rejected');

// ---- migration v1 -> v2 ----
const legacyMastered = { attempts: 10, correct: 9, streak: 3, lastDay: '2026-01-05', sessions: 3, nextReview: '2026-01-19' };
ok(isLegacyRecord(legacyMastered));
const migrated = migrateMasteryV1toV2(legacyMastered);
eq(migrated.attempts, 10, 'no data loss: attempts');
eq(migrated.correct, 9, 'no data loss: correct');
eq(migrated.streak, 3, 'no data loss: streak');
eq(migrated.sessions, 3, 'no data loss: sessions');
eq(migrated.lastDay, '2026-01-05', 'no data loss: lastDay');
eq(migrated.nextReview, '2026-01-19', 'no data loss: nextReview');
eq(getMasteryState(migrated, D('2026-01-06T10:00:00Z')), 'temp-mastered', 'v1-mastered becomes temp-mastered');
ok(migrated.retention.nextDueAt.startsWith('2026-01-19'), 'retention check at old review date');
const legacyLearning = migrateMasteryV1toV2({ attempts: 3, correct: 1, streak: 0, lastDay: '2026-01-05', sessions: 1, nextReview: '2026-01-06' });
eq(legacyLearning.retention.nextDueAt, null);
eq(getMasteryState(legacyLearning, D('2026-01-05T12:00:00Z')), 'learning');
eq(migrateMasteryRecord(migrated).attempts, 10, 'v2 record passes through migration');
eq(migrateMasteryRecord(null).attempts, 0, 'garbage becomes empty evidence');

// ---- rewards ----
// Round 2 fairness: rewards split into participation XP (floor 50% of
// base, never reduced by hints) + mastery XP (hint-scaled, bonus-bearing).
deepEq(computeReward({ base: 20, independent: true, hintLevel: 0 }), { xp: 20, coins: 2, stars: 1, participationXp: 10, masteryXp: 10 });
deepEq(computeReward({ base: 20, independent: true, hintLevel: 4 }), { xp: 13, coins: 1, stars: 0, participationXp: 10, masteryXp: 3 });
eq(computeReward({ base: 20, independent: true, hintLevel: 0, retentionPass: true }).xp, 25, '+50% retention on mastery XP');
eq(computeReward({ base: 20, independent: true, hintLevel: 0, retentionPass: true, improvedWeak: true }).xp, 29, '+25% weak improvement stacks on mastery XP');
eq(computeReward({ base: 10, independent: true, hintLevel: 0 }).stars, 0, 'no star for small tasks');
ok(ACHIEVEMENTS.length >= 6 && SHOP_ITEMS.length >= 5, 'legacy reward exports intact');
const zeroStats = { xp: 0, masteredCount: 0, stableCount: 0, lettersMastered: 0, unseenWordsRead: 0, storiesUnderstood: 0, additionMastered: false, tablesMastered: 0, reviewsCompleted: 0, weakImproved: 0 };
ok(ACHIEVEMENTS_V2.every((a) => !a.test(zeroStats)), 'no v2 achievement at zero stats');
const maxStats = { xp: 500, masteredCount: 20, stableCount: 6, lettersMastered: 28, unseenWordsRead: 30, storiesUnderstood: 6, additionMastered: true, tablesMastered: 4, reviewsCompleted: 9, weakImproved: 2 };
ok(ACHIEVEMENTS_V2.every((a) => a.test(maxStats)), 'all v2 achievements reachable');
ok(ACHIEVEMENTS_V2.length >= 10, 'at least 10 goal achievements');

// ===========================================================================
// ROUND2 LEARNING: fluency, deep math, English completion
// ===========================================================================
const { computeFluency, makeFluencyRecord, summarizeFluency, fluencyMasteryGate, buildUnseenDecodeSet, isDecodableFromTaught, scheduleDelayedReading, isDelayedDue } = require('/tmp/ha-test/fluency.js');
const { MATH_COVERAGE, generateDeepMathExercise, verifyDeepMathExercise, classifyDeepMathError, prerequisiteForError, deepMasteryEvidence } = require('/tmp/ha-test/mathDeep.js');
const { computeEnglishFluency, checkSentenceBuild, sentenceBuildFeedback, checkIndependentSentence } = require('/tmp/ha-test/englishFluency.js');
const fs2 = require('fs');
const readContent = (n) => JSON.parse(fs2.readFileSync(`src/content/${n}`, 'utf8'));

// ---- fluency math ----
const baseObs = { language: 'arabic', level: 1, textId: 'af-l1-1', totalWords: 40, correctWords: 36, errors: { omission: 1, substitution: 1, misread: 2, selfCorrected: 1 }, seconds: 60, comprehensionCorrect: 3, comprehensionTotal: 3, mode: 'independent', observedBy: 'parent' };
const fr = computeFluency(baseObs);
eq(fr.valid, true, 'consistent observation is valid');
eq(fr.wcpm, 36, 'WCPM = correct words per minute');
ok(Math.abs(fr.accuracy - 0.9) < 1e-9, 'accuracy separate from speed');
eq(fr.comprehension, 1, 'comprehension separate');
eq(fr.method, 'human-observed', 'never labeled automated');
eq(computeFluency({ ...baseObs, seconds: 120 }).wcpm, 18, 'WCPM halves when time doubles');
eq(computeFluency({ ...baseObs, seconds: 0 }).valid, false, 'zero seconds invalid');
eq(computeFluency({ ...baseObs, correctWords: 41 }).valid, false, 'correct > total invalid');
// omitted/substituted/misread words can never count as correct
eq(computeFluency({ ...baseObs, correctWords: 40 }).valid, false, 'omitted/wrong words counted correct = invalid');
eq(computeFluency({ ...baseObs, correctWords: 37 }).valid, false, 'correct exceeds total-omissions-substitutions-misread');
eq(computeFluency({ ...baseObs, errors: { omission: 0, substitution: 0, misread: 0, selfCorrected: 4 }, correctWords: 40 }).valid, true, 'self-corrections may count as correct');
eq(computeFluency({ ...baseObs, comprehensionCorrect: 4 }).valid, false, 'comprehension overflow invalid');
eq(computeFluency({ ...baseObs, errors: { omission: -1, substitution: 0, misread: 0, selfCorrected: 0 } }).valid, false, 'negative errors invalid');

// ---- fluency summary + mastery gate ----
const rec = (at, correct, secs, comp, mode = 'independent') => makeFluencyRecord({ ...baseObs, correctWords: correct, seconds: secs, comprehensionCorrect: comp, at, mode, errors: { omission: 0, substitution: 0, misread: 40 - correct, selfCorrected: 0 } });
const hist = [rec('2026-01-01T10:00:00Z', 30, 60, 2), rec('2026-01-03T10:00:00Z', 34, 60, 3), rec('2026-01-05T10:00:00Z', 38, 60, 3), rec('2026-01-07T10:00:00Z', 39, 60, 3)];
const summ = summarizeFluency(hist);
eq(summ.length, 1, 'one language+level summary');
eq(summ[0].count, 4);
eq(summ[0].latest.result.wcpm, 39, 'latest is most recent');
eq(summ[0].best.result.wcpm, 39, 'best is fastest valid');
eq(summ[0].trend, 'improving', 'last half faster than first half');
eq(summarizeFluency([...hist].reverse())[0].trend, 'improving', 'trend independent of input order');
eq(summarizeFluency([rec('2026-01-01T10:00:00Z', 39, 60, 3), rec('2026-01-02T10:00:00Z', 30, 60, 3)])[0].trend, 'declining');
eq(summarizeFluency([rec('2026-01-01T10:00:00Z', 38, 60, 3, 'listening')]).length, 0, 'listening excluded from reading summary');
// mastery gate: speed alone never masters
eq(fluencyMasteryGate([rec('2026-01-01T10:00:00Z', 40, 20, 1), rec('2026-01-02T10:00:00Z', 40, 20, 1)]).mastered, false, 'fast but weak comprehension is not mastery');
eq(fluencyMasteryGate([rec('2026-01-01T10:00:00Z', 38, 60, 3)]).mastered, false, 'one day is not mastery');
eq(fluencyMasteryGate([rec('2026-01-01T10:00:00Z', 38, 60, 3), rec('2026-01-01T18:00:00Z', 39, 60, 3)]).mastered, false, 'same day twice is not mastery');
eq(fluencyMasteryGate([rec('2026-01-01T10:00:00Z', 38, 60, 3), rec('2026-01-03T10:00:00Z', 37, 60, 3)]).mastered, true, 'accuracy+comprehension on 2 days masters');
eq(fluencyMasteryGate([rec('2026-01-01T10:00:00Z', 38, 60, 3, 'assisted'), rec('2026-01-03T10:00:00Z', 38, 60, 3, 'assisted')]).mastered, false, 'assisted reading is not independent mastery');

// ---- unseen-word decoding ----
const taught = ['بَ', 'مَ', 'تَ', 'نُ', 'رِ', 'سَ'];
const known = ['باب', 'بيت', 'قلم', 'بَمَ'];
const unseenSet = buildUnseenDecodeSet(taught, known, 42, 12);
eq(unseenSet.length, 12, 'decode set size');
ok(unseenSet.every((u) => !known.includes(u.word)), 'unseen words absent from known words');
ok(unseenSet.every((u) => isDecodableFromTaught(u.syllables, taught)), 'only taught syllables used');
ok(unseenSet.every((u) => u.word === u.syllables.join('')), 'word equals its syllables');
eq(new Set(unseenSet.map((u) => u.word)).size, 12, 'decode words unique');
deepEq(buildUnseenDecodeSet(taught, known, 42, 12), unseenSet, 'decode generation is seeded/deterministic');
eq(isDecodableFromTaught(['بَ', 'خَ'], taught), false, 'untaught syllable rejected');

// ---- delayed reading scheduling ----
const sched = scheduleDelayedReading('arabic-reading', '2026-01-01T10:00:00.000Z');
eq(sched.due7d, '2026-01-08T10:00:00.000Z', '+7d due date');
eq(sched.due30d, '2026-01-31T10:00:00.000Z', '+30d due date');
eq(isDelayedDue({ skillId: 'x', stage: 7, dueAt: sched.due7d }, '2026-01-07T10:00:00Z'), false, 'not due before date');
eq(isDelayedDue({ skillId: 'x', stage: 7, dueAt: sched.due7d }, '2026-01-08T10:00:00Z'), true, 'due on date');
eq(isDelayedDue({ skillId: 'x', stage: 7, dueAt: sched.due7d, completedAt: '2026-01-08T12:00:00Z' }, '2026-01-09T10:00:00Z'), false, 'completed test is not due');

// ---- Arabic fluency content ----
const aflu = readContent('arabic-fluency.json');
const arabicWordSet = new Set(readContent('arabic-words.json').map((w) => w.word));
eq(aflu.levels.length, 3);
for (const lv of aflu.levels) {
  eq(lv.texts.length, 6, `fluency level ${lv.level} has 6 texts`);
  for (const t of lv.texts) {
    eq(t.unseen, true);
    eq(t.questions.length, 3, `${t.id} has 3 comprehension questions`);
    ok(t.wordCount > 0 && t.targetSounds.length >= 1, `${t.id} metadata present`);
    for (const nw of t.newWords) { ok(!arabicWordSet.has(nw), `${t.id} newWord ${nw} unseen`); }
    for (const q of t.questions) ok(q.options.includes(q.answer), `${q.id} answer in options`);
  }
}
const stories2 = readContent('stories.json');
for (const s of stories2.filter((x) => x.level <= 2)) {
  ok(s.sentencesDiacritized.every((sent) => sent.split(' ').every((w) => /[\u064b-\u0652\u0670]/.test(w))), `${s.id} beginner story fully diacritized`);
}

// ---- deep math: coverage matrix ----
const subIds = new Set(MATH_COVERAGE.map((s) => s.id));
for (const domain of ['numbers', 'place-value', 'addition', 'subtraction', 'multiplication', 'division', 'fractions', 'measurement', 'time', 'geometry', 'money']) {
  ok(MATH_COVERAGE.some((s) => s.domain === domain), `coverage includes ${domain}`);
}
for (const s of MATH_COVERAGE) {
  ok(s.exerciseTypes.length >= 1, `${s.id} has exercise types`);
  for (const p of s.prerequisites) ok(subIds.has(p), `${s.id} prerequisite ${p} exists`);
}
// prerequisite graph is acyclic
{
  const state = new Map();
  const visit = (id) => {
    if (state.get(id) === 'done') return true;
    if (state.get(id) === 'open') return false;
    state.set(id, 'open');
    const node = MATH_COVERAGE.find((s) => s.id === id);
    for (const p of node.prerequisites) if (!visit(p)) return false;
    state.set(id, 'done');
    return true;
  };
  ok(MATH_COVERAGE.every((s) => visit(s.id)), 'prerequisite chain is acyclic');
}

// ---- deep math: generation + verification across seeds/difficulties ----
let deepCases = 0;
for (const s of MATH_COVERAGE) {
  const typesSeen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    for (const diff of [1, 2, 3]) {
      const ex = generateDeepMathExercise(s.id, diff, seed);
      ok(verifyDeepMathExercise(ex), `deep verify ${s.id} seed=${seed} diff=${diff} type=${ex.type}`);
      eq(ex.subskillId, s.id);
      ok(ex.options.includes(ex.answer), 'answer present in options');
      eq(new Set(ex.options).size, ex.options.length, 'options unique');
      typesSeen.add(ex.type);
      deepCases++;
    }
  }
  ok(typesSeen.size >= 1, `${s.id} generates exercises`);
}
// every declared type is reachable somewhere in its subskills
for (const s of MATH_COVERAGE) {
  const seen = new Set();
  for (let seed = 1; seed <= 200 && seen.size < s.exerciseTypes.length; seed++) seen.add(generateDeepMathExercise(s.id, 2, seed).type);
  for (const t of s.exerciseTypes) ok(seen.has(t), `${s.id} can generate type ${t}`);
}
// boundaries: zero counting, carry, borrow, remainder 0
{
  let sawZero = false; let sawCarry = false; let sawBorrow = false; let sawRem0 = false; let sawRem = false;
  for (let seed = 1; seed <= 400; seed++) {
    const c = generateDeepMathExercise('numbers-count', 1, seed);
    if (c.meta.kind === 'count' && c.answer === 0) sawZero = true;
    const a = generateDeepMathExercise('addition-carry', 2, seed);
    if (a.meta.kind === 'add' && (a.meta.a % 10) + (a.meta.b % 10) >= 10) sawCarry = true;
    const b = generateDeepMathExercise('subtraction-borrow', 2, seed);
    if (b.meta.kind === 'sub' && (b.meta.a % 10) < (b.meta.b % 10)) sawBorrow = true;
    const d = generateDeepMathExercise('division-remainder', 2, seed);
    if (d.meta.kind === 'div-remainder' && d.answer === 0) sawRem0 = true;
    if (d.meta.kind === 'div-remainder' && d.answer > 0) sawRem = true;
  }
  ok(sawZero, 'zero-count boundary generated');
  ok(sawCarry, 'carry boundary generated');
  ok(sawBorrow, 'borrow boundary generated');
  ok(sawRem0 && sawRem, 'remainder zero and non-zero generated');
}

// ---- deep math: error classification separation ----
{
  const mk = (sub, kind, meta, answer, type = 'direct', extra = {}) => ({ id: 't', subskillId: sub, type, difficulty: 2, promptAr: '', answer, options: [answer], stepsAr: [], meta: { kind, ...meta }, ...extra });
  // arithmetic slip: correct setup, off by one
  eq(classifyDeepMathError(mk('addition-basic', 'add', { a: 7, b: 5 }, 12), 13), 'arithmetic', 'off-by-one = arithmetic');
  // operation choice: subtracted instead of adding
  eq(classifyDeepMathError(mk('addition-basic', 'add', { a: 7, b: 5 }, 12), 2), 'operation-choice', 'a-b for a+b = operation-choice');
  eq(classifyDeepMathError(mk('subtraction-basic', 'sub', { a: 9, b: 4 }, 5), 13), 'operation-choice', 'a+b for a-b = operation-choice');
  eq(classifyDeepMathError(mk('multiplication-tables', 'mul', { a: 3, b: 4 }, 12), 7), 'operation-choice', 'a+b for axb = operation-choice');
  // comprehension: quotient instead of remainder; stopped after step 1
  eq(classifyDeepMathError(mk('division-remainder', 'div-remainder', { n: 17, d: 5, q: 3 }, 2), 3), 'comprehension', 'quotient for remainder = comprehension');
  eq(classifyDeepMathError(mk('word-problems-deep', 'multi-step', { a: 5, b: 3, c: 2, mid: 8 }, 6, 'multi-step'), 8), 'comprehension', 'stopped after step 1 = comprehension');
  // place-value: no-carry, no-borrow, digit swap, tens/ones reversal
  eq(classifyDeepMathError(mk('addition-carry', 'add', { a: 27, b: 15 }, 42), 32), 'place-value', 'no-carry = place-value');
  eq(classifyDeepMathError(mk('subtraction-borrow', 'sub', { a: 52, b: 27 }, 25), 35), 'place-value', 'no-borrow = place-value');
  eq(classifyDeepMathError(mk('place-value-tens', 'place-value', { tens: 4, ones: 7 }, 47, 'representation-conversion'), 74), 'place-value', 'tens/ones reversal = place-value');
  eq(classifyDeepMathError(mk('place-value-hundreds', 'digit-value', { n: 345, place: 10 }, 40), 4), 'place-value', 'digit instead of value = place-value');
  // representation: miscounted picture / misread clock
  eq(classifyDeepMathError(mk('numbers-count', 'count', { n: 7 }, 7, 'representation-conversion'), 9), 'representation', 'miscount = representation');
  eq(classifyDeepMathError(mk('time-clock', 'clock-read', { hour: 5, half: 0 }, 5, 'time'), 12), 'representation', 'clock hand swap = representation');
  // choose-reason: right number, wrong reason = operation-choice
  const reasonEx = mk('addition-carry', 'choose-reason', { op: 'add', a: 4, b: 3 }, 7, 'choose-reason', { correctReason: 'لأننا نجمع كميتين معًا لنحصل على المجموع' });
  eq(classifyDeepMathError(reasonEx, 7, 'لأننا نأخذ جزءًا من الكمية فيقلّ الباقي'), 'operation-choice', 'wrong reason = operation-choice');
  // prerequisite routing
  eq(prerequisiteForError('addition-carry', 'place-value'), 'place-value-tens');
  eq(prerequisiteForError('multiplication-tables', 'operation-choice'), 'multiplication-meaning');
  ok(subIds.has(prerequisiteForError('division-remainder', 'comprehension')), 'prerequisite exists for comprehension');
}
// deep mastery evidence: varied types + transfer + delayed
{
  const one = deepMasteryEvidence([{ subskillId: 'addition-carry', type: 'direct', correct: true }, { subskillId: 'addition-carry', type: 'direct', correct: true }, { subskillId: 'addition-carry', type: 'direct', correct: true }]);
  eq(one.mastered, false, 'one similar set never masters');
  const varied = deepMasteryEvidence([
    { subskillId: 'addition-carry', type: 'direct', correct: true },
    { subskillId: 'addition-carry', type: 'multi-step', correct: true },
    { subskillId: 'addition-carry', type: 'transfer', correct: true },
  ]);
  eq(varied.mastered, false, 'no delayed success = not mastered');
  eq(varied.hasTransfer, true);
  const full = deepMasteryEvidence([
    { subskillId: 'addition-carry', type: 'direct', correct: true },
    { subskillId: 'addition-carry', type: 'multi-step', correct: true },
    { subskillId: 'addition-carry', type: 'transfer', correct: true },
    { subskillId: 'addition-carry', type: 'direct', correct: true, daysSinceFirstPass: 7 },
  ]);
  eq(full.mastered, true, '3 types + transfer + delayed masters');
  eq(full.distinctTypes, 3);
  const hinted = deepMasteryEvidence([
    { subskillId: 'addition-carry', type: 'direct', correct: true, independent: false },
    { subskillId: 'addition-carry', type: 'multi-step', correct: true, independent: false },
    { subskillId: 'addition-carry', type: 'transfer', correct: true, independent: false },
    { subskillId: 'addition-carry', type: 'direct', correct: true, independent: false, daysSinceFirstPass: 9 },
  ]);
  eq(hinted.mastered, false, 'non-independent attempts do not build deep mastery');
}

// ---- English completion ----
const eread = readContent('english-reading.json');
let ereadCount = 0; const ereadTypes = new Set();
for (const lv of eread.levels) {
  eq(lv.texts.length, 12, `english reading level ${lv.level} has 12 texts`);
  for (const t of lv.texts) {
    ereadCount++;
    eq(t.wordCount, t.sentences.join(' ').split(/\s+/).length, `${t.id} wordCount accurate`);
    ok(!!t.targetPhonics, `${t.id} targetPhonics present`);
    for (const q of t.questions) { ereadTypes.add(q.type); ok(q.options.includes(q.answer), `${q.id} answer in options`); }
  }
}
eq(ereadCount, 36, '36 English reading texts');
deepEq([...ereadTypes].sort(), ['inference', 'literal', 'sequence', 'vocab'], 'varied comprehension types');
const edial = readContent('english-dialogues.json');
eq(edial.dialogues.length, 18, '18 choose-the-reply dialogues');
ok(edial.listening.length >= 18, 'listening items present');
for (const d of edial.dialogues) ok(d.options.includes(d.answer), `${d.id} reply in options`);
for (const it of edial.listening) { ok(it.options.includes(it.answer) && it.audioText.length > 0, `${it.id} listening valid`); }
const eprod = readContent('english-production.json');
eq(eprod.sentenceBuilding.length, 18, '18 sentence-building items');
eq(eprod.writingPrompts.length, 12, '12 writing prompts');
for (const b of eprod.sentenceBuilding) {
  ok(checkSentenceBuild(b.words, b.target), `${b.id} solution builds target`);
  ok(!checkSentenceBuild(b.scrambled, b.target), `${b.id} scrambled order is not the solution`);
}
for (const ds of eprod.decodingSets) {
  const taughtSet = new Set(ds.taughtGraphemes);
  for (const w of ds.words) {
    eq(w.isSightWord, false, `${ds.id}/${w.word} is decodable, not sight`);
    ok(w.graphemes.every((g) => taughtSet.has(g)), `${ds.id}/${w.word} uses only taught graphemes`);
  }
}
ok(eprod.sightWords.every((w) => w.isSightWord === true), 'sight words flagged separate from decodable');
ok(eprod.reviewSets.length >= 3, 'cumulative review sets present');

// ---- English fluency + sentence builder ----
eq(computeEnglishFluency({ level: 1, textId: 'enread-l1-1', totalWords: 30, correctWords: 27, errors: { omission: 1, substitution: 1, misread: 1, selfCorrected: 0 }, seconds: 60, comprehensionCorrect: 3, comprehensionTotal: 3, mode: 'independent', observedBy: 'parent' }).wcpm, 27, 'English WCPM reuses fluency engine');
eq(checkSentenceBuild(['the', 'cat', 'is', 'black'], 'The cat is black.'), true, 'case/punctuation tolerant');
eq(checkSentenceBuild('The cat is black', 'The cat is black.'), true, 'string input accepted');
eq(checkSentenceBuild(['cat', 'The', 'is', 'black'], 'The cat is black.'), false, 'wrong order rejected');
eq(checkSentenceBuild(['The', 'cat', 'is'], 'The cat is black.'), false, 'missing word rejected');
deepEq(sentenceBuildFeedback(['The', 'dog', 'is', 'black'], 'The cat is black.').correctPositions, [true, false, true, true], 'per-position feedback');
eq(checkIndependentSentence('I read a book at school.', ['school', 'teacher', 'book', 'read', 'friends', 'happy', 'class'], ['i', 'a', 'at']).ok, true, 'independent sentence from word bank');
eq(checkIndependentSentence('I fly to the moon.', ['school', 'book', 'read'], ['i', 'to', 'the']).ok, false, 'words outside bank rejected');
eq(checkIndependentSentence('Book.', ['book'], []).ok, false, 'too-short sentence rejected');

console.log(`ROUND2 LEARNING OK — ${deepCases} deep math cases verified`);

// =====================================================================
// ROUND2 AUDIT — zero-start scenarios, game transfer, parent audit,
// motivation fairness (appended section; round-1 tests above unchanged
// except the reward-split expectations updated for the fairness change)
// =====================================================================
const placement2 = require('/tmp/ha-test/placement.js');
const { evaluatePlacementWithRetry, detectDistractionSignals, PLACEMENT_FAST_RESPONSE_MS } = placement2;
const scenarios = require('/tmp/ha-test/scenarios.js');
const { runScenario, runAllScenarios, buildScenarioEvidence, placementAnswersFor, nextLearningStep, prerequisitesMastered, SKILL_ORDERS, PLACEMENT_BANDS } = scenarios;
const pacing = require('/tmp/ha-test/sessionPacing.js');
const { normalizeSessionSettings, shouldSuggestBreak, minutesUntilBreak, breakDueAt, breakMessageAr, DEFAULT_SESSION_SETTINGS } = pacing;
const transfer = require('/tmp/ha-test/gameTransfer.js');
const { GAME_SKILLS, GAME_IDS, buildTransferTest, scoreTransfer, scoreTransferSet, scheduleGameDelayedTest, distractorBalanceCheck, antiFarmingCheck, simulateRandomClicking, gameContributionLog, GAME_MIN_INDEPENDENT_CORRECT } = transfer;
const parentAudit = require('/tmp/ha-test/parentAudit.js');
const { domainSummary, skillConfidence, plainErrorExplanation, explainedErrorTypes, weeklyPlan, applyPlanEdit, progressByDate, verifyPinRecord, makePinRecord, legacyHashPin, nextPinGuardState, PIN_MAX_FAILURES, PIN_LOCK_MS, AUDIT_SKILL_CATALOG } = parentAudit;
const rewards2 = require('/tmp/ha-test/rewards.js');
const { weeklySelfImprovement, weeklyRecordsFromEvidence, preserveRewardsAfterAbsence, newlyEarnedAchievements, repeatDiminishingFactor, weakSkillReturnBonus, PARTICIPATION_FLOOR_FACTOR } = rewards2;
const backup2 = require('/tmp/ha-test/backup.js');
const { restoreBackupData } = backup2;

// ---- 1) zero-start scenarios: all four profiles pass end to end ----
const scenarioResults = runAllScenarios();
eq(scenarioResults.length, 4, 'four zero-start scenarios');
for (const r of scenarioResults) {
  eq(r.checks.correctStart, true, `${r.profileId}: correct starting skill`);
  eq(r.checks.noJumps, true, `${r.profileId}: no learning jumps`);
  eq(r.checks.noDeadEnd, true, `${r.profileId}: no dead end`);
  eq(r.checks.retryOffered, true, `${r.profileId}: retry offered on distraction`);
  eq(r.checks.lessonCompletable, true, `${r.profileId}: first lesson completable`);
  eq(r.passed, true, `${r.profileId}: scenario passed`);
  for (const d of Object.values(r.domains)) {
    ok(d.startSkillId !== null, `${r.profileId}/${d.domain}: a next step exists`);
    ok(d.nextAfterLessonSkillId !== null, `${r.profileId}/${d.domain}: next step after first lesson`);
    eq(d.placement.outcome, 'placed', `${r.profileId}/${d.domain}: calm placement is placed`);
  }
}
eq(runScenario('no-letters').domains.arabic.startSkillId, 'ar-letter-names', 'no-letters starts at letter names');
eq(runScenario('some-letters-no-blend').domains.arabic.startSkillId, 'ar-blending', 'no-blend starts at blending');
eq(runScenario('counts-cant-add').domains.math.startSkillId, 'math-add-concrete', 'counts-cant-add starts at concrete addition');
eq(runScenario('english-letters-cant-read').domains.english.startSkillId, 'en-short-vowels', 'english letters starts at short vowels before CVC');
eq(runScenario('english-letters-cant-read').domains.english.placementStartSkillId, 'en-cvc', 'english placement band start is CVC');
// no-jump invariant checked directly against prerequisites
for (const r of scenarioResults) {
  const evMap = buildScenarioEvidence(r.profileId);
  ok(prerequisitesMastered(evMap, r.domains[r.focusDomain].startSkillId), `${r.profileId}: start prerequisites mastered`);
  eq(nextLearningStep(evMap, r.focusDomain), r.domains[r.focusDomain].startSkillId, `${r.profileId}: nextLearningStep agrees`);
}
// scenario evidence shapes
const blendEv = buildScenarioEvidence('some-letters-no-blend');
ok(blendEv['ar-blending'].errorCounts.blending >= 2, 'blending profile carries blending errors');
eq(blendEv['ar-letter-names'].independentAttempts, 8, 'known skill has 8 independent attempts');
const zeroEv = buildScenarioEvidence('no-letters');
eq(Object.keys(zeroEv).length, 0, 'no-letters profile starts with empty evidence');
eq(nextLearningStep(zeroEv, 'math'), 'math-counting', 'empty evidence starts math at counting');
// catalog mirrors: 48 skills across domains
eq(SKILL_ORDERS.arabic.length + SKILL_ORDERS.math.length + SKILL_ORDERS.english.length, 56, '56 catalog skills');
eq(AUDIT_SKILL_CATALOG.length, 56, 'audit catalog has 56 skills');

// ---- placement with retry: distraction vs consistent failure ----
const distractedAnswers = placementAnswersFor('some-letters-no-blend', 'arabic', { distracted: true });
const distractedResult = evaluatePlacementWithRetry('arabic', distractedAnswers, PLACEMENT_BANDS.arabic);
eq(distractedResult.outcome, 'retry-recommended', 'distraction pattern -> retry, not fail');
ok(distractedResult.retrySkillIds.includes('ar-blending'), 'blending is the retry skill');
ok(distractedResult.distractionSignals.length >= 1, 'distraction signal recorded');
const calmResult = evaluatePlacementWithRetry('arabic', placementAnswersFor('some-letters-no-blend', 'arabic'), PLACEMENT_BANDS.arabic);
eq(calmResult.outcome, 'placed', 'calm consistent answers -> placed');
eq(calmResult.startSkillId, 'ar-blending', 'calm start is blending');
eq(calmResult.perSkill.find((p) => p.skillId === 'ar-blending').evidence, 'failed', 'consistent fails = failed evidence');
// a single failure never infers unknown
const singleFail = evaluatePlacementWithRetry('math', [
  { skillId: 's1', correct: false, responseMs: 3000 },
  { skillId: 's1', correct: true, responseMs: 3000 },
  { skillId: 's2', correct: true, responseMs: 3000 },
], ['s1', 's2']);
eq(singleFail.perSkill.find((p) => p.skillId === 's1').evidence, 'insufficient', 'one fail is insufficient evidence, not unknown');
eq(singleFail.outcome, 'insufficient-evidence', 'thin evidence outcome');
// two consistent fails in the same band do count as failed
const twoFails = evaluatePlacementWithRetry('math', [
  { skillId: 's1', correct: false, responseMs: 3000 },
  { skillId: 's1', correct: false, responseMs: 3000 },
  { skillId: 's1', correct: true, responseMs: 3000 },
  { skillId: 's2', correct: true, responseMs: 3000 },
  { skillId: 's2', correct: true, responseMs: 3000 },
  { skillId: 's2', correct: true, responseMs: 3000 },
], ['s1', 's2']);
eq(twoFails.perSkill.find((p) => p.skillId === 's1').evidence, 'failed', 'two consistent fails = failed');
eq(twoFails.startSkillId, 's1', 'starts at the consistently failed skill');
// fast-wrong-after-correct signal in isolation
const signals = detectDistractionSignals([
  { skillId: 's1', correct: true, responseMs: 3000 },
  { skillId: 's1', correct: false, responseMs: 200 },
  { skillId: 's1', correct: true, responseMs: 3000 },
  { skillId: 's1', correct: false, responseMs: 150 },
]);
ok(signals.signals.includes('fast-wrong-after-correct'), 'fast wrongs after corrects detected');
ok(PLACEMENT_FAST_RESPONSE_MS === 800, 'fast threshold is 800ms');
// calm wrong answers are not distraction
const calmSignals = detectDistractionSignals([
  { skillId: 's1', correct: false, responseMs: 4000 },
  { skillId: 's1', correct: false, responseMs: 5000 },
  { skillId: 's1', correct: false, responseMs: 4500 },
]);
eq(calmSignals.signals.length, 0, 'slow consistent wrongs are not distraction');

// ---- session pacing ----
eq(DEFAULT_SESSION_SETTINGS.breakAfterMinutes, 12, 'default break after 12 minutes');
eq(normalizeSessionSettings({ breakAfterMinutes: 2 }).breakAfterMinutes, 5, 'break minutes clamp to 5');
eq(normalizeSessionSettings({ breakAfterMinutes: 99 }).breakAfterMinutes, 30, 'break minutes clamp to 30');
eq(normalizeSessionSettings(null).breakEnabled, true, 'breaks enabled by default');
eq(shouldSuggestBreak('2026-01-01T10:00:00Z', '2026-01-01T10:11:00Z', DEFAULT_SESSION_SETTINGS), false, 'no break at 11 minutes');
eq(shouldSuggestBreak('2026-01-01T10:00:00Z', '2026-01-01T10:12:00Z', DEFAULT_SESSION_SETTINGS), true, 'break suggested at 12 minutes');
eq(shouldSuggestBreak('2026-01-01T10:00:00Z', '2026-01-01T11:00:00Z', { breakAfterMinutes: 12, breakEnabled: false }), false, 'disabled breaks never suggest');
eq(minutesUntilBreak('2026-01-01T10:00:00Z', '2026-01-01T10:05:00Z', DEFAULT_SESSION_SETTINGS), 7, 'minutes until break');
eq(breakDueAt('2026-01-01T10:00:00Z', DEFAULT_SESSION_SETTINGS), '2026-01-01T10:12:00.000Z', 'break due timestamp');
ok(breakMessageAr().bodyAr.length > 10, 'break message has Arabic body');
eq(shouldSuggestBreak('not-a-date', '2026-01-01T10:00:00Z', DEFAULT_SESSION_SETTINGS), false, 'invalid start never suggests break');

// ---- 2) games transfer ----
eq(GAME_IDS.length, 8, 'eight games registered (R6 phonics-feed added)');
for (const gameId of GAME_IDS) {
  const binding = GAME_SKILLS[gameId];
  ok(binding.skillIds.length >= 1, `${gameId}: bound to measurable skills`);
  ok(binding.skillIds.includes(binding.transferSkillId), `${gameId}: transfer skill is a trained skill`);
  for (const seed of [1, 2, 3]) {
    const t = buildTransferTest(gameId, seed);
    eq(t.pre.length, 8, `${gameId} seed${seed}: pre set size`);
    eq(t.post.length, 8, `${gameId} seed${seed}: post set size`);
    eq(t.delayed.length, 8, `${gameId} seed${seed}: delayed set size`);
    const preKeys = new Set(t.pre.map((i) => i.itemKey));
    const postKeys = new Set(t.post.map((i) => i.itemKey));
    const delayedKeys = new Set(t.delayed.map((i) => i.itemKey));
    eq(preKeys.size, 8, `${gameId} seed${seed}: pre items unique`);
    ok(t.post.every((i) => !preKeys.has(i.itemKey)), `${gameId} seed${seed}: post items differ from pre`);
    ok(t.delayed.every((i) => !preKeys.has(i.itemKey) && !postKeys.has(i.itemKey)), `${gameId} seed${seed}: delayed items differ from both`);
    ok(t.pre.every((i) => i.skillId === t.skillId || binding.skillIds.includes(i.skillId)), `${gameId} seed${seed}: items measure bound skills`);
    for (const set of [t.pre, t.post, t.delayed]) {
      const balance = distractorBalanceCheck(set);
      eq(balance.ok, true, `${gameId} seed${seed} ${set[0].phase}: distractors balanced (${balance.issues.join(',')})`);
      ok(set.every((i) => i.options[i.correctIndex] === i.answer), `${gameId} seed${seed}: correctIndex points at answer`);
      ok(set.every((i) => new Set(i.options).size === i.options.length), `${gameId} seed${seed}: options unique`);
    }
    // deterministic per seed
    deepEq(buildTransferTest(gameId, seed).pre.map((i) => i.itemKey), t.pre.map((i) => i.itemKey), `${gameId} seed${seed}: deterministic`);
  }
}
// transfer scoring counts independent correct, not points
const lt = buildTransferTest('letter-hunter', 5);
const allRight = (set) => set.map((i) => i.answer);
const allWrong = (set) => set.map((i) => i.options.find((o) => o !== i.answer));
const preScore = scoreTransferSet(lt.pre, allWrong(lt.pre));
const postScore = scoreTransferSet(lt.post, allRight(lt.post));
const delayedScore = scoreTransferSet(lt.delayed, allRight(lt.delayed).map((a, i) => (i < 6 ? a : lt.delayed[i].options.find((o) => o !== a))));
const gain = scoreTransfer(preScore, postScore, delayedScore);
eq(gain.gain, 1, 'transfer gain from 0% to 100%');
eq(gain.independentGainCount, 8, 'gain counted in independent correct answers');
eq(gain.improved, true, 'improvement detected');
eq(gain.retained, true, 'delayed retention above pre');
const hintedScore = scoreTransferSet(lt.post, allRight(lt.post), lt.post.map(() => true));
eq(hintedScore.independentCorrect, 0, 'hinted answers are not independent');
eq(hintedScore.hintedCorrect, 8, 'hinted correct counted separately');
// delayed scheduling +7d
const schedAudit = scheduleGameDelayedTest('shop', '2026-01-01T10:00:00.000Z');
eq(schedAudit.dueAt, '2026-01-08T10:00:00.000Z', 'delayed test due +7 days');
eq(schedAudit.delayDays, 7, 'delay is 7 days');
// rigged sets fail balance
const rigged = lt.pre.map((i) => ({ ...i, options: [i.answer, ...i.options.filter((o) => o !== i.answer)], correctIndex: 0 }));
eq(distractorBalanceCheck(rigged).ok, false, 'answer-always-first set fails balance');
const dupOptions = lt.pre.map((i, idx) => (idx === 0 ? { ...i, options: [i.answer, i.answer, 'x', 'y'] } : i));
eq(distractorBalanceCheck(dupOptions).duplicateOptions, true, 'duplicate options detected');
const repeated = [...lt.pre, lt.pre[0]];
eq(distractorBalanceCheck(repeated).repeatedQuestions, true, 'repeated question detected');
// anti-farming: random clicking earns no mastery XP, genuine rounds do
const genuineRounds = GAME_IDS.map((gameId) => ({ gameId, independentCorrect: 6, attempts: 8 }));
const farm = antiFarmingCheck(genuineRounds);
eq(farm.ok, true, `anti-farming passes genuine rounds (${farm.issues.join(',')})`);
ok(farm.masteryRewardXp > 0, 'genuine rounds earn mastery XP');
eq(farm.randomClickMasteryXp, 0, 'random clicking earns zero mastery XP');
ok(farm.randomClickTotalXp < farm.genuineTotalXp, 'random clicking earns less than genuine play');
const clickSim = simulateRandomClicking(100, 4, 42);
ok(clickSim.independentCorrect < 40, 'random clicking stays near chance (25%)');
ok(clickSim.independentCorrect >= 10, 'random clicking simulation is realistic');
eq(GAME_MIN_INDEPENDENT_CORRECT, 3, 'mastery gate is 3 independent correct');
// reward claimed without evidence is flagged
const cheat = antiFarmingCheck([{ gameId: 'shop', independentCorrect: 0, attempts: 8, rewardXp: 100 }]);
eq(cheat.ok, false, 'reward without independent evidence flagged');
// contribution log aggregates learning, not play counts
const contrib = gameContributionLog([
  { gameId: 'letter-hunter', independentCorrect: 5, attempts: 8, preAccuracy: 0.25, postAccuracy: 0.75, delayedAccuracy: 0.625 },
  { gameId: 'letter-hunter', independentCorrect: 6, attempts: 8, preAccuracy: 0.5, postAccuracy: 0.75 },
  { gameId: 'shop', independentCorrect: 2, attempts: 8, preAccuracy: 0.5, postAccuracy: 0.5 },
]);
const lh = contrib.find((c) => c.gameId === 'letter-hunter');
eq(lh.rounds, 2, 'contribution counts rounds');
eq(lh.totalIndependentCorrect, 11, 'contribution sums independent correct');
ok(Math.abs(lh.independentGain - 0.375) < 1e-9, 'contribution gain averaged');
eq(lh.delayedRetention, 0.625, 'contribution delayed retention');
eq(contrib.find((c) => c.gameId === 'maze').rounds, 0, 'unplayed game has zero rounds');

// ---- 3) parent audit ----
const auditNow = D('2026-01-10T10:00:00Z');
const parentMastery = buildScenarioEvidence('some-letters-no-blend', auditNow);
const summary = domainSummary(parentMastery, D('2026-01-09T12:00:00Z'));
eq(summary.arabic.counts.mastered, 11, 'arabic mastered count from scenario');
const dueSummary = domainSummary(parentMastery, auditNow);
ok(dueSummary.arabic.needsReview.length >= 11, 'mastered skills move to needs-review when retention falls due');
ok(summary.arabic.learning.includes('ar-blending') || summary.arabic.needsReview.includes('ar-blending'), 'blending is learning or needs-review');
eq(summary.arabic.counts.total, 22, 'arabic catalog total');
eq(summary.math.counts.notStarted, 21, 'untouched math is not-started');
ok(summary.arabic.summaryAr.includes('العربية'), 'domain summary speaks Arabic');
// confidence: no percent on thin data
const thinEv = applyAttempt(emptyEvidence(), { correct: true, now: auditNow });
const thinConf = skillConfidence(thinEv);
eq(thinConf.showPercent, false, 'thin data hides percent');
eq(thinConf.percent, null, 'thin data percent is null');
eq(thinConf.level, 'insufficient', 'thin data level insufficient');
eq(thinConf.attempts, 1, 'confidence reports attempts');
ok(thinConf.sampleSizeAr.includes('1'), 'sample size shown in Arabic label');
let richEv = emptyEvidence();
for (let i = 0; i < 8; i++) richEv = applyAttempt(richEv, { correct: i !== 2, now: D('2026-01-08T10:00:00Z') });
for (let i = 0; i < 8; i++) richEv = applyAttempt(richEv, { correct: true, now: D('2026-01-09T10:00:00Z') });
const richConf = skillConfidence(richEv);
eq(richConf.showPercent, true, 'rich data shows percent');
eq(richConf.level, 'high', 'rich multi-day data is high confidence');
eq(richConf.percent, 94, 'percent is independent accuracy');
// boundary: 5 attempts but only 2 independent -> still hidden
let boundaryEv = emptyEvidence();
for (let i = 0; i < 3; i++) boundaryEv = applyAttempt(boundaryEv, { correct: true, hintLevel: 1, now: auditNow });
for (let i = 0; i < 2; i++) boundaryEv = applyAttempt(boundaryEv, { correct: true, now: auditNow });
eq(skillConfidence(boundaryEv).showPercent, false, 'independent<3 hides percent even with 5 attempts');
// every engine error type has a plain explanation
for (const t of ['number-sense', 'place-value', 'carry-borrow', 'tables', 'operation-confusion', 'word-problem', 'counting', 'unknown', 'sound', 'letter-sound', 'blending', 'blend', 'similar-shape', 'similar-sound', 'similar-letters', 'omission', 'addition', 'substitution', 'order', 'other']) {
  ok(plainErrorExplanation(t).length > 15, `plain explanation for ${t}`);
}
for (const t of ['en-letter-sound', 'en-blending', 'en-sight-word', 'en-vocab', 'en-spelling', 'en-listening', 'en-comprehension']) {
  ok(plainErrorExplanation(t).length > 15, `plain English-error explanation for ${t}`);
}
ok(explainedErrorTypes().length >= 25, 'at least 25 explained error types');
ok(plainErrorExplanation('some-new-error').length > 10, 'unknown error types get a gentle fallback');
// weekly plan: 7 editable entries derived from weak/due skills
const plan = weeklyPlan(parentMastery, auditNow);
eq(plan.length, 7, 'weekly plan has 7 entries');
ok(plan.every((e) => e.skillId && e.activityAr.length > 5 && e.reasonAr.length > 5), 'plan entries complete');
ok(plan.every((e) => e.minutes >= 3 && e.minutes <= 20), 'plan minutes within bounds');
ok(plan.some((e) => e.skillId === 'ar-blending'), 'plan targets the weak blending skill');
eq(plan[0].day, '2026-01-10', 'plan starts today');
eq(plan[6].day, '2026-01-16', 'plan covers 7 days');
const editedPlan = applyPlanEdit(plan, 0, { minutes: 99, activityAr: 'نشاط من اختيار ولي الأمر' });
eq(editedPlan[0].minutes, 20, 'plan edit clamps minutes');
eq(editedPlan[0].activityAr, 'نشاط من اختيار ولي الأمر', 'plan edit applies');
eq(plan[0].minutes === 99, false, 'plan edit does not mutate the original');
const emptyPlan = weeklyPlan({}, auditNow);
eq(emptyPlan.length, 7, 'plan exists even from zero');
ok(emptyPlan.some((e) => e.skillId === 'ar-letter-names'), 'zero-start plan begins at foundations');
// progress by date from attempt log and from aggregated evidence
const attemptLog = [
  { at: '2026-01-09T09:00:00.000Z', skillId: 'ar-blending', correct: true, independent: true },
  { at: '2026-01-09T09:05:00.000Z', skillId: 'ar-blending', correct: false, independent: true, errorType: 'blending' },
  { at: '2026-01-10T09:00:00.000Z', skillId: 'math-counting', correct: true, independent: false, hintLevel: 1 },
];
const byDate = progressByDate(attemptLog, 3, auditNow);
eq(byDate.length, 3, 'progressByDate returns requested span');
eq(byDate[2].day, '2026-01-10', 'last bucket is today');
eq(byDate[1].attempts, 2, 'log bucketed by day');
eq(byDate[1].independentCorrect, 1, 'independent correct bucketed');
eq(byDate[2].independentAttempts, 0, 'hinted attempt is not independent');
eq(byDate[0].attempts, 0, 'empty days zero-filled');
eq(byDate[0].accuracy, null, 'empty day accuracy is null, not 0%');
const byEvidence = progressByDate(parentMastery, 14, auditNow);
ok(byEvidence.reduce((s, d) => s + d.attempts, 0) > 0, 'evidence history buckets into trend');
// backup restore onto a second (fresh) profile + corrupt rejection
const profileA = {
  profile: { name: 'بطل', age: '9', grade: '4', avatar: '🦸' },
  rewards: { xp: 250, coins: 25, stars: 4 },
  mastery: { 'ar-blending': parentMastery['ar-blending'], 'ar-letter-names': parentMastery['ar-letter-names'] },
  settings: { textScale: 1.1, reduceMotion: false, soundOn: true },
  placements: { arabic: 'ar-blending', math: null, english: null },
  attemptLog,
  grantedAchievements: ['letters-set', 'letters-set', 'weak-improved'],
  sessionSettings: { breakAfterMinutes: 15, breakEnabled: true },
};
const exported = serializeBackup(profileA, '2026-01-10T10:00:00.000Z');
const parsedExport = parseBackup(exported);
eq(parsedExport.ok, true, 'second-profile backup parses');
const profileB = restoreBackupData(parsedExport.data);
eq(canonicalStringify(profileB.mastery), canonicalStringify(profileA.mastery), 'restored mastery equals profile A');
deepEq(profileB.rewards, profileA.rewards, 'restored rewards equal profile A');
deepEq(profileB.grantedAchievements, ['letters-set', 'weak-improved'], 'restored achievements deduplicated');
eq(profileB.attemptLog.length, 3, 'attempt log restored');
eq(profileB.placements.arabic, 'ar-blending', 'placement restored');
const corruptExport = exported.replace('"xp": 250', '"xp": 999');
eq(parseBackup(corruptExport).ok, false, 'corrupt backup rejected before restore');
eq(profileB.rewards.xp, 250, 'profile B unchanged by corrupt file');
// legacy round-1 backup (no round-2 fields) still restores
const legacyRestored = restoreBackupData(backupData);
eq(legacyRestored.attemptLog.length, 0, 'legacy backup restores with empty log');
eq(legacyRestored.mastery.addition.attempts, 10, 'legacy mastery migrated on restore');
// PIN: lockout timing + legacy upgrade
let guard = { failures: 0, lockedUntil: 0 };
const t0 = 1000000;
for (let i = 0; i < PIN_MAX_FAILURES - 1; i++) {
  const out = nextPinGuardState(guard, false, t0);
  guard = out.state;
  eq(out.locked, false, `failure ${i + 1} does not lock yet`);
}
const locking = nextPinGuardState(guard, false, t0);
eq(locking.locked, true, 'fifth failure locks');
eq(locking.retryAfterSec, PIN_LOCK_MS / 1000, 'lock lasts 60 seconds (director decision)');
const duringLock = nextPinGuardState(locking.state, true, t0 + 30000);
eq(duringLock.ok, false, 'correct PIN refused during lockout');
eq(duringLock.retryAfterSec, 30, 'retryAfter counts down');
const atBoundary = nextPinGuardState(locking.state, true, t0 + PIN_LOCK_MS);
eq(atBoundary.ok, true, 'PIN free once the 60s lockout has elapsed');
const afterLock = nextPinGuardState(locking.state, true, t0 + PIN_LOCK_MS + 1);
eq(afterLock.ok, true, 'PIN works after lockout expires');
eq(afterLock.state.failures, 0, 'success resets failures');
const v2Record = makePinRecord('1234', 'testsalt');
eq(verifyPinRecord(v2Record, '1234').ok, true, 'v2 PIN verifies');
eq(verifyPinRecord(v2Record, '9999').ok, false, 'wrong v2 PIN rejected');
eq(verifyPinRecord(v2Record, '1234').needsUpgrade, false, 'v2 needs no upgrade');
const legacyRecord = legacyHashPin('1234');
const legacyCheck = verifyPinRecord(legacyRecord, '1234');
eq(legacyCheck.ok, true, 'legacy PIN verifies');
eq(legacyCheck.needsUpgrade, true, 'legacy PIN flagged for upgrade');
eq(verifyPinRecord(makePinRecord('1234', 'newsalt'), '1234').ok, true, 'upgraded record verifies');
eq(verifyPinRecord(null, '1234').ok, false, 'no PIN stored -> not ok');

// ---- 4) motivation fairness ----
// hints never reduce below the participation floor
for (const base of [6, 10, 12, 20, 30]) {
  for (let hint = 0; hint <= 4; hint++) {
    const r = computeReward({ base, independent: hint === 0, hintLevel: hint });
    eq(r.participationXp, Math.round(base * PARTICIPATION_FLOOR_FACTOR), `base${base} hint${hint}: participation floor paid`);
    ok(r.xp >= r.participationXp, `base${base} hint${hint}: total >= participation floor`);
    eq(r.xp, r.participationXp + r.masteryXp, `base${base} hint${hint}: split sums to total`);
  }
}
eq(computeReward({ base: 20, independent: true, hintLevel: 0 }).stars, 1, 'star still gated on independence');
eq(computeReward({ base: 20, independent: false, hintLevel: 0 }).stars, 0, 'guided work earns no star');
// struggling-then-improving earns >= steady over the same mastery gain
let steadyXp = 0;
for (let i = 0; i < 10; i++) steadyXp += computeReward({ base: 10, independent: true, hintLevel: 0 }).xp;
let strugglingXp = 0;
for (let i = 0; i < 5; i++) strugglingXp += computeReward({ base: 10, independent: false, hintLevel: 2 }).xp;
for (let i = 0; i < 5; i++) strugglingXp += computeReward({ base: 10, independent: true, hintLevel: 0, improvedWeak: true, weakReturn: true }).xp;
ok(strugglingXp >= steadyXp, `struggling-then-improving (${strugglingXp}) >= steady (${steadyXp})`);
ok(weakSkillReturnBonus({ wasWeak: true, daysAway: 10, independentCorrect: true }) > weakSkillReturnBonus({ wasWeak: true, daysAway: 1 }), 'longer absence return earns more');
eq(weakSkillReturnBonus({ wasWeak: false, daysAway: 30 }), 0, 'no weak-return bonus for strong skills');
// absence never decays rewards
deepEq(preserveRewardsAfterAbsence({ xp: 500, coins: 40, stars: 7 }, 30), { xp: 500, coins: 40, stars: 7 }, '30-day absence keeps rewards');
deepEq(preserveRewardsAfterAbsence({ xp: 500, coins: 40, stars: 7 }, 365), { xp: 500, coins: 40, stars: 7 }, 'year absence keeps rewards');
// deterministic recomputation (reset/reload exploit)
deepEq(
  computeReward({ base: 12, independent: true, hintLevel: 1, sameDayRepeats: 2 }),
  computeReward({ base: 12, independent: true, hintLevel: 1, sameDayRepeats: 2 }),
  'recomputing rewards from same evidence is deterministic',
);
// repeat farming diminishes
eq(repeatDiminishingFactor(0), 1, 'first repeats full');
ok(repeatDiminishingFactor(3) < 1, 'diminishing after free repeats');
ok(repeatDiminishingFactor(10) < repeatDiminishingFactor(3), 'diminishing keeps shrinking');
const fresh = computeReward({ base: 20, independent: true, hintLevel: 0, sameDayRepeats: 0 });
const farmed = computeReward({ base: 20, independent: true, hintLevel: 0, sameDayRepeats: 5 });
ok(farmed.xp < fresh.xp, 'farming same item yields less XP');
eq(farmed.masteryXp, 0, 'repeated item stops earning mastery XP');
ok(farmed.participationXp < fresh.participationXp, 'participation XP diminished by repeats');
let farmTotal = 0;
for (let i = 0; i < 10; i++) farmTotal += computeReward({ base: 20, independent: true, hintLevel: 0, sameDayRepeats: i }).xp;
ok(farmTotal < 10 * fresh.xp, 'ten farms earn less than ten fresh rewards');
// achievement anti-farm: granted once, never re-earned
const earnedOnce = newlyEarnedAchievements(maxStats, []);
ok(earnedOnce.length > 0, 'achievements earned at max stats');
eq(newlyEarnedAchievements(maxStats, earnedOnce.map((a) => a.id)).length, 0, 'already-granted achievements never re-earn');
eq(newlyEarnedAchievements(zeroStats, []).length, 0, 'no achievements at zero stats');
// weekly self-improvement compares only with own past
const weekly = weeklySelfImprovement([
  { day: '2026-01-02', independentCorrect: 4, independentAttempts: 10 },
  { day: '2026-01-03', independentCorrect: 5, independentAttempts: 10 },
  { day: '2026-01-09', independentCorrect: 8, independentAttempts: 10 },
  { day: '2026-01-10', independentCorrect: 9, independentAttempts: 10 },
], auditNow);
eq(weekly.thisWeek.independentCorrect, 17, 'this week counted');
eq(weekly.previousWeek.independentCorrect, 9, 'previous week counted');
eq(weekly.improved, true, 'self-improvement detected');
ok(!weekly.messageAr.includes('أفضل من زملائك') && !weekly.messageAr.includes('الآخرين'), 'no peer comparison in message');
const weeklyFlat = weeklySelfImprovement([], auditNow);
eq(weeklyFlat.improved, false, 'no data -> not improved');
ok(weeklyFlat.messageAr.includes('محفوظ'), 'absence message reassures progress is kept');
const fromEvidence = weeklyRecordsFromEvidence(parentMastery);
ok(fromEvidence.length > 0, 'weekly records derived from evidence history');
ok(fromEvidence.every((r) => r.independentAttempts >= r.independentCorrect), 'weekly records sane');


// ---- engagement pacing: variety + first win (owner directive) ----
const { recommendNextActivityType, firstWinPlan, ALL_ACTIVITY_TYPES } = pacing;
eq(ALL_ACTIVITY_TYPES.length, 5, 'five activity types');
// never same type twice when an alternative is due
for (const last of ALL_ACTIVITY_TYPES) {
  const rec = recommendNextActivityType([{ type: last, atISO: '2026-01-10T10:00:00Z' }], ALL_ACTIVITY_TYPES);
  ok(rec !== last, `after ${last} a different type is recommended`);
}
// after 2 same-type activities a different type is forced even if only it is due
eq(recommendNextActivityType([
  { type: 'lesson', atISO: '2026-01-10T10:00:00Z' },
  { type: 'lesson', atISO: '2026-01-10T10:10:00Z' },
], ['lesson']), 'game', 'two lessons force a game interleave');
eq(recommendNextActivityType([
  { type: 'game', atISO: '2026-01-10T10:00:00Z' },
  { type: 'game', atISO: '2026-01-10T10:10:00Z' },
], ['game']), 'story', 'two games force a story interleave');
// due reviews are prioritized...
eq(recommendNextActivityType([{ type: 'game', atISO: '2026-01-10T10:00:00Z' }], ['review', 'lesson', 'game']), 'review', 'due review prioritized after a game');
// ...but a game/story is interleaved right after a lesson, then review follows
const afterLesson = recommendNextActivityType([{ type: 'lesson', atISO: '2026-01-10T10:00:00Z' }], ['review', 'game', 'lesson']);
eq(afterLesson, 'game', 'game interleaved after a lesson before the review');
eq(recommendNextActivityType([
  { type: 'lesson', atISO: '2026-01-10T10:00:00Z' },
  { type: afterLesson, atISO: '2026-01-10T10:10:00Z' },
], ['review', 'game', 'lesson']), 'review', 'review follows the interleave');
// single due type may repeat once, never three times in the simulated session below
eq(recommendNextActivityType([{ type: 'story', atISO: '2026-01-10T10:00:00Z' }], ['story']), 'story', 'only due type may repeat once');
// simulated 20-activity sessions: alternation invariants hold throughout
function simulateSession(dueForStep) {
  const history = [];
  const recs = [];
  for (let step = 0; step < 20; step++) {
    const due = dueForStep(step, history);
    const rec = recommendNextActivityType(history, due);
    const last = history[history.length - 1]?.type;
    const prev = history[history.length - 2]?.type;
    const alternativeDue = due.some((t) => t !== last);
    if (last && alternativeDue) ok(rec !== last, `step ${step}: no consecutive repeat when alternative due`);
    if (last && prev === last) ok(rec !== last, `step ${step}: no third same-type in a row`);
    ok(ALL_ACTIVITY_TYPES.includes(rec), `step ${step}: recommendation is a valid type`);
    recs.push(rec);
    history.push({ type: rec, atISO: `2026-01-10T10:${String(step).padStart(2, '0')}:00Z` });
  }
  return recs;
}
const varied = simulateSession(() => ALL_ACTIVITY_TYPES);
ok(new Set(varied).size >= 4, 'varied session uses at least 4 activity types');
for (let i = 2; i < varied.length; i++) ok(!(varied[i] === varied[i - 1] && varied[i] === varied[i - 2]), `no 3-in-a-row at ${i}`);
const reviewHeavy = simulateSession((step) => (step % 3 === 0 ? ['review', 'lesson', 'game'] : ALL_ACTIVITY_TYPES));
ok(reviewHeavy.filter((t) => t === 'review').length >= 3, 'due reviews actually get scheduled');
const lessonOnly = simulateSession(() => ['lesson']);
ok(lessonOnly.includes('game'), 'lesson-only due list still interleaves play');
for (let i = 2; i < lessonOnly.length; i++) ok(!(lessonOnly[i] === 'lesson' && lessonOnly[i - 1] === 'lesson' && lessonOnly[i - 2] === 'lesson'), `lesson-only: no 3 lessons in a row at ${i}`);
// first win: reachable in <=2 taps, inside 60 seconds, for every profile
for (const profileId of ['no-letters', 'some-letters-no-blend', 'counts-cant-add', 'english-letters-cant-read']) {
  const plan = firstWinPlan(profileId);
  ok(plan.tapsFromHome <= 2, `${profileId}: first win within 2 taps`);
  eq(plan.stepsAr.length, plan.tapsFromHome, `${profileId}: one step per tap`);
  ok(plan.firstSuccessWithinSeconds <= 60, `${profileId}: first win inside 60 seconds`);
  eq(plan.activityType, 'game', `${profileId}: first win is a game`);
  eq(plan.noTimer, true, `${profileId}: no timer pressure`);
  ok(plan.choicesCount <= 3, `${profileId}: few choices for an easy first win`);
  ok(plan.route.startsWith('/games/'), `${profileId}: route goes straight to the game`);
}
eq(firstWinPlan('no-letters').skillId, 'ar-letter-names', 'zero-start first win targets letter names');
eq(firstWinPlan({ startSkillId: 'math-add-concrete' }).gameId, 'number-train', 'generic math profile gets number train');
ok(firstWinPlan({ startSkillId: 'en-cvc' }).tapsFromHome <= 2, 'generic english profile first win within 2 taps');
eq(firstWinPlan().skillId, 'ar-letter-names', 'default first win is the zero-start path');

// ---- word sync engine (karaoke timings) ----
const wordSync = require('/tmp/ha-test/wordSync.js');
const audioGate = require('/tmp/ha-test/audioGate.js');
{
  const est = { reviewStatus: 'needs_review', alignmentMethod: 'estimated-proportional', textVersion: 2 };
  eq(audioGate.clipUsability('poem_ar-u1-l1_v1', true, 'pending', est), 'blocked-text-mismatch', 'gate: poem clip with pre-restoration audio blocked');
  eq(audioGate.clipUsability('poem_ar-u1-l1_v1', true, 'approved', { reviewStatus: 'approved', alignmentMethod: 'forced', textVersion: 2 }), 'approved', 'gate: re-recorded approved poem clip opens');
  eq(audioGate.clipUsability('ar_sound_02', true, 'pending'), 'pending', 'gate: unreviewed clip stays pending');
  eq(audioGate.clipUsability('ar_sound_02', false, 'pending'), 'missing', 'gate: absent clip is missing');
  ok(!audioGate.lessonAudioAllowed('pending', 'approved-only'), 'gate: pending unusable in approved-only lessons');
  ok(audioGate.lessonAudioAllowed('pending', 'legacy-trial'), 'gate: pending playable on legacy trial surfaces');
  ok(!audioGate.lessonAudioAllowed('blocked-text-mismatch', 'legacy-trial'), 'gate: blocked never plays anywhere');
  eq(audioGate.charterState('replaced-pending-review'), 're-recorded', 'gate: charter state mapping');
}
{
  const words = [
    { wordId: 'w0', text: 'أنا', startMs: 100, endMs: 400, confidence: 0.97, lineIndex: 0, wordIndex: 0, alignmentStatus: 'approved' },
    { wordId: 'w1', text: 'أحب', startMs: 450, endMs: 800, confidence: 0.95, lineIndex: 0, wordIndex: 1, alignmentStatus: 'approved' },
    { wordId: 'w2', text: 'وطني', startMs: 900, endMs: 1400, confidence: 0.96, lineIndex: 1, wordIndex: 0, alignmentStatus: 'approved' },
    { wordId: 'w3', text: 'أحب', startMs: 1500, endMs: 1800, confidence: 0.94, lineIndex: 1, wordIndex: 1, alignmentStatus: 'approved' },
  ];
  eq(wordSync.findActiveWord(words, 0), -1, 'sync: before first word = -1');
  eq(wordSync.findActiveWord(words, 100), 0, 'sync: at word start');
  eq(wordSync.findActiveWord(words, 399), 0, 'sync: inside word');
  eq(wordSync.findActiveWord(words, 420), -1, 'sync: silence gap = -1');
  eq(wordSync.findActiveWord(words, 450), 1, 'sync: second word');
  eq(wordSync.findActiveWord(words, 1600), 3, 'sync: repeated word is distinct element');
  eq(wordSync.findActiveWord(words, 5000), -1, 'sync: after end = -1');
  eq(wordSync.findActiveLine(words, 950), 1, 'sync: active line');
  eq(wordSync.findActiveLine(words, 50), -1, 'sync: no line before start');
  const r = wordSync.lineRange(words, 1);
  eq(r.startMs, 900, 'sync: line range start'); eq(r.endMs, 1800, 'sync: line range end');
  eq(wordSync.wordReplayPosition(words[1]), 330, 'sync: replay pre-roll 120ms');
  eq(wordSync.wordReplayPosition(words[0]), 0, 'sync: replay clamps at 0');
  // fake-clock highlight walk: position advances, active word follows monotonically
  let last = -1; let monotone = true;
  for (let pos = 0; pos <= 2000; pos += 37) {
    const aw = wordSync.findActiveWord(words, pos);
    if (aw !== -1 && aw < last) monotone = false;
    if (aw !== -1) last = aw;
  }
  ok(monotone, 'sync: fake-clock highlight never goes backwards');
  const good = wordSync.validateTimings({ audioId: 'x', textVersion: 1, durationMs: 2000, alignmentMethod: 'forced', alignmentVersion: 'v1', reviewStatus: 'approved', words }, ['أنا', 'أحب', 'وطني', 'أحب']);
  ok(good.ok && good.coverage === 1, 'sync: valid timings pass validation');
  const bad = wordSync.validateTimings({ audioId: 'x', textVersion: 1, durationMs: 1000, alignmentMethod: 'forced', alignmentVersion: 'v1', reviewStatus: 'approved', words }, ['أنا', 'أحب', 'وطني', 'أحب']);
  ok(!bad.ok, 'sync: beyond-duration timings rejected');
  const mismatch = wordSync.validateTimings({ audioId: 'x', textVersion: 1, durationMs: 2000, alignmentMethod: 'forced', alignmentVersion: 'v1', reviewStatus: 'approved', words }, ['أنا', 'أكره', 'وطني', 'أحب']);
  ok(!mismatch.ok, 'sync: text mismatch rejected');
}

// ---- curriculum coverage (Sudanese grade 4) ----
{
  const fs = require('fs');
  const currAr = JSON.parse(fs.readFileSync('src/content/curriculum-arabic.json', 'utf8'));
  const currMa = JSON.parse(fs.readFileSync('src/content/curriculum-math.json', 'utf8'));
  const currPath = JSON.parse(fs.readFileSync('src/content/curriculum.json', 'utf8'));
  const timings = JSON.parse(fs.readFileSync('src/audio/timings.json', 'utf8'));
  eq(currAr.units.length, 5, 'curr: 5 arabic units');
  eq(currAr.units.map((u) => u.title).join('|'), 'قيم وآداب|البيئة|عظماء من بلادي|من قصص الحيوان|موضوعات متنوعة', 'curr: arabic unit order matches textbook');
  eq(currMa.units.length, 6, 'curr: 6 math units');
  eq(currMa.units.map((u) => u.title).join('|'), 'مجموعة الأعداد الكلية|العمليات على الأعداد الكلية|القياس|الكسور العادية|النسبة|الهندسة', 'curr: math unit order matches textbook');
  let poemClips = 0; let timedPoemClips = 0;
  for (const u of currAr.units) {
    eq(u.lessons.length, 5, `curr: ${u.id} has 5 lessons`);
    for (const l of u.lessons) {
      ok(l.vocab.length >= 5, `curr: ${l.id} vocab >= 5`);
      ok(l.objectivesAr.length >= 2 && l.objectivesAr.length <= 4, `curr: ${l.id} objectives 2-4`);
      eq(l.practiceSets.length, 4, `curr: ${l.id} 4 practice sets`);
      for (const s of l.practiceSets) eq(s.questions.length, 4, `curr: ${s.id} 4 questions`);
      eq(l.masteryTest.questions.length, 10, `curr: ${l.id} mastery test 10`);
      const pids = new Set(l.practiceSets.flatMap((s) => s.questions.map((q) => q.id)));
      ok(l.masteryTest.questions.every((q) => !pids.has(q.id)), `curr: ${l.id} mastery questions are new (disjoint)`);
      eq(l.questions.length, 4, `curr: ${l.id} 4 questions`);
      ok(!!l.dictation.sentence, `curr: ${l.id} dictation present`);
      if (l.kind === 'poem') {
        ok(l.verses.length >= 4, `curr: ${l.id} verses >= 4`);
        l.verses.forEach((v, i) => {
          poemClips += 1;
          const key = `poem_${l.id}_v${i + 1}`;
          const t = timings[key];
          if (t) {
            timedPoemClips += 1;
            const expected = v.plain.split(/\s+/).filter(Boolean);
            const vres = wordSync.validateTimings(t, expected);
            ok(vres.ok, `curr: poem timings valid ${key}: ${vres.problems.join(';')}`);
            ok(vres.coverage >= 0.98, `curr: poem timing coverage >= 98% ${key}`);
          }
        });
      } else {
        l.sentencesPlain.forEach((sen, i) => {
          const key = `curr_${l.id}_s${i + 1}`;
          const t = timings[key];
          if (t) {
            const vres = wordSync.validateTimings(t, sen.split(/\s+/).filter(Boolean));
            ok(vres.ok, `curr: reading timings valid ${key}: ${vres.problems.join(';')}`);
          }
        });
      }
    }
  }
  // Book texts restored verbatim from arb4.pdf (MAX Cycle 001): 67 verses.
  // 28 verses have recorded clips+timings; 39 verses await book-text audio
  // (Fariss voice gate). Restore strict timed===total when all 67 exist.
  eq(poemClips, 67, 'curr: 67 poem verses in book texts');
  eq(timedPoemClips, 28, 'curr: 28 recorded poem clips timed (39 verses pending audio)');
  ok(timedPoemClips <= poemClips, 'curr: timed poem clips never exceed verses');
  eq(currAr.grammar.length, 9, 'curr: 9 grammar topics');
  for (const g of currAr.grammar) eq(g.drills.length, 8, `curr: ${g.id} 8 drills`);
  let maLessons = 0;
  for (const u of currMa.units) for (const l of u.lessons) {
    maLessons += 1;
    eq(l.practiceSets.length, 4, `curr: ${l.id} 4 practice sets`);
    for (const s of l.practiceSets) eq(s.exercises.length, 4, `curr: ${s.id} 4 exercises`);
    ok(l.masteryTest.exercises.length >= 10, `curr: ${l.id} mastery >= 10`);
    const items = [...l.practiceSets.flatMap((s) => s.exercises), ...l.masteryTest.exercises];
    ok(new Set(items.map((e) => e.prompt)).size >= 26, `curr: ${l.id} >= 26 unique prompts`);
    ok(!!l.methodAr && !!l.visualAr && !!l.workedExample, `curr: ${l.id} book method + visual + worked example`);
    for (const e of items) ok(e.options.includes(e.answer), `curr: ${e.id} answer in options`);
  }
  eq(maLessons, 40, 'curr: 40 math lessons');
  // math ladder: order, prerequisite links, gating
  const ladder = require('/tmp/ha-test/mathLadder.js');
  const rungIds = ladder.MATH_LADDER.map((r) => r.id);
  eq(rungIds[0], 'count-20', 'ladder: starts with counting');
  ok(rungIds.indexOf('add-10') < rungIds.indexOf('add-carry'), 'ladder: 1+1 before carry addition');
  ok(rungIds.indexOf('place-value') < rungIds.indexOf('large-numbers'), 'ladder: place value before large numbers');
  ok(rungIds.indexOf('tables') < rungIds.indexOf('mul-multi'), 'ladder: tables before multi-digit multiplication');
  ok(rungIds.indexOf('division') < rungIds.indexOf('fractions'), 'ladder: division before fractions');
  const idSet = new Set(rungIds);
  for (const r of ladder.MATH_LADDER) for (const p of r.prereqRungs) ok(idSet.has(p), `ladder: ${r.id} prereq ${p} exists`);
  for (const u of currMa.units) for (const l of u.lessons) {
    ok(ladder.MATH_LADDER.some((r) => r.curriculumLessonIds.includes(l.id)), `ladder: ${l.id} mapped to a rung`);
  }
  const none = {};
  eq(ladder.nextRung(none).id, 'count-20', 'ladder: zero-start begins at counting');
  const gate0 = ladder.lessonGate('m2-1', none);
  ok(!gate0.allowed && gate0.missingRungs.length > 0, 'ladder: multiplication gated for zero-start');
  eq(gate0.missingRungs[0].id, 'count-20', 'ladder: first missing rung is counting');
  const allProven = {};
  for (const r of ladder.MATH_LADDER) for (const s of r.skillIds) allProven[s] = 'stable-mastered';
  ok(ladder.lessonGate('m2-1', allProven).allowed, 'ladder: all proven -> lesson allowed');
  eq(ladder.nextRung(allProven), null, 'ladder: all proven -> no next rung');
  const partial = { 'math-counting': 'temp-mastered', 'math-quantity-match': 'temp-mastered', 'math-add-concrete': 'temp-mastered' };
  eq(ladder.nextRung(partial).id, 'add-carry', 'ladder: placement-proven rungs skipped');
  eq(currPath.arabicUnits.length, 5, 'curr: path arabic units');
  eq(currPath.mathUnits.length, 6, 'curr: path math units');
}

// ---- recovery mastery (PRODUCT_SPEC_01 + MEASUREMENT_01) ----
{
  const rp = require('/tmp/ha-test/recoveryProgress.js');
  const bank = [];
  const tags = ['ba-recognize', 'ba-position', 'ba-harakat', 'ba-word'];
  for (let i = 1; i <= 30; i++) bank.push({ id: 'q' + String(i).padStart(2, '0'), skillTag: tags[i % 4] });
  const ans = (items, correctCount, latencyMs = 2000) =>
    items.map((it, i) => ({ itemId: it.id, skillTag: it.skillTag, chosenId: i < correctCount ? 'o1' : 'o2', correct: i < correctCount, latencyMs }));
  const D1 = new Date('2026-12-20T10:00:00+02:00');
  const D1late = new Date('2026-12-20T23:30:00+02:00');
  const D2 = new Date('2026-12-21T09:00:00+02:00');
  let store = rp.emptyStore();
  // item selection: disjoint + tag-balanced
  const aItems = rp.selectTestItems(bank, 10, { seed: 7 });
  eq(aItems.length, 10, 'recovery: test A draws 10 items');
  const bItems = rp.selectTestItems(bank, 10, { excludeIds: aItems.map((i) => i.id), seed: 8 });
  ok(!bItems.some((b) => aItems.some((a) => a.id === b.id)), 'recovery: A/B item sets disjoint');
  ok(new Set(aItems.map((i) => i.skillTag)).size >= 3, 'recovery: test A spans >=3 sub-skill tags');
  // local calendar: Khartoum date, next-day rule
  eq(rp.localDateString(D1), '2026-12-20', 'recovery: local date Africa/Khartoum');
  eq(rp.addDaysToLocalDate('2026-12-31', 1), '2027-01-01', 'recovery: addDays crosses year');
  // Test A pass -> test-a-passed, B locked same day
  let out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'test-a', answers: ans(aItems, 9), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D1 }, 3);
  eq(out.passed, true, 'recovery: 9/10 passes test A');
  eq(out.state.status, 'test-a-passed', 'recovery: status test-a-passed');
  eq(out.masteredNow, false, 'recovery: one pass never masters');
  eq(rp.isTestBUnlocked(out.state, D1late), false, 'recovery: test B locked same local day');
  eq(rp.isTestBUnlocked(out.state, D2), true, 'recovery: test B unlocks next local day');
  eq(store.rewards.stars, 1, 'recovery: test A pass earns 1 star');
  // Test B pass next day -> mastered + reward stars + review +1d
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'test-b', answers: ans(bItems, 10), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D2 }, 3);
  eq(out.masteredNow, true, 'recovery: A+B >=9/10 masters');
  eq(out.state.status, 'mastered', 'recovery: status mastered');
  eq(out.state.nextReviewAt, '2026-12-22', 'recovery: first review +1d');
  eq(store.rewards.stars, 4, 'recovery: mastery adds lesson reward stars (1+3)');
  ok(out.record.elapsedHoursFromPairA > 20, 'recovery: elapsed hours A->B recorded');
  eq(rp.isReviewDue(out.state, new Date('2026-12-22T08:00:00+02:00')), true, 'recovery: review due on its date');
  eq(rp.effectiveStatus(out.state, new Date('2026-12-22T08:00:00+02:00')), 'review-due', 'recovery: effective status review-due');
  // review ladder 1/3/7/14/30 then stable
  const rev = (n) => rp.selectTestItems(bank, 5, { seed: 50 + n });
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(1), 4), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2026-12-22T10:00:00+02:00') }, 3);
  eq(out.passed, true, 'recovery: review 4/5 passes');
  eq(out.state.nextReviewAt, '2026-12-25', 'recovery: review pass -> +3d');
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(2), 5), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2026-12-25T10:00:00+02:00') }, 3);
  eq(out.state.nextReviewAt, '2027-01-01', 'recovery: review pass -> +7d');
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(3), 5), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2027-01-01T10:00:00+02:00') }, 3);
  eq(out.state.nextReviewAt, '2027-01-15', 'recovery: review pass -> +14d');
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(4), 5), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2027-01-15T10:00:00+02:00') }, 3);
  eq(out.state.nextReviewAt, '2027-02-14', 'recovery: review pass -> +30d');
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(5), 5), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2027-02-14T10:00:00+02:00') }, 3);
  eq(out.stableNow, true, 'recovery: passing 30d review -> stable');
  eq(out.state.status, 'stable', 'recovery: status stable');
  // post-stability failure drops to 7d; second consecutive -> 1d + parent alert
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(6), 2), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2027-03-16T10:00:00+02:00') }, 3);
  eq(out.state.intervalIndex, 2, 'recovery: stable failure drops interval to 7d');
  eq(out.state.nextReviewAt, '2027-03-23', 'recovery: stable failure next review +7d');
  eq(rp.needsParentSupport(out.state), false, 'recovery: one stable failure is not yet parent alert');
  out = rp.recordTest(store, { skillId: 'ar-letter-ba', kind: 'review', answers: ans(rev(7), 1), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: new Date('2027-03-23T10:00:00+02:00') }, 3);
  eq(out.state.intervalIndex, 0, 'recovery: second consecutive failure -> 1d');
  eq(rp.needsParentSupport(out.state), true, 'recovery: second consecutive failure raises parent alert');
  // stars never deducted through failures
  ok(store.rewards.stars >= 4, 'recovery: stars never deducted by failures');
  // hero pieces: mastery evidence only
  eq(rp.isPieceUnlocked(store, rp.HERO_PIECES[0]), true, 'recovery: cape unlocks at first mastery');
  eq(rp.isPieceUnlocked(store, rp.HERO_PIECES[1]), true, 'recovery: letters shield unlocks at ba mastery');
  eq(rp.isPieceUnlocked(store, rp.HERO_PIECES[2]), false, 'recovery: numbers shield locked without math mastery');
  eq(rp.isPieceUnlocked(store, rp.HERO_PIECES[3]), true, 'recovery: star hat unlocks at first stable');
  // Design v3 board: 12 pieces, next-piece goal, 5-stage world growth
  eq(rp.HERO_PIECES.length, 12, 'v3: hero piece board has 12 pieces');
  eq(new Set(rp.HERO_PIECES.map((p) => p.id)).size, 12, 'v3: piece ids unique');
  ok(rp.HERO_PIECES.every((p) => p.titleAr && p.icon), 'v3: every piece named with icon');
  eq(rp.nextPiece(store)?.id, 'numbers-shield', 'v3: next piece is first locked in board order');
  eq(rp.unlockedPieceCount(store), 3, 'v3: unlocked count = cape + letters shield + star hat');
  eq(rp.worldGrowthStage(store), 2, 'v3: 3 pieces -> flower stage');
  eq(rp.WORLD_GROWTH_STAGES.length, 5, 'v3: world growth has 5 stages');
  const fresh = rp.emptyStore();
  eq(rp.worldGrowthStage(fresh), 0, 'v3: fresh store at seed stage');
  eq(rp.nextPiece(fresh)?.id, 'cape', 'v3: fresh next piece is cape');
  // mastery-count thresholds: 2 masteries unlock chest-star, not collar
  const s3 = rp.emptyStore();
  for (const sid of ['ar-letter-ba', 'ma-count-1-10']) {
    s3.skillStates[sid] = { ...rp.getSkillState(s3, sid), masteredAt: '2027-01-01' };
  }
  eq(rp.isPieceUnlocked(s3, rp.HERO_PIECES.find((p) => p.id === 'chest-star')), true, 'v3: chest-star at 2 masteries');
  eq(rp.isPieceUnlocked(s3, rp.HERO_PIECES.find((p) => p.id === 'collar')), false, 'v3: collar still locked at 2 masteries');
  eq(rp.isPieceUnlocked(s3, rp.HERO_PIECES.find((p) => p.id === 'numbers-shield')), true, 'v3: numbers shield at math mastery');
  // Test A failure -> remediation, no instant retest state
  let store2 = rp.emptyStore();
  const fItems = rp.selectTestItems(bank, 10, { seed: 3 });
  let out2 = rp.recordTest(store2, { skillId: 'ma-count-1-10', kind: 'test-a', answers: ans(fItems, 5), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D1 }, 3);
  eq(out2.passed, false, 'recovery: 5/10 fails test A');
  eq(out2.state.status, 'learning', 'recovery: A failure returns to learning');
  eq(out2.state.remediationCount, 1, 'recovery: remediation counted');
  ok(out2.record.missedTags.length > 0, 'recovery: missed tags recorded for remediation');
  const plan = rp.buildRemediation(
    [{ id: 'p1', skillTag: 'count-quantity', workedExampleStep: 't1' }, { id: 'p2', skillTag: 'sequence', workedExampleStep: 't2' }, { id: 'p3', skillTag: 'compare', workedExampleStep: 't3' }, { id: 'p4', skillTag: 'count-quantity', workedExampleStep: 't1' }],
    ['count-quantity'],
  );
  deepEq(plan.teachStepIds, ['t1'], 'recovery: remediation teach step from missed tag');
  eq(plan.practiceIds.length, 3, 'recovery: remediation has 3 focused activities');
  eq(plan.practiceIds[0], 'p1', 'recovery: remediation practice starts with missed tag');
  // Test B failure discards the pair
  let store3 = rp.emptyStore();
  const a3 = rp.selectTestItems(bank, 10, { seed: 11 });
  rp.recordTest(store3, { skillId: 'ar-letter-ba', kind: 'test-a', answers: ans(a3, 10), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D1 }, 3);
  const b3 = rp.selectTestItems(bank, 10, { excludeIds: a3.map((i) => i.id), seed: 12 });
  const out3 = rp.recordTest(store3, { skillId: 'ar-letter-ba', kind: 'test-b', answers: ans(b3, 6), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D2 }, 3);
  eq(out3.passed, false, 'recovery: 6/10 fails test B');
  eq(out3.state.testA, null, 'recovery: B failure discards the pair (A not carried)');
  eq(out3.state.status, 'learning', 'recovery: B failure returns to learning');
  // fastTap: >=3 sub-800ms answers = unreliable, neither pass nor fail
  let store4 = rp.emptyStore();
  const a4 = rp.selectTestItems(bank, 10, { seed: 21 });
  const fastAns = a4.map((it, i) => ({ itemId: it.id, skillTag: it.skillTag, chosenId: 'o1', correct: true, latencyMs: i < 3 ? 300 : 2000 }));
  const out4 = rp.recordTest(store4, { skillId: 'ar-letter-ba', kind: 'test-a', answers: fastAns, passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D1 }, 3);
  eq(out4.unreliable, true, 'recovery: 3 fast taps = unreliable attempt');
  eq(out4.passed, false, 'recovery: unreliable never passes');
  eq(out4.state.status, 'not-started', 'recovery: unreliable leaves state untouched');
  eq(out4.state.consecutiveFails, 0, 'recovery: unreliable excluded from consecutive fails');
  eq(store4.testRecords.length, 1, 'recovery: unreliable attempt still recorded');
  eq(store4.testRecords[0].fastTapCount, 3, 'recovery: fastTapCount recorded');
  // placement routing: >=5/6 shortened, else full; skill state untouched
  const plStore = rp.emptyStore();
  const plAns = (n) => Array.from({ length: 6 }, (_, i) => ({ itemId: `pl${i}`, skillTag: 't', chosenId: 'o1', correct: i < n, latencyMs: 1500 }));
  rp.recordPlacement(plStore, { skillId: 'ar-letter-ba', answers: plAns(5), bankVersion: 1, audioMode: 'visual-fallback', appVersion: 't', now: new Date(D1) });
  eq(plStore.placementRoutes['ar-letter-ba'], 'shortened', 'placement: 5/6 routes shortened');
  eq(rp.getSkillState(plStore, 'ar-letter-ba').status, 'not-started', 'placement: routing leaves skill not-started');
  rp.recordPlacement(plStore, { skillId: 'ma-count-1-10', answers: plAns(3), bankVersion: 1, audioMode: 'visual-fallback', appVersion: 't', now: new Date(D1) });
  eq(plStore.placementRoutes['ma-count-1-10'], 'full', 'placement: 3/6 routes full');
  // placement never seeds mastery
  const before = JSON.stringify(store4.skillStates);
  rp.recordPlacement(store4, { skillId: 'ar-letter-ba', answers: ans(a4.slice(0, 6), 6), bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D1 });
  eq(JSON.stringify(store4.skillStates), before, 'recovery: placement does not touch skill states');
  eq(store4.testRecords[store4.testRecords.length - 1].kind, 'placement', 'recovery: placement recorded as placement kind');
  // itemResponses cap with declared eviction; testRecords permanent
  let store5 = rp.emptyStore();
  for (let t = 0; t < 220; t++) {
    rp.recordTest(store5, { skillId: 's', kind: 'test-a', answers: ans(aItems, 0), passScore: 9, bankVersion: 1, audioMode: 'visual-fallback', appVersion: '0.1.0', now: D1 }, 3);
  }
  eq(store5.testRecords.length, 220, 'recovery: testRecords never capped');
  eq(store5.itemResponses.length, 2000, 'recovery: itemResponses capped at 2000');
  eq(store5.evictedCount, 200, 'recovery: eviction counter declared (2200-2000)');
  // Quran audio gate (Fariss 19:27)
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'tts', hasReciterMeta: false, clipApproved: true }), false, 'quran: TTS clip never plays for Quran');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'human', hasReciterMeta: false, clipApproved: true }), false, 'quran: non-reciter human clip never plays for Quran');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'quran-reciter', hasReciterMeta: false, clipApproved: true }), false, 'quran: reciter clip needs attribution metadata');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'quran-reciter', hasReciterMeta: true, clipApproved: false }), false, 'quran: reciter clip needs human approval or machine verification');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'quran-reciter', hasReciterMeta: true, clipApproved: false, clipMachineVerified: true }), true, 'quran: machine-verified reciter clip plays in trial (bypass rule)');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'quran-reciter', hasReciterMeta: false, clipApproved: false, clipMachineVerified: true }), false, 'quran: machine-verified still needs reciter attribution');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'tts', hasReciterMeta: true, clipApproved: false, clipMachineVerified: true }), false, 'quran: machine verification never rescues a TTS source');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'general', audioSource: 'tts', hasReciterMeta: false, clipApproved: false, clipMachineVerified: true }), false, 'audio: machine verification never substitutes for Fariss listening on non-Quran clips');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'quran', audioSource: 'quran-reciter', hasReciterMeta: true, clipApproved: true }), true, 'quran: approved official reciter clip plays');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'general', audioSource: 'human', hasReciterMeta: false, clipApproved: true }), true, 'audio: approved general clip plays');
  eq(rp.recoveryAudioAllowed({ contentCategory: 'general', audioSource: 'human', hasReciterMeta: false, clipApproved: false }), false, 'audio: unapproved clip never plays');
  // Eastern numerals for math display
  eq(rp.toEasternDigits('9 من 10'), '٩ من ١٠', 'recovery: Eastern Arabic numerals');
  // availability honesty
  const avail0 = rp.lessonAvailability(['k1', 'k2'], () => false);
  eq(avail0.content, 'audio-pending', 'recovery: 0 approved -> audio-pending');
  eq(rp.lessonAvailability(['k1'], () => true).content, 'bundled', 'recovery: approved -> bundled');
}

// ---- recovery games (GAMES_SPECS_01) ----
{
  const rg = require('/tmp/ha-test/recoveryGames.js');
  // round shapes + no-audio completion + unique itemKeys
  for (let lvl = 1; lvl <= 5; lvl++) {
    const lr = rg.buildLetterRound(lvl, 100 + lvl);
    eq(lr.length, 6, `games: letter round L${lvl} has 6 items`);
    ok(lr.every((i) => i.visualPrompt.length > 0), `games: letter L${lvl} every item solvable without audio`);
    eq(new Set(lr.map((i) => i.itemKey)).size, 6, `games: letter L${lvl} no repeated itemKey`);
    ok(lr.every((i) => i.options.length >= 2 && i.options.length <= 3), `games: letter L${lvl} <=3 options`);
    ok(lr.every((i) => i.options.some((o) => o.id === i.correctId)), `games: letter L${lvl} correct option present`);
    const cr = rg.buildCountRound(lvl, 200 + lvl);
    eq(cr.length, 5, `games: count round L${lvl} has 5 wagons`);
    ok(cr.every((i) => i.visualPrompt.length > 0), `games: count L${lvl} every item solvable without audio`);
    eq(new Set(cr.map((i) => i.itemKey)).size, 5, `games: count L${lvl} no repeated itemKey`);
    ok(cr.every((i) => i.options.some((o) => o.id === i.correctId)), `games: count L${lvl} correct option present`);
  }
  // position balance <=40% any slot over 200 simulated rounds
  const letterRounds = [];
  const countRounds = [];
  for (let r = 0; r < 200; r++) {
    letterRounds.push(rg.buildLetterRound(1 + (r % 5), 1000 + r * 37));
    countRounds.push(rg.buildCountRound(1 + (r % 5), 5000 + r * 53));
  }
  ok(rg.positionBalance(letterRounds).maxShare <= 0.4, `games: letter position balance <=40% (got ${rg.positionBalance(letterRounds).maxShare})`);
  ok(rg.positionBalance(countRounds).maxShare <= 0.4, `games: count position balance <=40% (got ${rg.positionBalance(countRounds).maxShare})`);
  // random player: same-day anti-farming caps star-eligible rounds at 3
  // (items repeat >3x stop counting). Literal 0 stars over 200 rounds is
  // mathematically unattainable with 3 options (P(>=4/6 | p=1/3) ~ 9.9%
  // per eligible round); the honest CI bound is <=1 star / 200 rounds.
  const simL = rg.simulateRandomPlayer((seed) => rg.buildLetterRound(3, seed), 200, 42);
  ok(simL.stars <= 1, `games: random player earns <=1 letter star per 200 same-day rounds (got ${simL.stars})`);
  const simC = rg.simulateRandomPlayer((seed) => rg.buildCountRound(1, seed), 200, 43);
  ok(simC.stars <= 1, `games: random player earns <=1 count star per 200 same-day rounds (got ${simC.stars})`);
  // star rule: >=4/6 first-touch independent
  const mkEv = (n, total) => Array.from({ length: total }, (_, i) => ({ itemKey: 'k' + i, skillTag: 'x', firstTapCorrect: i < n, retries: 0, hintTier: 0, errorType: null, source: 'new', latencyBucket: 'normal' }));
  eq(rg.roundStar(mkEv(4, 6)).star, true, 'games: 4/6 independent earns star');
  eq(rg.roundStar(mkEv(3, 6)).star, false, 'games: 3/6 independent earns no star');
  eq(rg.roundStar(mkEv(4, 5)).star, true, 'games: 4/5 independent earns star');
  eq(rg.roundStar(mkEv(6, 6), { k0: 4, k1: 4, k2: 4 }).star, false, 'games: items repeated >3x/day stop counting toward star');
  // ladder rules
  eq(rg.nextLadderLevel(2, [true, true]), 3, 'games: two independent -> level up');
  eq(rg.nextLadderLevel(3, [false, false]), 2, 'games: two first-touch failures -> level down');
  eq(rg.nextLadderLevel(5, [true, true]), 5, 'games: ladder capped at 5');
  eq(rg.nextLadderLevel(1, [false, false]), 1, 'games: ladder floored at 1');
  eq(rg.nextLadderLevel(2, [true, false]), 2, 'games: mixed results keep level');
  // evidence: first touch only counts without hint
  const item = rg.buildLetterRound(5, 9)[0];
  eq(rg.scoreItem(item, item.correctId, 0, 0, 1500).firstTapCorrect, true, 'games: clean first tap is independent');
  eq(rg.scoreItem(item, item.correctId, 1, 1, 1500).firstTapCorrect, false, 'games: hinted correct is not independent');
  const wrong = item.options.find((o) => o.id !== item.correctId);
  eq(rg.scoreItem(item, wrong.id, 0, 0, 1500).errorType, 'similar-shape', 'games: ba-family error classified similar-shape');
  // hero path stones: due first, then weak, then new
  const stones = rg.pickReviewStones([
    { skillId: 'ar-letter-ba', game: 'letter', level: 2, reviewDue: false, weak: true, started: true },
    { skillId: 'ma-count-1-10', game: 'count', level: 1, reviewDue: true, weak: false, started: true },
  ]);
  eq(stones.length, 6, 'games: hero path has 6 stones');
  eq(stones[0].source, 'due', 'games: due review stone first');
  eq(stones[1].source, 'weak', 'games: weak skill stone second');
  const stoneItem = rg.buildStoneItem(stones[0], 77);
  ok(stoneItem.visualPrompt.length > 0, 'games: stone item solvable without audio');
}

// ---- parent session / PIN (SECURITY_PARENT_01 H2-H4) ----
{
  const ps = require('/tmp/ha-test/parentSession.js');
  eq(ps.isValidPinFormat('1234'), true, 'pin: exactly 4 digits valid');
  eq(ps.isValidPinFormat('123'), false, 'pin: 3 digits invalid');
  eq(ps.isValidPinFormat('12345'), false, 'pin: 5 digits invalid');
  eq(ps.isValidPinFormat('12a4'), false, 'pin: non-digit invalid');
  eq(ps.sanitizePinInput('12a345'), '1234', 'pin: input sanitized to 4 digits');
  eq(ps.validatePinSetup('1234', '1234'), null, 'pin: matching setup ok');
  eq(ps.validatePinSetup('1234', '1235'), 'mismatch', 'pin: confirm mismatch rejected');
  eq(ps.validatePinSetup('123', '123'), 'format', 'pin: short setup rejected');
  // lockout: 5 failures -> 60s
  let g = { failures: 0, lockedUntil: 0 };
  for (let i = 0; i < 4; i++) g = ps.nextPinGuardState(g, false, 1000).state;
  eq(g.lockedUntil, 0, 'pin: 4 failures do not lock yet');
  const locked = ps.nextPinGuardState(g, false, 1000);
  eq(locked.locked, true, 'pin: 5th failure locks');
  eq(locked.retryAfterSec, 60, 'pin: lockout is 60 seconds');
  eq(ps.nextPinGuardState(locked.state, true, 2000).ok, false, 'pin: correct PIN refused while locked');
  eq(ps.nextPinGuardState(locked.state, true, 1000 + 61000).ok, true, 'pin: correct PIN accepted after lockout');
  eq(ps.lockoutCountdownSec(61000, 1000), 60, 'pin: countdown math');
  // relock rules
  const sess = ps.unlockSession(10000);
  eq(ps.relockReason(sess, { appState: 'background', nowMs: 11000 }), 'background', 'session: background relocks');
  eq(ps.relockReason(sess, { appState: 'inactive', nowMs: 11000 }), 'background', 'session: inactive relocks');
  eq(ps.relockReason(sess, { appState: 'active', nowMs: 10000 + 119000 }), null, 'session: 119s idle still unlocked');
  eq(ps.relockReason(sess, { appState: 'active', nowMs: 10000 + 120000 }), 'idle', 'session: 120s idle relocks');
  const touched = ps.touchSession(sess, 10000 + 119000);
  eq(ps.relockReason(touched, { appState: 'active', nowMs: 10000 + 119000 + 60000 }), null, 'session: activity resets idle clock');
  eq(ps.relockReason(sess, { appState: 'active', nowMs: 11000, leftArea: true }), 'left-parent-area', 'session: leaving parent area relocks');
  eq(ps.relockReason(ps.lockedSession(), { appState: 'background', nowMs: 0 }), null, 'session: locked session stays locked');
  eq(ps.subtoolNeedsReauth(sess, 10000 + 5 * 60 * 1000 + 1), true, 'session: sub-tool reauth after 5 min');
  eq(ps.subtoolNeedsReauth(sess, 10000 + 60000), false, 'session: fresh unlock needs no reauth');
  eq(ps.isWipeConfirmText('مسح'), true, 'pin: wipe confirm word accepted');
  eq(ps.isWipeConfirmText(' مسح '), true, 'pin: wipe confirm trims spaces');
  eq(ps.isWipeConfirmText('امسح'), false, 'pin: wrong wipe word rejected');
}

// ---- CHILD_DATA_KEYS registry + backup v3 / M4 sanitization (Role 3, audit M3/M4) ----
{
  const cd = require('/tmp/ha-test/childData.js');
  const bk = require('/tmp/ha-test/backup.js');
  const fs = require('fs'); const path = require('path');

  // Registry covers the M3-missed keys explicitly.
  for (const k of ['round2.fluencyRecords', 'round2.delayedReading', 'r2.gameDelayedTests',
    'ha.audioReview.v1', 'ha.fieldTest.v1', 'recoveryProgressV1', 'owned', 'curriculumDoneLessons']) {
    ok(cd.specForKey(k), `registry: ${k} registered`);
  }
  ok(cd.specForKey('expression-ar-u1-l1'), 'registry: expression-* prefix registered');
  ok(cd.specForKey('placement:arabic'), 'registry: placement: prefix registered');
  eq(cd.specForKey('parentPin').exportInBackup, false, 'registry: PIN never exported');
  eq(cd.specForKey('storageVersion').wipeOnFullWipe, false, 'registry: storageVersion survives full wipe');

  // Wipe planning: progress keeps PIN/verdicts/settings; all removes them.
  const deviceKeys = ['profile', 'mastery', 'parentPin', 'pinGuard', 'settings', 'sessionSettings',
    'ha.audioReview.v1', 'ha.fieldTest.v1', 'expression-ar-u1-l1', 'round2.fluencyRecords',
    'recoveryProgressV1', 'recoveryCacheV1', 'storageVersion', 'unknownFutureKey'];
  const progWipe = cd.selectWipeKeys(deviceKeys, 'progress');
  for (const k of ['mastery', 'expression-ar-u1-l1', 'round2.fluencyRecords', 'recoveryProgressV1', 'ha.fieldTest.v1', 'profile']) {
    ok(progWipe.includes(k), `wipe(progress) removes ${k}`);
  }
  for (const k of ['parentPin', 'pinGuard', 'settings', 'sessionSettings', 'ha.audioReview.v1', 'storageVersion', 'unknownFutureKey']) {
    ok(!progWipe.includes(k), `wipe(progress) keeps ${k}`);
  }
  const allWipe = cd.selectWipeKeys(deviceKeys, 'all');
  for (const k of ['parentPin', 'pinGuard', 'settings', 'ha.audioReview.v1', 'profile']) {
    ok(allWipe.includes(k), `wipe(all) removes ${k}`);
  }
  ok(!allWipe.includes('storageVersion') && !allWipe.includes('unknownFutureKey'), 'wipe(all) keeps system + unregistered keys');
  deepEq(cd.unregisteredKeys(deviceKeys), ['unknownFutureKey'], 'registry: unregistered keys reported');

  // Source-scan guard: every AsyncStorage key literal in src/app is registered.
  const root = path.join(__dirname, '..');
  const found = new Set();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) {
      const src = fs.readFileSync(p, 'utf8');
      for (const m of src.matchAll(/(?:getItem|setItem|removeItem|readJson<[^>]*>|writeJson)\(\s*['"`]([A-Za-z0-9_.:-]+)/g)) found.add(m[1]);
      for (const m of src.matchAll(/(?:_KEY|KEY)\s*=\s*'([A-Za-z0-9_.:-]+)'/g)) found.add(m[1]);
      for (const m of src.matchAll(/`((?:expression-|placement:|placementResult:))/g)) found.add(m[1]);
    } } };
  ['src', 'app'].forEach((d) => walk(path.join(root, d)));
  const unreg = [...found].filter((k) => !cd.specForKey(k) && !cd.specForKey(k + 'x'));
  deepEq(unreg, [], `registry: all source storage keys registered (unregistered: ${unreg.join(',')})`);

  // Backup v3: extra round-trip + v2 compat + M4 sanitization.
  const v3data = { ...backupData, extra: { 'expression-ar-u1-l1': 'كتبت قصة جميلة', recoveryProgressV1: { testRecords: [] }, owned: ['cape'] } };
  const v3json = bk.serializeBackup(v3data, '2026-01-01T00:00:00.000Z');
  ok(v3json.includes('"version": 3'), 'backup v3: version 3 emitted');
  const v3parsed = bk.parseBackup(v3json);
  eq(v3parsed.ok, true, 'backup v3: parses');
  eq(v3parsed.data.extra['expression-ar-u1-l1'], 'كتبت قصة جميلة', 'backup v3: expression writing round-trips');
  eq(bk.parseBackup(v3json.replace('"version": 3', '"version": 2')).ok, true, 'backup v2 file still accepted');
  const restored3 = bk.restoreBackupData(v3parsed.data);
  deepEq(restored3.extra.owned, ['cape'], 'backup v3: extra restored');

  // M4: oversized file rejected before parse.
  eq(bk.parseBackup('x'.repeat(cd.MAX_BACKUP_CHARS + 1)).ok, false, 'M4: oversized backup rejected');
  // M4: hostile values clamped/dropped, clean values untouched.
  const hostile = bk.sanitizeBackupData({
    profile: { name: 'x'.repeat(500), age: 9, grade: '4', avatar: '🦸', evil: 'y' },
    rewards: { xp: -50, coins: 1e12, stars: 'many' },
    mastery: { '__proto__': { polluted: true }, addition: { attempts: 5, correct: 5 } },
    settings: { textScale: 99, reduceMotion: 'yes', soundOn: true },
    placements: { arabic: 'ok', hacker: 'x', math: 42 },
    attemptLog: [{ skillId: 'a' }, 'junk', 7],
    grantedAchievements: ['a', 'a', 5, 'b'],
    extra: { parentPin: 'v2:leak', 'expression-ar-u1-l1': 'z'.repeat(9000), recoveryProgressV1: { ok: 1 }, 'unknownKey': 1 },
  });
  eq(hostile.data.rewards.xp, 0, 'M4: negative xp clamped to 0');
  eq(hostile.data.rewards.coins, 10000000, 'M4: huge coins clamped');
  eq(hostile.data.settings.textScale, 1.6, 'M4: textScale clamped');
  ok(!Object.prototype.hasOwnProperty.call(hostile.data.mastery, '__proto__'), 'M4: __proto__ mastery key dropped');
  eq({}.polluted, undefined, 'M4: no prototype pollution');
  deepEq(Object.keys(hostile.data.placements), ['arabic'], 'M4: unknown placement domains dropped');
  eq(hostile.data.attemptLog.length, 1, 'M4: malformed attempt entries dropped');
  deepEq(hostile.data.grantedAchievements, ['a', 'b'], 'M4: achievements deduped/filtered');
  ok(!('parentPin' in hostile.data.extra), 'M4: security key refused in extra');
  ok(!('unknownKey' in hostile.data.extra), 'M4: unregistered extra key refused');
  eq(hostile.data.extra['expression-ar-u1-l1'].length, cd.MAX_EXPRESSION_CHARS, 'M4: expression writing capped');
  ok(hostile.dropped > 0, 'M4: dropped entries counted');
}

// ---- Recovery 0.1 content contract (Role 5 data; full gate = scripts/validate-recovery.py) ----
{
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  // clips-keys.json (approval.ts CLIP_KEY_SET) must cover every clips.ts
  // key: a missing key reads as 'missing' and silently hides the clip's
  // button (quran_basmala shipped in v0.8 without it — basmala button
  // never rendered; found by the 2026-12-21 tap-test).
  const clipKeysJson = JSON.parse(fs.readFileSync(path.join(root, 'src/audio/clips-keys.json'), 'utf8'));
  ok(clipKeysJson.includes('quran_basmala'), 'gate-fix data: clips-keys.json includes quran_basmala');
  const clipsTs = fs.readFileSync(path.join(root, 'src/audio/clips.ts'), 'utf8');
  const clipsTsKeys = [...clipsTs.matchAll(/"([^"]+)":\s*require\(/g)].map((m) => m[1]);
  eq(clipKeysJson.length, clipsTsKeys.length, 'gate-fix data: clips-keys.json covers every clips.ts key');
  ok(clipsTsKeys.every((k) => clipKeysJson.includes(k)), 'gate-fix data: no clips.ts key missing from clips-keys.json');
  const clipKeys = new Set([...clipsTs.matchAll(/"([^"]+)":\s*require\(/g)].map((m) => m[1]));
  const skillIds = new Set(JSON.parse(fs.readFileSync(path.join(root, 'src/content/skills.json'), 'utf8')).map((s) => s.id));
  const index = JSON.parse(fs.readFileSync(path.join(root, 'src/content/recovery/lessons/index.json'), 'utf8'));
  eq(index.lessons.length, 7, 'recovery content: 7 lessons indexed (2 foundation + 5 Round 2)');
  ok(['ar-f01', 'ma-f01', 'ar-f02', 'ma-f02', 'ma-f03', 'is-1-h1', 'is-2-3'].every((id) => index.lessons.includes(id)),
    'recovery content: Round 2 lessons present');
  for (const id of index.lessons) {
    const lesson = JSON.parse(fs.readFileSync(path.join(root, `src/content/recovery/lessons/${id}.json`), 'utf8'));
    eq(lesson.id, id, `recovery content ${id}: id matches file`);
    ok(skillIds.has(lesson.skillId), `recovery content ${id}: skillId registered`);
    eq(lesson.steps.length, 4, `recovery content ${id}: 4 teach steps`);
    eq(lesson.practice.length, 6, `recovery content ${id}: 6 practice items`);
    ok(['human', 'tts', 'quran-reciter', 'none'].includes(lesson.audioSource), `recovery content ${id}: audioSource declared`);
    if (lesson.audioSource === 'none') {
      ok(lesson.subject !== 'quran' && lesson.audioNoticeAr && lesson.audioNoticeAr.length > 0,
        `recovery content ${id}: text-only lesson carries honest audioNoticeAr (never Quran)`);
      ok(lesson.steps.every((s) => s.audioStatus === 'none' && (!s.audioKeys || s.audioKeys.length === 0)),
        `recovery content ${id}: text-only steps explicit audioStatus=none`);
    }
    if (lesson.subject === 'quran') {
      ok(lesson.audioSource === 'quran-reciter', `recovery content ${id}: Quran lesson reciter-only audio`);
      ok(lesson.steps.every((s) => s.audioSource === 'quran-reciter' && s.reciter && s.reciter.reciterAr && s.quranText && s.quranRef),
        `recovery content ${id}: Quran steps carry reciter meta + verbatim text/ref`);
      ok(lesson.steps.every((s) => !s.quranText.startsWith('بِسْمِ')), `recovery content ${id}: basmala never glued into ayah 1`);
    }
    if (lesson.hadithText) {
      ok(lesson.takhrijAr && lesson.takhrijAr.length > 0, `recovery content ${id}: hadith text always shown with takhrij`);
    }
    const a = lesson.assessment;
    const bank = JSON.parse(fs.readFileSync(path.join(root, 'src/content/recovery/lessons', a.bankFile), 'utf8')).bank;
    eq(lesson.bankVersion >= 1, true, `recovery content ${id}: bankVersion present`);
    eq(a.passScore, 9, `recovery content ${id}: passScore 9`);
    ok(bank.length >= 30, `recovery content ${id}: bank >= 30 (got ${bank.length})`);
    const itemIds = bank.map((it) => it.id);
    eq(new Set(itemIds).size, itemIds.length, `recovery content ${id}: itemIds unique`);
    const choiceItems = bank.filter((it) => it.kind !== 'produce-quantity');
    ok(choiceItems.every((it) => it.options.length === 4 && it.options.some((o) => o.id === it.correctId) && it.skillTag && !it.itemId && !it.subSkillTag),
      `recovery content ${id}: 4 choices, correctId valid, subSkillTag present`);
    ok(bank.filter((it) => it.kind === 'produce-quantity').every((it) => !it.options && it.target >= 1 && it.produceContract && it.produceContract.scoring === 'produced==target'),
      `recovery content ${id}: produce items use target contract, no fake choices`);
    eq(a.coreHints.a.length, 10, `recovery content ${id}: coreHints A = 10`);
    eq(a.coreHints.b.length, 10, `recovery content ${id}: coreHints B = 10`);
    ok(a.coreHints.a.every((x) => a.poolHints.a.includes(x)) && a.coreHints.b.every((x) => a.poolHints.b.includes(x)),
      `recovery content ${id}: core within pools`);
    const overlap = a.poolHints.a.filter((x) => a.poolHints.b.includes(x));
    eq(overlap.length, 0, `recovery content ${id}: A/B pools disjoint`);
    const slots = {};
    for (const it of choiceItems) { const s = it.options.findIndex((o) => o.id === it.correctId); slots[s] = (slots[s] || 0) + 1; }
    ok(Math.max(...Object.values(slots)) / choiceItems.length <= 0.4, `recovery content ${id}: bank answer slots balanced <=40%`);
    const pSlots = {};
    const pChoice = lesson.practice.filter((x) => x.options);
    for (const it of pChoice) { const s = it.options.findIndex((o) => o.id === it.correctId); pSlots[s] = (pSlots[s] || 0) + 1; }
    ok(Math.max(...Object.values(pSlots)) / pChoice.length <= 0.4, `recovery content ${id}: practice slots balanced <=40%`);
    const teachText = lesson.steps.map((s) => s.titleAr + ' ' + s.bodyAr).join(' ');
    ok(!/(?<![\u0621-\u064A\u0671])ا[\u064B-\u0652]?ل/.test(teachText), `recovery content ${id}: hamzat wasl U+0671 in teach text`);
    const usedKeys = [];
    for (const s of lesson.steps) { ok(s.fallbackVisual && s.fallbackVisual.kind, `recovery content ${id}: teach fallbackVisual`); usedKeys.push(...s.audioKeys); }
    for (const p of lesson.practice) { ok(p.skillTag && p.scaffold && p.scaffold.workedExampleStep, `recovery content ${id}: practice scaffold`); if (p.audioKey) usedKeys.push(p.audioKey); }
    ok(usedKeys.every((k) => clipKeys.has(k)), `recovery content ${id}: every audioKey exists in clips.ts`);
    ok(usedKeys.every((k) => lesson.assets.audioKeys.includes(k)), `recovery content ${id}: audioKeys declared in assets`);
    if (lesson.subject === 'math') {
      const displayFields = new Set(['titleAr', 'objectiveAr', 'bodyAr', 'promptAr', 'labelAr', 'messageAr', 'wordAr', 'explanationAr']);
      const texts = [];
      (function walk(node) {
        if (Array.isArray(node)) { node.forEach(walk); return; }
        if (node && typeof node === 'object') {
          for (const [k, v] of Object.entries(node)) {
            if (displayFields.has(k) && typeof v === 'string') texts.push(v);
            else if (k === 'items' && Array.isArray(v)) v.forEach((x) => { if (typeof x === 'string') texts.push(x); });
            else walk(v);
          }
        }
      })(lesson);
      ok(texts.every((t) => !/[0-9]/.test(t)), 'recovery content ma: no Western digits in display text');
      ok(bank.filter((it) => it.kind === 'produce-quantity').length >= 4, 'recovery content ma: produce-quantity items >= 4');
      ok(bank.every((it) => it.explanationAr && it.explanationAr.length > 0), 'recovery content ma: explanationAr on every bank item');
      ok(choiceItems.every((it) => it.options.every((o) => o.id === it.correctId || o.errorTag)), 'recovery content ma: errorTag on every distractor');
    }
  }
}

// ---- Audio Studio (Round 2): queue, takes, approval gate, timing editor, ZIP ----
{
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const studio = require('/tmp/ha-test/audioStudio.js');
  const timing = require('/tmp/ha-test/timingEditor.js');
  const zip = require('/tmp/ha-test/studioZip.js');
  const wordSync = require('/tmp/ha-test/wordSync.js');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/content/studio/sample-manifest.json'), 'utf8'));

  // Manifest contract: 153 clips, group counts, no Quran, spot letters.
  const mv = studio.validateStudioManifest(manifest);
  eq(mv.ok, true, `studio manifest valid (${mv.problems.join('; ')})`);
  eq(manifest.clips.length, 153, 'studio manifest: 153 clips');
  eq(manifest.spotLetters.length, 12, 'studio manifest: 12 spot letters');
  const nasheed = manifest.clips.find((c) => c.group === 'nasheed1');
  eq(nasheed.appKey, 'poem_ar-u1-l1_v1', 'studio manifest: nasheed targets poem_ar-u1-l1_v1');
  eq(nasheed.recordText, 'فِي مُسَائِي فِي صَبَاحِي فِي غُدُوِّي وَرَوَاحِي', 'studio manifest: nasheed text verbatim from book');
  eq(studio.isSpotLetter(manifest, manifest.clips.find((c) => c.letter === 'ض')), true, 'studio: ض is a spot letter');
  // Quran guard rejects a poisoned manifest.
  const poisoned = JSON.parse(JSON.stringify(manifest));
  poisoned.clips[0].key = 'quran_sample_1';
  eq(studio.validateStudioManifest(poisoned).ok, false, 'studio: Quran clip in queue is rejected');

  // Ordered batches: 4 harakat (21 each) + 2 madd (24) + 2 carrier (10) + nasheed.
  const batches = studio.buildBatches(manifest);
  eq(batches.length, 9, 'studio batches: 9 sittings');
  deepEq(batches.map((b) => b.clips.length), [21, 21, 21, 21, 24, 24, 10, 10, 1], 'studio batches: sizes 21/24/10/1');
  eq(batches.flatMap((b) => b.clips).length, 153, 'studio batches cover all clips');
  eq(new Set(batches.flatMap((b) => b.clips.map((c) => c.key))).size, 153, 'studio batches: no clip twice');
  eq(batches[0].clips[0].order, 1, 'studio batches start at order 1');
  eq(batches[8].clips[0].key, 'sample_nasheed_ibtihalat_v1', 'studio batches end with nasheed');

  // Queue progress + next unrecorded.
  let st = {};
  eq(studio.nextUnrecorded(manifest, st).order, 1, 'studio: next unrecorded is #1 on empty state');
  const mkTake = (id, dur = 2000, peak = -12) => ({ id, uri: `file:///studio/${id}.m4a`, durationMs: dur, createdAt: '2026-12-20T20:00:00.000Z', peakDb: peak, likelySilent: studio.isLikelySilent(peak), sizeBytes: 16000 });
  st = studio.addTake(st, manifest.clips[0].key, mkTake('take-1-1'));
  eq(studio.getClipState(st, manifest.clips[0].key).reviewState, 're-recorded', 'studio: first take -> re-recorded');
  eq(studio.nextUnrecorded(manifest, st).order, 2, 'studio: next advances past recorded clip');
  eq(studio.nextUnrecorded(manifest, st, 153).order, 2, 'studio: next wraps to first pending');
  const prog = studio.queueProgress(manifest, st);
  eq(prog.recorded, 1, 'studio progress: 1 recorded');
  eq(prog.awaitingApproval, 1, 'studio progress: 1 awaiting approval');

  // Takes: re-record keeps old selection until explicitly chosen; delete reselects.
  st = studio.addTake(st, manifest.clips[0].key, mkTake('take-2-2'));
  eq(studio.getClipState(st, manifest.clips[0].key).selectedTakeId, 'take-1-1', 'studio: re-record keeps previous selection');
  st = studio.selectTake(st, manifest.clips[0].key, 'take-2-2');
  eq(studio.selectedTake(st, manifest.clips[0].key).id, 'take-2-2', 'studio: explicit select works');
  st = studio.deleteTake(st, manifest.clips[0].key, 'take-2-2');
  eq(studio.selectedTake(st, manifest.clips[0].key).id, 'take-1-1', 'studio: deleting selected falls back to remaining take');

  // Approval gate: never without listening, never from wrong state.
  const noListen = studio.approveClip(st, manifest.clips[0].key, { listened: false, nowIso: '2026-12-20T21:00:00.000Z' });
  eq(noListen.ok, false, 'studio approval: refused without listening');
  eq(studio.getClipState(noListen.state, manifest.clips[0].key).reviewState, 're-recorded', 'studio approval: state unchanged on refusal');
  const approved = studio.approveClip(st, manifest.clips[0].key, { listened: true, nowIso: '2026-12-20T21:00:00.000Z' });
  eq(approved.ok, true, 'studio approval: listened approval succeeds');
  deepEq(studio.locallyApprovedAppKeys(manifest, approved.state), ['ar_sound_01'], 'studio approval: appKey listed as locally approved');
  const again = studio.approveClip(approved.state, manifest.clips[0].key, { listened: true, nowIso: '2026-12-20T21:05:00.000Z' });
  eq(again.ok, false, 'studio approval: double approval refused');
  // New take after approval drops back to re-recorded (approval never carries over).
  const retaken = studio.addTake(approved.state, manifest.clips[0].key, mkTake('take-3-3'));
  eq(studio.getClipState(retaken, manifest.clips[0].key).reviewState, 're-recorded', 'studio: new take after approval needs fresh approval');
  eq(studio.getClipState(retaken, manifest.clips[0].key).reviewedAt, null, 'studio: stale review stamp cleared');
  // Redo flow.
  const redo = studio.requestRedo(st, manifest.clips[0].key, { nowIso: '2026-12-20T21:10:00.000Z', note: 'المد قصير' });
  eq(studio.getClipState(redo.state, manifest.clips[0].key).status, 'needs-redo', 'studio redo: status needs-redo');
  eq(studio.getClipState(redo.state, manifest.clips[0].key).reviewState, 'needs-correction', 'studio redo: lifecycle needs-correction');
  eq(studio.approvalQueue(manifest, redo.state).length, 0, 'studio redo: leaves approval queue');

  // Recording rules: auto-stop, metering, silence.
  eq(studio.maxDurationMs(manifest.clips[0]), 6000, 'studio: short clips auto-stop at 6s');
  eq(studio.maxDurationMs(nasheed), 30000, 'studio: nasheed auto-stops at 30s');
  eq(studio.shouldAutoStop(nasheed, 31000, true), false, 'studio: extended nasheed stops manually');
  eq(studio.shouldAutoStop(manifest.clips[0], 31000, true), true, 'studio: extension never applies to short clips');
  eq(studio.meteringLevel(-60), 0, 'studio meter: -60dB = empty');
  eq(studio.meteringLevel(0), 1, 'studio meter: 0dB = full');
  eq(studio.levelVerdict(-0.5), 'clipping', 'studio level: near 0dB = clipping');
  eq(studio.levelVerdict(-40), 'quiet', 'studio level: -40dB = quiet');
  eq(studio.isLikelySilent(-50), true, 'studio level: -50dB = likely silent');
  eq(studio.levelVerdict(null), 'unknown', 'studio level: no metering = unknown, not a verdict');

  // Storage limits: 200MB cap, warn at 80%, free-space gate.
  eq(studio.STUDIO_CAP_BYTES, 200 * 1024 * 1024, 'studio storage: 200MB cap');
  const bigState = { x: { ...studio.emptyClipState(), takes: [{ ...mkTake('big'), sizeBytes: 170 * 1024 * 1024 }], selectedTakeId: 'big' } };
  eq(studio.storageStatus(bigState).level, 'warn', 'studio storage: 170MB warns');
  const fullState = { x: { ...studio.emptyClipState(), takes: [{ ...mkTake('big'), sizeBytes: 201 * 1024 * 1024 }], selectedTakeId: 'big' } };
  eq(studio.storageStatus(fullState).level, 'full', 'studio storage: over cap = full');
  eq(studio.canRecord(fullState, 10 * 1024 * 1024).ok, false, 'studio storage: full studio blocks recording');
  eq(studio.canRecord({}, 1024).ok, false, 'studio storage: <5MB free blocks recording');
  eq(studio.canRecord({}, null).ok, true, 'studio storage: unknown free space does not block');
  eq(studio.takeBytes({ ...mkTake('est'), sizeBytes: null, durationMs: 3000 }), 24000, 'studio storage: 3s take estimates 24KB at 64kbps');

  // Export: selected takes only, sample-key filenames, lifecycle labels.
  const exp = studio.buildStudioExport(manifest, approved.state, '2026-12-20T22:00:00.000Z');
  eq(exp.clips.length, 1, 'studio export: only selected takes');
  eq(exp.clips[0].file, 'sample_haraka_01_fatha.m4a', 'studio export: file named by sample key');
  eq(exp.clips[0].lifecycle, 'approved', 'studio export: approved lifecycle travels');
  eq(studio.buildStudioExport(manifest, st, '2026-12-20T22:00:00.000Z').clips[0].lifecycle, 're-recorded', 'studio export: unapproved stays re-recorded');
  const marked = studio.markExported(approved.state, exp);
  eq(studio.getClipState(marked, manifest.clips[0].key).status, 'exported', 'studio export: markExported stamps status');

  // Persistence round-trip + hostile payload sanitization.
  const roundTrip = studio.deserializeStudioState(studio.serializeStudioState(approved.state));
  deepEq(roundTrip, approved.state, 'studio persistence: clean round-trip is identity');
  const hostile = studio.deserializeStudioState(JSON.stringify({ version: 1, clips: { a: { status: 'hacked', takes: [{ id: 't1', uri: 'file:///x.m4a', durationMs: -5 }, { nope: 1 }], selectedTakeId: 'ghost', reviewState: 'approved-ish' }, b: 'junk' } }));
  eq(hostile.a.status, 'recorded', 'studio persistence: bad status coerced');
  eq(hostile.a.takes.length, 1, 'studio persistence: malformed takes dropped');
  eq(hostile.a.selectedTakeId, 't1', 'studio persistence: ghost selection repaired');
  eq(hostile.a.reviewState, 're-recorded', 'studio persistence: bad review state coerced to re-recorded, never approved');
  eq('b' in hostile, false, 'studio persistence: junk clip dropped');

  // Timing editor: seed labels, tap-to-set, nudge clamps, loud count failure.
  const exact = 'فِي مُسَائِي فِي صَبَاحِي فِي غُدُوِّي وَرَوَاحِي';
  const seed = timing.seedTimings('poem_ar-u1-l1_v1', exact, 7000);
  eq(seed.words.length, 7, 'timing seed: 7 words from exact text');
  eq(seed.words.every((w) => w.alignmentStatus === 'estimated'), true, 'timing seed: labeled estimated, not approved');
  eq(seed.reviewStatus, 'needs_review', 'timing seed: needs_review');
  const tapped = timing.tapSetWordStart(seed, 2, 2500);
  eq(tapped.words[2].startMs, 2500, 'timing tap: word start pinned to playhead');
  eq(tapped.words[2].alignmentStatus, 'needs_review', 'timing tap: manual edit labeled needs_review');
  eq(tapped.words[1].endMs <= 2500, true, 'timing tap: previous word end follows, no overlap');
  eq(timing.tapSetWordStart(seed, 99, 100), null, 'timing tap: bad index refused');
  eq(timing.normalizePositionMs(2.16, 4.1), 2160, 'timing position: native seconds -> ms');
  eq(timing.normalizePositionMs(2164.9, 4.1), 2165, 'timing position: web milliseconds detected via duration');
  eq(timing.normalizePositionMs(0, 0), 0, 'timing position: zero stays zero');
  const nudged = timing.nudgeBoundary(tapped, 2, 'start', -50);
  eq(nudged.words[2].startMs, 2450, 'timing nudge: -50ms applied');
  const clamped = timing.nudgeBoundary(seed, 0, 'start', -5000);
  eq(clamped.words[0].startMs, 0, 'timing nudge: clamps at 0');
  eq(timing.checkTimingSave(tapped, exact).ok, true, 'timing save: valid manual timing passes');
  const short = { ...seed, words: seed.words.slice(0, 6) };
  const shortCheck = timing.checkTimingSave(short, exact);
  eq(shortCheck.ok, false, 'timing save: word-count mismatch refused loudly');
  ok(shortCheck.problemsAr.length > 0, 'timing save: Arabic problem explained');
  const noListenT = timing.approveTimings(tapped, exact, { listened: false });
  eq(noListenT.ok, false, 'timing approval: refused without listening');
  eq(noListenT.timings.reviewStatus, 'needs_review', 'timing approval: stays needs_review on refusal');
  const okT = timing.approveTimings(tapped, exact, { listened: true });
  eq(okT.ok, true, 'timing approval: listened approval succeeds');
  eq(okT.timings.words.every((w) => w.alignmentStatus === 'approved'), true, 'timing approval: words approved only via listening');
  eq(wordSync.validateTimings(okT.timings, wordSync.splitDisplayWords(exact)).ok, true, 'timing approval: passes wordSync validation');
  eq(timing.buildTimingExport({ audioId: 'poem_ar-u1-l1_v1', exactText: exact, timings: short, updatedAt: '' }).ok, false, 'timing export: mismatched timing never exports');
  ok(timing.timingEvidenceLabelAr(seed).includes('تقديري'), 'timing labels: seed called estimated in Arabic');
  ok(timing.timingEvidenceLabelAr(okT.timings).includes('معتمد'), 'timing labels: approved labeled as Fariss-approved');
  const ovRound = timing.deserializeTimingOverrides(timing.serializeTimingOverrides({ poem_ar_u1: { audioId: 'poem_ar_u1', exactText: exact, timings: okT.timings, updatedAt: '2026-12-20T22:00:00.000Z' } }));
  eq(ovRound.poem_ar_u1.timings.words.length, 7, 'timing overrides: round-trip keeps words');

  // ZIP writer: CRC32 vector + structure.
  eq(zip.crc32(zip.utf8Encode('123456789')), 0xcbf43926, 'zip: CRC32 check vector');
  const z = zip.buildZip([{ name: 'sample_haraka_01_fatha.m4a', data: zip.utf8Encode('fake-audio') }, { name: 'studio-export.json', data: zip.utf8Encode('{}') }], '2026-12-20T22:00:00.000Z');
  eq(z[0], 0x50, 'zip: starts with PK');
  eq(z[z.length - 22], 0x50, 'zip: EOCD signature present');
  eq(z[z.length - 22 + 10] + (z[z.length - 22 + 11] << 8), 2, 'zip: EOCD counts 2 entries');
  eq(Buffer.from(z).includes('sample_haraka_01_fatha.m4a'), true, 'zip: entry name stored verbatim');
  deepEq([...zip.base64ToBytes(zip.bytesToBase64(zip.utf8Encode('أبطال')))], [...zip.utf8Encode('أبطال')], 'zip: base64 round-trip on Arabic bytes');

  // Registry + platform contracts.
  const cd = require('/tmp/ha-test/childData.js');
  eq(cd.specForKey('ha.audioStudio.v1').category, 'parent-audit', 'registry: studio index is parent-audit');
  eq(cd.specForKey('ha.audioStudio.v1').wipeOnProgressReset, false, 'registry: studio survives progress reset');
  eq(cd.specForKey('ha.audioStudio.v1').wipeOnFullWipe, true, 'registry: studio erased on full wipe');
  eq(cd.specForKey('ha.timingsOverride.v1').exportInBackup, true, 'registry: timing overrides export in backup');
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  eq(appJson.expo.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'), false, 'app.json: RECORD_AUDIO no longer blocked');
  const audioPlugin = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-audio');
  ok(typeof audioPlugin[1].microphonePermission === 'string' && audioPlugin[1].microphonePermission.length > 10, 'app.json: Arabic microphone permission text set');

  // PIN gates: every studio screen + «اقرأ للطفل» stay behind ParentPinGate.
  for (const f of ['app/parent-studio.tsx', 'app/parent-studio-record.tsx', 'app/parent-studio-approvals.tsx', 'app/parent-studio-timing.tsx']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    ok(src.includes('ParentPinGate') && src.includes('requireFreshAuth'), `${f}: behind fresh-auth PIN gate`);
  }
  const readToChild = fs.readFileSync(path.join(root, 'src/components/recovery/ReadToChild.tsx'), 'utf8');
  ok(readToChild.includes('ParentPinGate') && readToChild.includes('requireFreshAuth'), 'اقرأ للطفل remains PIN-gated with fresh auth');
  // Child surfaces never import the studio.
  for (const f of ['app/home.tsx', 'app/index.tsx', 'app/recovery/index.tsx']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    eq(/parent-studio|audioStudio/.test(src), false, `${f}: child surface does not reference the studio`);
  }
  // Mic permission is requested only from studio code.
  const studioSrc = ['app/parent-studio.tsx', 'app/parent-studio-record.tsx', 'src/components/studio/useStudio.ts']
    .map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  ok(studioSrc.includes('requestRecordingPermissionsAsync'), 'studio: mic permission requested inside studio flow');
  const speakSrc = fs.readFileSync(path.join(root, 'src/audio/speak.ts'), 'utf8');
  eq(speakSrc.includes('requestRecordingPermissionsAsync'), false, 'studio: child playback path never requests mic');
}

// ---- SECURITY_REAUDIT_002 fixes M-A/M-B/M-C/M-D/M-J (Role 4) ----
{
  const ps = require('/tmp/ha-test/parentSession.js');
  const cd = require('/tmp/ha-test/childData.js');
  const fs = require('fs'); const path = require('path');
  const root = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

  // M-A: no export is authorized before the «مسح» confirmation, and the
  // commit plan is export-then-wipe as ONE uncancellable sequence.
  deepEq(ps.forgotWipeSteps('', true), [], 'M-A: no steps before wipe confirmation');
  deepEq(ps.forgotWipeSteps('امسح', true), [], 'M-A: wrong word authorizes nothing');
  deepEq(ps.forgotWipeSteps('مسح', true), ['export', 'wipe'], 'M-A: confirmed commit exports then wipes');
  deepEq(ps.forgotWipeSteps(' مسح ', false), ['wipe'], 'M-A: wipe-only commit has no export step');
  const gateSrc = read('src/components/ParentPinGate.tsx');
  ok(gateSrc.includes('forgotWipeSteps'), 'M-A: gate plans the commit via forgotWipeSteps');
  eq(gateSrc.includes('doExportFirst'), false, 'M-A: no standalone export-first path remains');
  eq(gateSrc.includes('صدّر نسخة احتياطية أولًا'), false, 'M-A: no export-then-cancel button remains');
  ok(gateSrc.includes('تصدير ثم مسح فورًا'), 'M-A: atomic export+wipe action labeled');
  ok(gateSrc.includes('isWipeConfirmText(wipeText) && !committing'), 'M-A: commit control hidden until confirmed and while committing');
  ok(gateSrc.includes('if (!session.unlocked)') && gateSrc.includes('void refreshMode()'), 'M-A: relock re-derives gate mode (no setup-form PIN overwrite after lock)');

  // M-B: import is a true full replace — backup-covered keys absent
  // from the backup are cleared; security/system/unregistered survive.
  const present = cd.backupPresentKeys(['owned'], { arabic: 'ar-stories-l1', math: null, english: null });
  ok(present.has('profile') && present.has('mastery') && present.has('owned'), 'M-B: core + extra keys present');
  ok(present.has('placement:arabic') && !present.has('placement:math'), 'M-B: only non-null placements present');
  const device = ['profile', 'mastery', 'owned', 'expression-ar-u1-l1', 'recoveryProgressV1',
    'placement:arabic', 'placement:math', 'placementResult:math', 'round2.fluencyRecords',
    'parentPin', 'pinGuard', 'storageVersion', 'parentPreview', 'recoveryCacheV1', 'unknownFutureKey'];
  const cleared = cd.selectImportClearKeys(device, present);
  for (const k of ['expression-ar-u1-l1', 'recoveryProgressV1', 'placement:math', 'placementResult:math', 'round2.fluencyRecords']) {
    ok(cleared.includes(k), `M-B: stale ${k} cleared on import`);
  }
  for (const k of ['profile', 'mastery', 'owned', 'placement:arabic', 'parentPin', 'pinGuard', 'storageVersion', 'parentPreview', 'recoveryCacheV1', 'unknownFutureKey']) {
    ok(!cleared.includes(k), `M-B: ${k} not cleared on import`);
  }
  const storeSrc = read('src/storage/childDataStore.ts');
  ok(storeSrc.includes('selectImportClearKeys') && storeSrc.includes('clearedKeys'), 'M-B: storage import clears absent registry keys');
  const progressSrc = read('src/storage/progress.ts');
  ok(progressSrc.includes("removeItem('profile')") && progressSrc.includes("removeItem('settings')"), 'M-B: absent core fields removed, not left stale');

  // M-C: activity touch is wired and throttled; idle is activity-based.
  eq(ps.shouldTouchSession(ps.lockedSession(), 999999), false, 'M-C: locked session never touches');
  eq(ps.shouldTouchSession(ps.unlockSession(0), ps.TOUCH_THROTTLE_MS - 1), false, 'M-C: touch throttled inside window');
  eq(ps.shouldTouchSession(ps.unlockSession(0), ps.TOUCH_THROTTLE_MS), true, 'M-C: touch allowed after throttle');
  const active = ps.touchSession(ps.unlockSession(0), 100000);
  eq(ps.relockReason(active, { appState: 'active', nowMs: 210000 }), null, 'M-C: active parent survives past 120s from unlock');
  eq(ps.relockReason(active, { appState: 'active', nowMs: 220000 }), 'idle', 'M-C: 120s without activity still relocks');
  eq(ps.relockReason(active, { appState: 'background', nowMs: 110000 }), 'background', 'M-C: background still relocks immediately');
  const sessSrc = read('src/components/ParentSession.tsx');
  ok(sessSrc.includes('shouldTouchSession') && sessSrc.includes("'pointerdown'") && sessSrc.includes("'keydown'"), 'M-C: web activity listeners wired to touch');
  ok(gateSrc.includes('onTouchStart={session.touch}'), 'M-C: parent-area touches wired to session.touch');

  // M-D: fluency attribution is session-derived; observer is PIN-gated.
  eq(ps.parentObservedBy(ps.unlockSession(0)), 'parent', 'M-D: unlocked session attributes parent');
  eq(ps.parentObservedBy(ps.lockedSession()), null, 'M-D: locked session attributes nobody');
  const fluSrc = read('src/components/FluencyObserver.tsx');
  ok(fluSrc.includes('ParentPinGate'), 'M-D: FluencyObserver behind ParentPinGate');
  ok(fluSrc.includes('session.observedBy()'), 'M-D: observedBy derived from session');
  eq(fluSrc.includes("observedBy: 'parent' as const"), false, 'M-D: no hardcoded parent attribution');
  ok(fluSrc.includes('لم يُسجَّل القياس'), 'M-D: relocked save records nothing');

  // M-J (UI): attribution card states ar_name_16 honestly.
  const parentSrc = read('app/parent.tsx');
  ok(parentSrc.includes('ar_name_16'), 'M-J: attribution card names ar_name_16');
  ok(parentSrc.includes('ليس من مجموعة MIT'), 'M-J: card states taa clip is not part of the MIT set');
  ok(parentSrc.includes('بانتظار فارس'), 'M-J: card states taa clip is pending Fariss');
  ok(parentSrc.includes('مصدره غير موثّق'), 'M-J: card states taa source is unverified');
}

// ---- Machine-verified Quran trial playback (director decision, bypass rule) ----
{
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const gate = require('/tmp/ha-test/audioGate.js');
  const rp = require('/tmp/ha-test/recoveryProgress.js');

  // Usability: machine-verified is Quran-only and never equals approved.
  eq(gate.clipUsability('quran_091_001', true, 'machine-verified'), 'machine-verified-quran', 'mv-quran: verified reciter clip usability');
  eq(gate.clipUsability('quran_091_001', true, 'approved'), 'approved', 'mv-quran: human-approved reciter clip stays approved');
  eq(gate.clipUsability('quran_091_001', true, 'pending'), 'blocked-quran-unverified', 'mv-quran: pending recitation is blocked everywhere');
  eq(gate.clipUsability('quran_091_001', true, 'needs-fix'), 'blocked-quran-unverified', 'mv-quran: needs-fix recitation is blocked');
  eq(gate.clipUsability('quran_091_001', true, 'replaced-pending-review'), 'blocked-quran-unverified', 'mv-quran: replaced recitation blocked until re-verified/approved');
  eq(gate.clipUsability('ar_sound_02', true, 'machine-verified'), 'machine-verified', 'gate-fix: machine-verified human recording usable in trial (2026-12-21)');
  eq(gate.clipUsability('ar_sound_02', true, 'replaced-pending-review'), 'pending', 'gate-fix: replacement alone is not convergence — replaced clip stays pending until evidence recorded');
  eq(gate.clipUsability('ar_name_16', true, 'pending'), 'pending', 'gate-fix: held taa clip stays pending (never trial-playable in Recovery)');
  ok(gate.lessonAudioAllowed('machine-verified', 'trial'), 'gate-fix: trial allows machine-verified');
  ok(!gate.lessonAudioAllowed('machine-verified', 'approved-only'), 'gate-fix: approved-only still excludes machine-verified (not human approval)');
  ok(gate.lessonAudioAllowed('machine-verified', 'legacy-trial'), 'gate-fix: legacy surfaces play machine-verified clips');
  ok(!gate.lessonAudioAllowed('pending', 'trial'), 'gate-fix: trial still excludes unverified pending clips');
  eq(gate.lessonAudioAllowed('blocked-text-mismatch', 'trial'), false, 'gate-fix: text-mismatch poem clips stay blocked in trial');
  eq(gate.MACHINE_VERIFIED_LABEL_AR, 'تحقق آلي — اعتماد فارس النهائي عند عودته', 'gate-fix: machine-verified label wording exact');
  eq(gate.MACHINE_VERIFIED_PARTIAL_LABEL_AR, 'تحقق آلي جزئي — اعتماد فارس النهائي عند عودته', 'gate-fix: partial label wording exact');
  eq(gate.isMachineVerifiedQuran('ar_sound_02', 'machine-verified'), false, 'mv-quran: status meaningless off quran_ keys');
  eq(gate.isClipBlocked('blocked-quran-unverified'), true, 'mv-quran: unverified Quran counts as blocked');

  // Lesson modes: trial admits machine-verified Quran; approved-only does not.
  eq(gate.lessonAudioAllowed('machine-verified-quran', 'trial'), true, 'mv-quran: plays in trial lessons');
  eq(gate.lessonAudioAllowed('machine-verified-quran', 'approved-only'), false, 'mv-quran: does not pass the final approved-only gate');
  eq(gate.lessonAudioAllowed('pending', 'trial'), false, 'mv-quran: trial mode keeps non-Quran pending unusable');
  eq(gate.lessonAudioAllowed('blocked-quran-unverified', 'legacy-trial'), false, 'mv-quran: unverified Quran never plays on legacy surfaces');
  eq(gate.lessonAudioAllowed('blocked-quran-unverified', 'trial'), false, 'mv-quran: unverified Quran never plays in trial lessons');
  eq(gate.charterState('machine-verified'), 'pending', 'mv-quran: charter lifecycle never reads machine-verified as approved');

  // Label constant is the exact director-decision wording.
  eq(rp.QURAN_MACHINE_VERIFIED_LABEL_AR, 'تحقق آلي — قبول فارس معلّق', 'mv-quran: trial label wording exact');

  // Test records carry the honest audioMode.
  const bank = Array.from({ length: 30 }, (_, i) => ({ id: `mv-${i}`, skillTag: `t${i % 3}`, correctId: 'a', options: [{ id: 'a' }, { id: 'b' }] }));
  const items = rp.selectTestItems(bank, 10, { seed: 3 });
  const store = rp.emptyStore();
  const out = rp.recordTest(store, { skillId: 'is-quran-ash-shams', kind: 'test-a', answers: items.map((it) => ({ itemId: it.id, chosenId: 'a', correct: true })), passScore: 9, bankVersion: 1, audioMode: 'machine-verified-audio', appVersion: '0.3.0', now: new Date('2026-12-20T22:00:00+02:00') }, 3);
  eq(out.record.audioMode, 'machine-verified-audio', 'mv-quran: test record stores machine-verified-audio, not approved-audio');

  // Data: 15 Ash-Shams ayah clips + the independent basmala clip
  // (Fariss 2026-12-21 «البسملة مقطع مستقل») machine-verified, nothing else.
  const review = JSON.parse(fs.readFileSync(path.join(root, 'src/audio/review-status.json'), 'utf8'));
  const mvKeys = Object.entries(review.statuses).filter(([, v]) => v === 'machine-verified').map(([k]) => k);
  // Gate fix 2026-12-21: machine-verified = 16 reciter clips (15 ayahs +
  // basmala) + 27 human letter-name clips (ar_name_16 stays pending:
  // TTS, undocumented source) + 80 Qaida slices recorded
  // machine-verified with slice evidence.
  const mvQuran = mvKeys.filter((k) => k.startsWith('quran_'));
  eq(mvQuran.length, 16, 'mv-quran data: exactly 16 machine-verified reciter clips (15 ayahs + basmala)');
  const mvNames = mvKeys.filter((k) => k.startsWith('ar_name_'));
  eq(mvNames.length, 27, 'gate-fix data: 27 machine-verified letter-name clips');
  ok(!mvKeys.includes('ar_name_16'), 'gate-fix data: ar_name_16 (TTS, undocumented) not machine-verified');
  ok(mvKeys.every((k) => k.startsWith('quran_091_') || k === 'quran_basmala' || k.startsWith('ar_name_') || k.startsWith('ar_haraka_') || k.startsWith('ar_sound_')), 'gate-fix data: machine-verified only on reciter + letter-name + Qaida clips');
  eq(mvKeys.length, 123, 'gate-fix data: 123 machine-verified clips (16 reciter + 27 letter names + 80 Qaida)');
  const qaidaManifest = JSON.parse(fs.readFileSync(path.join(root, 'src/audio/qaida-manifest.json'), 'utf8'));
  const qaidaKeys = Object.keys(qaidaManifest.winners || {});
  eq(qaidaKeys.length, 80, 'gate-fix data: 80 Qaida winner slices in manifest');
  ok(qaidaKeys.every((k) => review.statuses[k] === 'machine-verified'), 'gate-fix data: every Qaida slice recorded machine-verified');
  // Evidence discipline: every non-Quran machine-verified clip carries
  // a per-clip evidence entry; qaaf is partial with ASR «فف» disclosed;
  // ar_name_16 held evidence explains the pending state.
  const mvNonQuran = mvKeys.filter((k) => !k.startsWith('quran_'));
  eq(mvNonQuran.length, 107, 'gate-fix data: 107 non-Quran machine-verified clips (27 letter names + 80 Qaida)');
  ok(mvNonQuran.every((k) => review.evidence && review.evidence[k] && review.evidence[k].source && (review.evidence[k].asr || review.evidence[k].checks)), 'gate-fix data: every non-Quran machine-verified clip has source + ASR/checks evidence');
  ok(mvNonQuran.every((k) => String(review.evidence[k].label || '').includes('اعتماد فارس النهائي')), 'gate-fix data: every evidence label states Fariss final acceptance pending (never human-approved)');
  eq(review.evidence.ar_name_21.partial, true, 'gate-fix data: qaaf flagged partial machine verification');
  ok(JSON.stringify(review.evidence.ar_name_21.asr.readings).includes('فف'), 'gate-fix data: qaaf ASR «فف» disclosed in evidence');
  eq(review.statuses.ar_name_16, 'pending', 'gate-fix data: ar_name_16 stays pending/held');
  eq(review.evidence.ar_name_16.held, true, 'gate-fix data: ar_name_16 held evidence recorded');
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'src/audio/clip-meta.json'), 'utf8'));
  const metaByKey = Object.fromEntries(meta.clips.map((e) => [e.key, e]));
  for (const k of mvQuran) {
    const e = metaByKey[k];
    ok(e && e.reciter && e.sourceUrl && e.terms && e.machineVerified && e.sha256, `mv-quran data: ${k} carries reciter attribution + verification evidence + hash`);
    eq(e.reviewStatus, 'machine-verified', `mv-quran data: clip-meta mirrors status for ${k}`);
  }
  for (const k of mvNames) {
    const e = metaByKey[k];
    ok(e && /human|Qaida Noorania/i.test(String(e.voice || '')), `gate-fix data: ${k} is a documented human recording`);
  }
  // Basmala: independent official-reciter clip quran_basmala (Fariss
  // 2026-12-21) — verified like an ayah clip, never a spliced quran_091_000.
  const clipsTs = fs.readFileSync(path.join(root, 'src/audio/clips.ts'), 'utf8');
  eq(clipsTs.includes('quran_091_000'), false, 'mv-quran data: no spliced basmala clip (quran_091_000 absent)');
  ok(clipsTs.includes('"quran_basmala": require('), 'mv-quran data: independent basmala clip quran_basmala present');
  const basmalaMeta = metaByKey.quran_basmala;
  ok(basmalaMeta && basmalaMeta.subcategory === 'basmala' && basmalaMeta.reciter.includes('العفاسي'), 'mv-quran data: basmala clip is Alafasy recitation');
  eq(basmalaMeta.text, 'ب\u0650س\u0652م\u0650 ٱلل\u0651\u064eه\u0650 ٱلر\u0651\u064eح\u0652م\u064e\u0670ن\u0650 ٱلر\u0651\u064eح\u0650يم\u0650', 'mv-quran data: basmala text is Tanzil 1:1 (byte-equal, Tanzil shadda-fatha order)');
  const qManifest = JSON.parse(fs.readFileSync(path.join(root, 'src/audio/QURAN_AUDIO_MANIFEST.json'), 'utf8'));
  const qmBasmala = qManifest.clips.find((e) => e.key === 'quran_basmala');
  ok(qmBasmala && qmBasmala.sha256 === basmalaMeta.sha256 && qmBasmala.reciter && qmBasmala.terms, 'mv-quran data: manifest basmala entry matches clip-meta hash + attribution');

  // Lesson is-1-h1: trial label, reciter meta everywhere, basmala header only.
  const lesson = JSON.parse(fs.readFileSync(path.join(root, 'src/content/recovery/lessons/is-1-h1.json'), 'utf8'));
  eq(lesson.trialLabelAr, 'تحقق آلي — قبول فارس معلّق', 'mv-quran lesson: trial label present');
  eq(lesson.audioSource, 'quran-reciter', 'mv-quran lesson: reciter source');
  eq(lesson.version, 3, 'mv-quran lesson: version bumped for basmala independent clip');
  ok(lesson.steps.every((s) => s.audioSource === 'quran-reciter' && s.reciter && s.reciter.reciterAr.includes('العفاسي')), 'mv-quran lesson: every step carries Alafasy reciter meta');
  ok(lesson.practice.filter((p) => p.audioKey).every((p) => p.audioSource === 'quran-reciter' && p.reciter), 'mv-quran lesson: practice audio is reciter-only with meta');
  eq(lesson.steps.filter((s) => s.basmalaAr).length, 1, 'mv-quran lesson: basmala header on first step only');
  ok(lesson.steps.every((s) => !(s.audioKeys || []).some((k) => k.includes('basmala') || k === 'quran_091_000')), 'mv-quran lesson: basmala key never inside ayah audioKeys');
  eq(lesson.steps[0].basmalaAudioKey, 'quran_basmala', 'mv-quran lesson: first step plays independent basmala clip at lesson start');
  ok(lesson.steps.slice(1).every((s) => !s.basmalaAudioKey), 'mv-quran lesson: basmala audio only on first step');
  ok(lesson.steps.every((s) => !((s.visual && s.visual.ayahs) || []).some((a) => a.text.startsWith('بِسْمِ'))), 'mv-quran lesson: basmala never numbered among ayahs');
  ok(lesson.parentTipAr.includes('تحقق آلي — قبول فارس معلّق'), 'mv-quran lesson: parent tip states trial status honestly');
  eq(lesson.parentTipAr.includes('يظهر بعد اعتماد'), false, 'mv-quran lesson: stale pre-trial parent tip removed');
  deepEq([...lesson.assets.audioKeys].sort(), [...mvQuran].sort(), 'mv-quran lesson: declared audio = the 16 verified reciter clips (15 ayahs + basmala)');

  // UI wiring: label + attribution render on the lesson screen path.
  const gateBtn = fs.readFileSync(path.join(root, 'src/components/recovery/AudioGateButton.tsx'), 'utf8');
  ok(gateBtn.includes('QURAN_MACHINE_VERIFIED_LABEL_AR') && gateBtn.includes('quranAttributionAr'), 'mv-quran UI: step button renders trial label + attribution');
  ok(gateBtn.includes('clipMachineVerified'), 'mv-quran UI: playableKeys consults machine verification');
  const lessonScreen = fs.readFileSync(path.join(root, 'app/recovery/lesson/[id].tsx'), 'utf8');
  ok(lessonScreen.includes('trialBanner') && lessonScreen.includes('machine-verified-audio'), 'mv-quran UI: lesson screen banner + honest audioMode');
  ok(lessonScreen.includes('BasmalaAudioButton') && lessonScreen.includes('basmalaAudioKey'), 'mv-quran UI: lesson screen renders basmala playback at lesson start');
  ok(lessonScreen.includes('CC BY 3.0'), 'mv-quran UI: Tanzil CC BY 3.0 attribution visible on Quran steps');
  ok(gateBtn.includes('BasmalaAudioButton') && gateBtn.includes('playableKeys'), 'mv-quran UI: basmala button rides the same Quran gate');
  const conn = fs.readFileSync(path.join(root, 'app/recovery/connection.tsx'), 'utf8');
  ok(conn.includes('RECOVERY_AUDIO_MODE') && conn.includes('canUseInLesson(key, RECOVERY_AUDIO_MODE)'), 'gate-fix UI: connection screen counts audio via build-flag gate mode');
  const approval = fs.readFileSync(path.join(root, 'src/audio/approval.ts'), 'utf8');
  ok(approval.includes('isMachineVerifiedQuranClip'), 'mv-quran wiring: approval module exposes machine-verified check');
  ok(approval.includes('RECOVERY_AUDIO_MODE') && approval.includes('IS_TRIAL_BUILD'), 'gate-fix wiring: Recovery gate mode derives from the trial build flag');
  ok(approval.includes('isPartialMachineVerifiedClip') && approval.includes('machineVerifiedLabelAr'), 'gate-fix wiring: partial-aware trial label exposed');
  // 2026-12-21 audio outage guard: speak/clips must be STATIC imports
  // on every child playback path (dynamic import chunks were emitted
  // unreferenced from entry → asyncRequire dead → silent taps), and
  // failures must log instead of dying in .catch(()=>undefined).
  const hooksSrc = fs.readFileSync(path.join(root, 'src/components/hooks.ts'), 'utf8');
  ok(hooksSrc.includes("import * as speak from '../audio/speak'"), 'outage-fix: hooks statically imports speak');
  ok(!hooksSrc.includes("import('../audio/speak')"), 'outage-fix: hooks has no dynamic speak import');
  ok(hooksSrc.includes('logAudioFailure'), 'outage-fix: hooks logs speak failures (no silent catch)');
  const pacSrc = fs.readFileSync(path.join(root, 'src/components/recovery/playApprovedClip.ts'), 'utf8');
  ok(pacSrc.includes("from 'expo-audio'") && pacSrc.includes("from '../../audio/clips'"), 'outage-fix: playApprovedClip static expo-audio + clips');
  ok(!pacSrc.split('\n').some((l) => !l.trim().startsWith('//') && /\bimport\s*\(/.test(l)), 'outage-fix: playApprovedClip has no dynamic imports');
  ok(pacSrc.includes('logAudioFailure'), 'outage-fix: playApprovedClip logs failures');
  ok(!gateBtn.includes("import('./playApprovedClip')"), 'outage-fix: AudioGateButton statically imports playApprovedClip');
  const speakSrc = fs.readFileSync(path.join(root, 'src/audio/speak.ts'), 'utf8');
  ok(speakSrc.includes("require('expo-speech')") && !speakSrc.includes("from 'expo-speech'"), 'outage-fix: expo-speech behind guarded require (static speak import cannot crash web)');
  ok(speakSrc.includes('export function logAudioFailure'), 'outage-fix: speak exports logAudioFailure');
  const layoutSrc = fs.readFileSync(path.join(root, 'app/_layout.tsx'), 'utf8');
  ok(!layoutSrc.includes("import('../src/audio/speak')"), 'outage-fix: _layout no dynamic speak import');
  const versionSrc = fs.readFileSync(path.join(root, 'src/version.ts'), 'utf8');
  ok(versionSrc.includes('IS_TRIAL_BUILD = true'), 'gate-fix wiring: this build is flagged trial (approved-only path preserved for final builds)');
  ok(gateBtn.includes('RECOVERY_AUDIO_MODE') && gateBtn.includes('stepMachineVerifiedLabelAr'), 'gate-fix UI: step button uses build-flag gate + honest machine-verified label');
  ok(lessonScreen.includes('usesMachineVerifiedAudio') && lessonScreen.includes('machineVerifiedLabel'), 'gate-fix UI: lesson screen banners machine-verified audio on non-Quran lessons too');
  for (const k of mvNonQuran) {
    const e = metaByKey[k];
    ok(e && e.machineVerified && e.reviewStatus === 'machine-verified', `gate-fix data: clip-meta mirrors machine-verified + evidence note for ${k}`);
  }
  // Regression guard (found by headless lesson check): the status
  // whitelist in getClipReviewStatus must pass machine-verified through,
  // or the gate silently sees 'pending' and blocks verified recitation.
  const reviewStatusSrc = fs.readFileSync(path.join(root, 'src/audio/reviewStatus.ts'), 'utf8');
  ok(/getClipReviewStatus[\s\S]{0,400}machine-verified/.test(reviewStatusSrc), 'mv-quran wiring: getClipReviewStatus whitelists machine-verified');
}

// ---- QA Round 2 regression (QA-012/013/014): a child must never be trapped ----
{
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const guards = require('/tmp/ha-test/recoveryGuards.js');
  const { practiceRenderMode, isPlayableItem, harakaTargetIndex, bigLetterIsTarget, scatterRects, countRectOverlaps } = guards;

  // QA-012 unit: empty/absent pairs can never select the pairs board.
  eq(practiceRenderMode({ kind: 'match-pairs', pairs: [], options: [{ id: 'o1' }, { id: 'o2' }], correctId: 'o2' }), 'options', 'QA-012: empty pairs falls back to options');
  eq(practiceRenderMode({ kind: 'match-pairs', options: [{ id: 'o1' }, { id: 'o2' }], correctId: 'o1' }), 'options', 'QA-012: absent pairs falls back to options');
  eq(practiceRenderMode({ kind: 'match-pairs', pairs: [] }), 'invalid', 'QA-012: empty pairs + no options = invalid (skipped, never shown)');
  eq(practiceRenderMode({ kind: 'match-pairs', pairs: [{ id: 'a', glyph: 'ب' }] }), 'invalid', 'QA-012: single pair = invalid');
  eq(practiceRenderMode({ kind: 'match-pairs', pairs: [{ id: 'a', glyph: 'ب' }, { id: 'b', glyph: 'ت' }] }), 'pairs', 'QA-012: two renderable pairs = pairs board');
  eq(practiceRenderMode({ kind: 'tap-target', options: [{ id: 'o1' }, { id: 'o2' }], correctId: 'o9' }), 'invalid', 'QA-012: correctId outside options = invalid');
  eq(practiceRenderMode({ kind: 'produce-quantity', target: 5 }), 'produce', 'QA-012: produce with target = playable');

  // QA-012 end-to-end simulation over the real lesson data: teach (4) ->
  // practice (6, each completable) -> Test A (10 answerable bank items).
  const lessonsDir = path.join(root, 'src/content/recovery/lessons');
  const index = JSON.parse(fs.readFileSync(path.join(lessonsDir, 'index.json'), 'utf8'));
  const simulateLesson = (lid) => {
    const lesson = JSON.parse(fs.readFileSync(path.join(lessonsDir, `${lid}.json`), 'utf8'));
    const bank = JSON.parse(fs.readFileSync(path.join(lessonsDir, lesson.assessment.bankFile), 'utf8')).bank;
    eq(lesson.steps.length, 4, `${lid}: 4 teach steps`);
    eq(lesson.practice.length, 6, `${lid}: 6 practice items`);
    let traps = 0;
    for (const item of lesson.practice) {
      const mode = practiceRenderMode(item);
      if (mode === 'invalid') traps++;
      if (mode === 'options') ok(item.options.some((o) => o.id === item.correctId), `${lid}/${item.id}: correct option reachable`);
      if (mode === 'pairs') ok(item.pairs.length >= 2, `${lid}/${item.id}: pairs board non-empty`);
    }
    eq(traps, 0, `${lid}: 0 practice traps`);
    const playableBank = bank.filter((it) => isPlayableItem(it));
    eq(playableBank.length, bank.length, `${lid}: every bank item playable (${bank.length})`);
    ok(playableBank.length >= 10, `${lid}: Test A can draw 10 answerable items`);
    return { lesson, bank };
  };
  const ar = simulateLesson('ar-f01');
  const ma = simulateLesson('ma-f01');
  for (const lid of index.lessons) {
    if (lid !== 'ar-f01' && lid !== 'ma-f01') simulateLesson(lid);
  }
  // The two original trap items complete via their authored options.
  const arP3 = ar.lesson.practice.find((p) => p.id === 'p3');
  const maP6 = ma.lesson.practice.find((p) => p.id === 'p6');
  eq(practiceRenderMode(arP3), 'options', 'QA-012: ar-f01 p3 completes via options (was 0-cell trap)');
  eq(practiceRenderMode(maP6), 'options', 'QA-012: ma-f01 p6 completes via options (was 0-cell trap)');

  // QA-014: visual.target resolves to a lit card that matches the answer.
  const HARAKA_MARKS = { fatha: 'َ', kasra: 'ِ', damma: 'ُ' };
  const checkHarakaTarget = (item, label) => {
    const idx = harakaTargetIndex(item.visual);
    ok(idx >= 0, `QA-014: ${label} target index resolves`);
    const form = item.visual.forms[idx];
    ok(form.includes(HARAKA_MARKS[item.visual.target]), `QA-014: ${label} lit card carries ${item.visual.target}`);
    const correct = item.options.find((o) => o.id === item.correctId);
    eq(correct.glyph, form, `QA-014: ${label} lit card = correct option glyph`);
  };
  checkHarakaTarget(ar.lesson.practice.find((p) => p.id === 'p4'), 'ar p4');
  for (const bid of ['ar-f01-A-H1', 'ar-f01-A-H2', 'ar-f01-A-H3', 'ar-f01-B-H1', 'ar-f01-B-H3']) {
    checkHarakaTarget(ar.bank.find((b) => b.id === bid), bid);
  }
  eq(bigLetterIsTarget(arP3.visual), true, 'QA-014: ar p3 big-letter is the lit model');
  eq(bigLetterIsTarget(ar.bank.find((b) => b.id === 'ar-f01-B-D4').visual), true, 'QA-014: B-D4 big-letter is the lit model');

  // QA-013: every scattered visual renders with zero overlapping cells
  // at every box width the UI can choose (240..320).
  const scattered = [];
  const walk = (o) => {
    if (o && typeof o === 'object') {
      if (o.kind === 'count-objects' && o.layout === 'scattered' && Array.isArray(o.positions)) scattered.push(o);
      Object.values(o).forEach(walk);
    }
  };
  for (const lid of index.lessons) {
    const lesson = JSON.parse(fs.readFileSync(path.join(lessonsDir, `${lid}.json`), 'utf8'));
    walk(lesson);
    walk(JSON.parse(fs.readFileSync(path.join(lessonsDir, lesson.assessment.bankFile), 'utf8')));
  }
  ok(scattered.length >= 100, `QA-013: scattered visuals under test (${scattered.length})`);
  for (const boxW of [240, 280, 320]) {
    let overlaps = 0;
    for (const v of scattered) overlaps += countRectOverlaps(scatterRects(v.positions, boxW, boxW));
    eq(overlaps, 0, `QA-013: 0 overlapping scatter cells at box ${boxW}px`);
  }
  // F9 contract on the data itself: pairwise distance ≥0.15, x-span ≤0.85.
  for (const v of scattered) {
    const xs = v.positions.map((p) => p[0]);
    ok(Math.max(...xs) - Math.min(...xs) <= 0.85, 'QA-013/F9: scattered x-span ≤0.85');
    for (let i = 0; i < v.positions.length; i++) {
      for (let j = i + 1; j < v.positions.length; j++) {
        const d = Math.hypot(v.positions[i][0] - v.positions[j][0], v.positions[i][1] - v.positions[j][1]);
        ok(d >= 0.15, 'QA-013/F9: scattered pairwise distance ≥0.15');
      }
    }
  }
}


// ---- Scout Round 6: phonics games (decodability-checked config) ----
{
  const shared = require('/tmp/ha-test/phonicsGamesShared.js');
  const hunt = require('/tmp/ha-test/audioLetterHunt.js');
  const feed = require('/tmp/ha-test/syllableFeed.js');
  const streak = require('/tmp/ha-test/decodableStreak.js');
  const fsR6 = require('fs');
  const pathR6 = require('path');
  const repoR6 = pathR6.join(__dirname, '..');
  const cfg = JSON.parse(fsR6.readFileSync(pathR6.join(repoR6, 'src/content/phonics-games.json'), 'utf8'));
  const decodable = JSON.parse(fsR6.readFileSync(pathR6.join(repoR6, 'scripts/decodability/decodable-words.json'), 'utf8'));
  const review = JSON.parse(fsR6.readFileSync(pathR6.join(repoR6, 'src/audio/review-status.json'), 'utf8'));
  const approvedKeys = new Set(Object.entries(review.statuses).filter(([, v]) => v === 'approved').map(([k]) => k));
  const decodableByLevel = {};
  for (const lv of ['1', '2', '3', '4']) decodableByLevel[lv] = (decodable[`words:${lv}`] || []).map((r) => r.word);
// ---- config gate: RTL, tap targets, honest audio, decodable-only words ----
const problems = shared.validateGamesConfig(cfg, decodableByLevel, approvedKeys);
eq(problems.length, 0, `config problems: ${JSON.stringify(problems.slice(0, 5))}`);
eq(cfg.direction, 'rtl');
ok(cfg.minTapTargetDp >= 48, 'tap targets >= 48dp');
ok(cfg.letters.every((l) => l.sound.tapTargetDp >= 48), 'sound buttons >= 48dp');
const pendingLetters = cfg.letters.filter((l) => l.sound.audioState === 'recording-pending');
ok(pendingLetters.every((l) => l.sound.pendingLabelAr === 'قيد التسجيل'), 'pending clips honestly labeled');
ok(cfg.letters.every((l) => l.sound.audioState !== 'approved' || approvedKeys.has(l.sound.clipKey)),
  'no clip claims approval it does not have');
for (const [lv, words] of Object.entries(cfg.wordsByLevel)) {
  const allowed = new Set(decodableByLevel[lv]);
  ok(words.every((w) => allowed.has(w.word)), `level ${lv} words all decodability-checked`);
  ok(words.length >= 6, `level ${lv} has a full round of words`);
}

// ---- syllable join normalization (shadda split) ----
eq(shared.normalizeSyllableJoin('بَطْطَة'), 'بَطَّة');
eq(shared.normalizeSyllableJoin('بَاب'), 'بَاب');

// ---- Game 1: letter hunt ----
const huntRound = hunt.buildHuntRound(cfg, 42);
eq(huntRound.length, 6, 'hunt round has 6 items');
ok(huntRound.every((i) => i.options.length === 4), 'hunt: 4 options each');
ok(huntRound.every((i) => i.options.filter((o) => o.id === i.correctId).length === 1), 'hunt: exactly one correct');
ok(huntRound.every((i) => i.options.every((o) => o.tapTargetDp >= 48)), 'hunt: options >= 48dp');
ok(huntRound.every((i) => i.mode === 'visual' || shared.soundPlayable(i.sound)),
  'hunt: audio mode only with an approved clip');
ok(huntRound.every((i) => i.visualPrompt.length > 0), 'hunt: no-audio completion path always present');
const huntRound2 = hunt.buildHuntRound(cfg, 42);
eq(JSON.stringify(huntRound.map((i) => i.itemKey)), JSON.stringify(huntRound2.map((i) => i.itemKey)),
  'hunt: seeded rounds are deterministic');
{ // position balance over many rounds
  const counts = [0, 0, 0, 0];
  for (let seed = 1; seed <= 60; seed++) {
    for (const item of hunt.buildHuntRound(cfg, seed)) {
      counts[item.options.findIndex((o) => o.id === item.correctId)]++;
    }
  }
  const total = counts.reduce((a, b) => a + b, 0);
  ok(counts.every((c) => c / total <= 0.4), `hunt: correct-position balance <=40% (${counts})`);
}
{ // perfect player earns the star; random player does not
  const ev = [];
  for (const item of hunt.buildHuntRound(cfg, 7)) {
    const st = hunt.newHuntState(item);
    ev.push(hunt.tapHunt(st, item.correctId));
  }
  ok(ev.every((e) => e && e.firstTapCorrect), 'hunt: perfect taps recorded');
  eq(shared.scoreRound(ev).star, true, 'hunt: perfect round earns star');
  // Random-player simulation over 300 seeded rounds: stars must stay rare
  // (chance first-touch is 1/4 per item; P(star) by luck is ~4%).
  let randomStars = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const rand = shared.mulberry32(seed * 7919);
    const evR = [];
    for (const item of hunt.buildHuntRound(cfg, seed)) {
      const st = hunt.newHuntState(item);
      let e = null;
      while (!e) e = hunt.tapHunt(st, item.options[Math.floor(rand() * item.options.length)].id);
      evR.push(e);
    }
    if (shared.scoreRound(evR).star) randomStars++;
  }
  ok(randomStars / 300 <= 0.08, `hunt: random player star rate ${randomStars}/300 <= 8%`);
  const st = hunt.newHuntState(huntRound[0]);
  eq(hunt.tapHunt(st, 'd0'), null, 'hunt: wrong tap retries, no evidence yet');
  const e2 = hunt.tapHunt(st, huntRound[0].correctId);
  eq(e2.firstTapCorrect, false, 'hunt: retry is not first-touch');
}

// ---- Game 2: syllable feed ----
for (const level of [1, 2, 3, 4]) {
  const round = feed.buildFeedRound(cfg, 11, level);
  eq(round.length, 6, `feed L${level}: 6 items`);
  for (const item of round) {
    ok(item.solution.length >= 2, `feed L${level}: multi-syllable words`);
    ok(item.tiles.every((t) => t.tapTargetDp >= 48), `feed L${level}: tiles >= 48dp`);
    const st = feed.newFeedState(item);
    let ev = null;
    for (const id of item.solution) ev = feed.tapTile(st, id);
    ok(ev && ev.firstTapCorrect, `feed L${level}: clean build of «${item.word.word}»`);
    eq(shared.normalizeSyllableJoin(feed.builtSoFar(st)),
      shared.normalizeSyllableJoin(item.word.vocalized), `feed L${level}: tiles rebuild the word`);
  }
}
{ // wrong tile first: mistake counted, word still completable
  const item = feed.buildFeedRound(cfg, 3, 1)[0];
  const st = feed.newFeedState(item);
  const wrong = item.tiles.find((t) => t.id !== item.solution[0]);
  eq(feed.tapTile(st, wrong.id), null, 'feed: wrong tile does not place');
  let ev = null;
  for (const id of item.solution) ev = feed.tapTile(st, id);
  eq(ev.firstTapCorrect, false, 'feed: mistake breaks first-touch');
  eq(ev.retries, 1, 'feed: mistake counted once');
}

// ---- Game 3: decodable streak ----
for (const level of [1, 2, 3, 4]) {
  const round = streak.buildStreakRound(cfg, 5, level);
  eq(round.length, 6, `streak L${level}: 6 items`);
  ok(round.every((i) => /[\u064B-\u0652]/.test(i.vocalized)), `streak L${level}: words shown vocalized`);
  const allowed = new Set(decodableByLevel[String(level)]);
  ok(round.every((i) => allowed.has(i.plain)), `streak L${level}: only decodable words`);
}
{
  const st = streak.newStreakState(streak.buildStreakRound(cfg, 5, 1));
  while (!streak.streakRoundDone(st)) streak.tapStreak(st, st.items[st.index].correctId);
  eq(st.bestStreak, 6, 'streak: perfect run reaches 6');
  ok(st.milestones.includes(3) && st.milestones.includes(6), 'streak: milestones fire');
  eq(shared.scoreRound(st.evidence).star, true, 'streak: perfect round earns star');
  const st2 = streak.newStreakState(streak.buildStreakRound(cfg, 5, 1));
  streak.tapStreak(st2, st2.items[0].correctId);
  const wrong = st2.items[1].options.find((o) => o.id !== st2.items[1].correctId);
  streak.tapStreak(st2, wrong.id);
  eq(st2.streak, 0, 'streak: wrong tap breaks the streak');
  streak.tapStreak(st2, st2.items[1].correctId);
  eq(st2.evidence[1].firstTapCorrect, false, 'streak: recovered item is not first-touch');
}



  // transfer binding: phonics-feed is measurable (games never grant mastery)
  const gt = require('/tmp/ha-test/gameTransfer.js');
  ok(gt.GAME_SKILLS['phonics-feed'], 'R6: phonics-feed bound to measurable skills');
  eq(gt.GAME_SKILLS['phonics-feed'].transferSkillId, 'ar-blending');
  const tt = gt.buildTransferTest('phonics-feed', 42);
  ok(tt.pre.length >= 3 && tt.post.length >= 3, 'R6: transfer pre/post items build');
}

console.log(`ENGINE TESTS OK — ${passed} assertions, ${mathCases} generated math cases verified`);
