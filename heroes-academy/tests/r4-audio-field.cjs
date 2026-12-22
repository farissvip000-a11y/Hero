// Round-4 workstream A tests: audio review + field-test engines.
// Compile first: npx tsc src/engine/audioReview.ts src/engine/fieldTest.ts
//   --module commonjs --target es2020 --outDir /tmp/ha-r4
// Run: node tests/r4-audio-field.cjs
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let passed = 0;
function eq(actual, expected, msg) { assert.strictEqual(actual, expected, msg); passed++; }
function ok(cond, msg) { assert.ok(cond, msg); passed++; }
function deepEq(actual, expected, msg) { assert.deepStrictEqual(actual, expected, msg); passed++; }

const AR = require('/tmp/ha-r4/audioReview.js');
const FT = require('/tmp/ha-r4/fieldTest.js');
const groupsData = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'src', 'audio', 'review-groups.json'), 'utf8'),
);
const groups = groupsData.groups;

// ---- review-groups.json integrity ----
eq(groups.length, 8, '8 review groups');
ok(groupsData.totalUniqueKeys >= 751, 'at least 751 unique core keys (curriculum may add)');
const uniqueKeys = new Set(groups.flatMap((g) => g.clips.map((c) => c.key)));
eq(uniqueKeys.size, groupsData.totalUniqueKeys, 'unique keys in groups sum to total');
eq(groups.reduce((s, g) => s + g.clips.length, 0), groupsData.totalEntries, 'entry counts sum to totalEntries');
ok(groups.every((g) => g.clips.length === g.declaredCount), 'each group matches its declared count');
ok(groups.every((g) => g.clips.every((c) => c.key && c.expectedText)), 'every clip has key + expectedText');

// ---- progress math ----
let state = {};
const firstGroup = groups[0];
let p = AR.groupProgress(firstGroup, state);
eq(p.total, firstGroup.clips.length, 'group total');
eq(p.pending, p.total, 'all pending initially');
eq(p.percentReviewed, 0, '0% reviewed initially');

const k0 = firstGroup.clips[0].key;
const k1 = firstGroup.clips[1].key;
state = AR.applyVerdict(state, k0, 'approved', { reviewer: 'مراجع ١', nowIso: '2026-12-19T10:00:00Z' });
state = AR.applyVerdict(state, k1, 'rejected', { reason: 'short-madd', note: 'المد قصير', reviewer: 'مراجع ١', nowIso: '2026-12-19T10:01:00Z' });
p = AR.groupProgress(firstGroup, state);
eq(p.approved, 1, 'one approved');
eq(p.rejected, 1, 'one rejected');
eq(p.reviewed, 2, 'two reviewed');
eq(p.pending, p.total - 2, 'pending reduced by two');
eq(p.percentReviewed, Math.round((2 / p.total) * 1000) / 10, 'percentReviewed math');
eq(p.percentApproved, Math.round((1 / p.total) * 1000) / 10, 'percentApproved math');

const total = AR.totalProgress(groups, state);
eq(total.total, groupsData.totalUniqueKeys, 'total progress counts unique keys only');
eq(total.reviewed, 2, 'total reviewed');

// verdict change + reason clearing on approve
state = AR.applyVerdict(state, k1, 'approved', { nowIso: '2026-12-19T10:02:00Z' });
eq(AR.getReview(state, k1).reason, null, 'approving clears the reason');
eq(AR.getReview(state, k1).reviewedAt, '2026-12-19T10:02:00Z', 'reviewedAt recorded');
state = AR.applyVerdict(state, k1, 'rejected', { reason: 'confusable-letter', note: 'س/ص', nowIso: '2026-12-19T10:03:00Z' });

// ---- queue order: harakat first (owner defect report) ----
const fresh = {};
const first = AR.nextUnreviewed(groups, fresh);
eq(AR.clipPriorityTier(first.clip.key), 0, 'global queue starts with a harakat clip');
ok(/^ar_haraka_|^ph_ph-(tanween|shadda|sukoon)-|^haraka_/.test(first.clip.key), 'first queued clip is harakat: ' + first.clip.key);
eq(AR.clipPriorityTier('ar_haraka_02_fatha'), 0, 'fatha is tier 0');
eq(AR.clipPriorityTier('ar_haraka_02_shadda'), 0, 'shadda is tier 0');
eq(AR.clipPriorityTier('ar_sound_02'), 1, 'letter sound is tier 1');
eq(AR.clipPriorityTier('ar_letter_02'), 1, 'letter name clip is tier 1');
eq(AR.clipPriorityTier('ar_haraka_02_maddAlif'), 2, 'madd is tier 2');
eq(AR.clipPriorityTier('ar_word_001'), 3, 'words are tier 3');
const ordered = AR.orderedClips(groups);
const tiers = ordered.map((e) => AR.clipPriorityTier(e.clip.key));
ok(tiers.every((t, i) => i === 0 || tiers[i - 1] <= t), 'global order is non-decreasing by tier');
eq(AR.groupsByPriority(groups)[0].id, 'group-2', 'harakat group listed first');
eq(AR.groupsByPriority(groups)[1].id, 'group-1', 'letter-sound group listed second');

// group-scoped queue + skip/wrap with afterKey
const gFirst = AR.nextUnreviewed(groups, fresh, { groupId: groups[0].id });
eq(gFirst.clip.key, groups[0].clips[0].key, 'group queue starts at its first clip');
let q = AR.applyVerdict(fresh, groups[0].clips[0].key, 'approved', {});
const second = AR.nextUnreviewed(groups, q, { groupId: groups[0].id, afterKey: groups[0].clips[0].key });
eq(second.clip.key, groups[0].clips[1].key, 'auto-advance moves to next clip');
const skipped = AR.nextUnreviewed(groups, q, { groupId: groups[0].id, afterKey: groups[0].clips[1].key });
eq(skipped.clip.key, groups[0].clips[2].key, 'skip moves forward');
let allButOne = {};
for (const c of groups[0].clips.slice(2)) allButOne = AR.applyVerdict(allButOne, c.key, 'approved', {});
const wrapped = AR.nextUnreviewed(groups, allButOne, { groupId: groups[0].id, afterKey: groups[0].clips[groups[0].clips.length - 1].key });
eq(wrapped.clip.key, groups[0].clips[0].key, 'queue wraps to skipped clip at start');
let g0done = {};
for (const c of groups[0].clips) g0done = AR.applyVerdict(g0done, c.key, 'approved', {});
eq(AR.nextUnreviewed(groups, g0done, { groupId: groups[0].id }), null, 'finished group returns null');
eq(AR.clipPriorityTier(AR.nextUnreviewed(groups, g0done).clip.key), 0, 'global queue still starts at harakat after group 1 done');

// ---- «نبرة غلط» reason ----
const reasonCodes = Object.keys(AR.REASON_LABELS_AR);
eq(reasonCodes[0], 'wrong-tone', 'نبرة غلط is the first reason chip');
eq(AR.REASON_LABELS_AR['wrong-tone'], 'نبرة غلط', 'wrong-tone label');
deepEq(reasonCodes, ['wrong-tone', 'weak-voice', 'short-madd', 'confusable-letter', 'unclear', 'speed', 'other'], 'reason set and order');
const legacy = AR.deserializeReviewState(JSON.stringify({ version: 1, reviewer: '', reviews: { x: { key: 'x', verdict: 'rejected', reason: 'wrong-pronunciation', note: '', reviewer: '', reviewedAt: '2026-12-19T09:00:00Z' } } }));
eq(legacy.reviews.x.reason, 'wrong-tone', 'legacy wrong-pronunciation migrates to wrong-tone');

// ---- pronunciation card ----
const cardFatha = AR.pronunciationCard({ key: 'ar_haraka_02_fatha', expectedText: 'بَ' });
eq(cardFatha.diacritized, 'بَ', 'fatha card shows بَ');
eq(cardFatha.letterName, 'باء', 'fatha card letter name');
eq(AR.pronunciationCard({ key: 'ar_haraka_02_kasra', expectedText: 'بِ' }).diacritized, 'بِ', 'kasra card');
eq(AR.pronunciationCard({ key: 'ar_haraka_02_sukun', expectedText: 'بْ' }).diacritized, 'بْ', 'sukun card');
eq(AR.pronunciationCard({ key: 'ar_sound_02', expectedText: '' }).diacritized, 'بَ', 'sound card derives fatha form');
eq(AR.pronunciationCard({ key: 'ar_letter_03', expectedText: 'تاء، تفاحة' }).letterName, 'تاء', 'letter card name');

// ---- regenerated clips ----
const regenKey = groups[0].clips[10].key;
const regenGroups = AR.applyRegenerated(groups, { [regenKey]: '2026-12-19T12:00:00Z' });
const regenClip = regenGroups[0].clips[10];
eq(regenClip.regenerated, true, 'regenerated flag applied');
let regenState = AR.applyVerdict({}, regenKey, 'approved', { reviewedAt: undefined, nowIso: '2026-12-19T10:00:00Z' });
eq(AR.effectiveVerdict(regenState, regenClip), 'pending', 'pre-regeneration verdict resets to pending');
regenState = AR.applyVerdict(regenState, regenKey, 'approved', { nowIso: '2026-12-19T13:00:00Z' });
eq(AR.effectiveVerdict(regenState, regenClip), 'approved', 'post-regeneration re-listen verdict stands');
const regenFirst = AR.nextUnreviewed(regenGroups, {}, { groupId: groups[0].id });
eq(regenFirst.clip.key, regenKey, 'regenerated clip jumps to front of its group queue');
const regenProgress = AR.groupProgress(regenGroups[0], AR.applyVerdict({}, regenKey, 'approved', { nowIso: '2026-12-19T10:00:00Z' }));
eq(regenProgress.approved, 0, 'stale approval does not count in progress');
eq(regenProgress.pending, regenProgress.total, 'regenerated clip counts as pending');
const normalized = AR.normalizeRegeneratedData({ regeneratedAt: '2026-12-19T12:00:00Z', keys: ['a', 'b'] });
deepEq(normalized, { a: '2026-12-19T12:00:00Z', b: '2026-12-19T12:00:00Z' }, 'array keys normalize with file timestamp');
deepEq(AR.normalizeRegeneratedData(null), {}, 'missing regenerated data -> empty');
deepEq(AR.normalizeRegeneratedData({ keys: { x: '2026-12-19T01:00:00Z' } }), { x: '2026-12-19T01:00:00Z' }, 'per-key timestamps normalize');

// ---- bundled merge ----
const merged = AR.mergeWithBundled({}, { a: 'approved', b: 'needs-fix', c: 'pending', d: 'replaced-pending-review' });
eq(AR.getReview(merged, 'a').verdict, 'approved', 'bundled approved seeds state');
eq(AR.getReview(merged, 'b').verdict, 'needs-fix', 'bundled needs-fix seeds state');
eq(AR.getReview(merged, 'c').verdict, 'pending', 'bundled pending stays pending');
eq(AR.getReview(merged, 'd').verdict, 'pending', 'replaced-pending-review means unreviewed');
const localWins = AR.mergeWithBundled(AR.applyVerdict({}, 'a', 'rejected', { reason: 'unclear' }), { a: 'approved' });
eq(AR.getReview(localWins, 'a').verdict, 'rejected', 'local verdict wins over bundled');

// ---- rejected queue + exports ----
const queue = AR.rejectedQueue(groups, state);
eq(queue.length, 1, 'one rejected entry');
eq(queue[0].key, k1, 'rejected key');
eq(queue[0].reason, 'confusable-letter', 'rejected reason code');
eq(queue[0].reasonAr, 'حرف ملتبس', 'rejected reason Arabic label');
ok(queue[0].expectedText.length > 0, 'rejected entry carries expected text');
const rejectedJson = JSON.parse(AR.exportRejectedJson(groups, state));
eq(rejectedJson.items.length, 1, 'JSON export has the rejected item');
eq(rejectedJson.items[0].reasonAr, 'حرف ملتبس', 'JSON export contains the reason');
const report = AR.exportArabicReport(groups, state, { reviewer: 'مراجع ١', dateAr: '2026-12-19' });
ok(report.includes('تقرير مراجعة الصوت'), 'Arabic report title');
ok(report.includes(k1), 'Arabic report lists rejected key');
ok(report.includes('حرف ملتبس'), 'Arabic report lists the reason');
ok(report.includes(String(groupsData.totalUniqueKeys)), 'Arabic report shows total');

// ---- audio review serialization round-trip ----
const serialized = AR.serializeReviewState(state, 'مراجع ١');
const restored = AR.deserializeReviewState(serialized);
eq(restored.reviewer, 'مراجع ١', 'reviewer round-trips');
deepEq(restored.reviews[k1], state[k1], 'verdict round-trips exactly');
eq(AR.deserializeReviewState(null).reviews && Object.keys(AR.deserializeReviewState(null).reviews).length, 0, 'null payload -> empty');
eq(Object.keys(AR.deserializeReviewState('not json').reviews).length, 0, 'garbage payload -> empty');
const tampered = AR.deserializeReviewState(JSON.stringify({ version: 1, reviewer: 5, reviews: { x: { verdict: 'bogus', reason: 'nope' } } }));
eq(tampered.reviews.x.verdict, 'pending', 'unknown verdict sanitized to pending');
eq(tampered.reviews.x.reason, null, 'unknown reason sanitized to null');

// ---- field test: scenarios + session lifecycle ----
eq(FT.GUIDED_SCENARIOS.length, 5, '4 FIELD-TEST scenarios + free');
ok(FT.GUIDED_SCENARIOS.slice(0, 4).every((s) => s.tasks.length >= 4), 'guided scenarios have task checklists');

let session = FT.createSession('بطل ١', 'scenario-a', '2026-12-19T10:00:00Z');
eq(session.childId, 'بطل ١', 'pseudonym stored');
eq(session.tasks.length, 5, 'scenario-a has 5 guided tasks');
eq(session.dateISO, '2026-12-19', 'session date');

session = FT.logTask(session, session.tasks[0].id, { outcome: 'hinted', hintLevel: 2, errors: 3, durationSec: 120 }, 180);
session = FT.logTask(session, session.tasks[1].id, { outcome: 'independent', hintLevel: 0, errors: 0, durationSec: 60 }, 300);
session = FT.logTask(session, session.tasks[2].id, { outcome: 'independent', hintLevel: 0, errors: 1, durationSec: 90 }, 420);
session = FT.logTask(session, session.tasks[3].id, { outcome: 'failed', hintLevel: 3, errors: 5, durationSec: 200 }, 700);
session = { ...session, observations: { ...session.observations, understoodInstructions: true, understoodVia: 'audio', helpRequests: 4, fatigueSigns: true, fatigueAtMinute: 11 } };

const sum = FT.summarizeSession(session);
eq(sum.totalTasks, 5, 'summary total tasks');
eq(sum.loggedTasks, 4, 'summary logged tasks');
eq(sum.independentCount, 2, 'summary independent count');
eq(sum.hintedCount, 1, 'summary hinted count');
eq(sum.failedCount, 1, 'summary failed count');
eq(sum.independentPercent, 50, 'independent % = 2/4');
eq(sum.totalHints, 5, 'total hints = 2+0+0+3');
eq(sum.totalErrors, 9, 'total errors = 3+0+1+5');
eq(sum.totalDurationSec, 470, 'total duration');
eq(sum.timeToFirstSuccessSec, 180, 'first success = earliest hinted/independent offset');
eq(sum.helpRequests, 4, 'help requests from observations');

const emptySum = FT.summarizeSession(FT.createSession('بطل ٢', 'free', '2026-12-19T11:00:00Z'));
eq(emptySum.independentPercent, 0, 'no logged tasks -> 0%');
eq(emptySum.timeToFirstSuccessSec, null, 'no success -> null first-success');

session = FT.addTask(session, 'قراءة كلمة من لافتة');
eq(session.tasks.length, 6, 'custom task added');
session = FT.finishSession(session, '2026-12-19T10:20:00Z');
eq(session.endedAt, '2026-12-19T10:20:00Z', 'session finished');

const arReport = FT.exportSessionArabic(session);
ok(arReport.includes('تقرير تجربة ميدانية'), 'Arabic field report title');
ok(arReport.includes('بطل ١'), 'report uses pseudonym');
ok(arReport.includes('50%'), 'report shows independent %');
ok(arReport.includes('نجح وحده'), 'report lists independent outcome');
ok(arReport.includes('الصوت'), 'report shows understood-via audio');
const ftJson = JSON.parse(FT.exportSessionJson(session));
eq(ftJson.summary.independentPercent, 50, 'JSON export carries summary');
eq(ftJson.session.tasks.length, 6, 'JSON export carries tasks');

// ---- field test serialization round-trip ----
const ftSerialized = FT.serializeFieldTests([session]);
const ftRestored = FT.deserializeFieldTests(ftSerialized);
eq(ftRestored.sessions.length, 1, 'one session round-trips');
deepEq(ftRestored.sessions[0], session, 'session round-trips exactly');
eq(FT.deserializeFieldTests(null).sessions.length, 0, 'null payload -> no sessions');
eq(FT.deserializeFieldTests('[]').sessions.length, 0, 'wrong shape -> no sessions');
const badSession = FT.deserializeFieldTests(JSON.stringify({ version: 1, sessions: [{ id: 'x', childId: 'y', tasks: [{ id: 't', activityAr: 'a', outcome: 'bogus', hintLevel: 9, errors: -2 }] }] }));
eq(badSession.sessions[0].tasks[0].outcome, null, 'bogus outcome sanitized');
eq(badSession.sessions[0].tasks[0].hintLevel, 0, 'out-of-range hint level sanitized');
eq(badSession.sessions[0].tasks[0].errors, 0, 'negative errors sanitized');

// ---- voice quality (owner rated voice 3/10, 2026-12-19) ----
eq(AR.REASON_LABELS_AR['weak-voice'], 'صوت ضعيف/غير مناسب لطفل', 'weak-voice reason label');
const sample = AR.voiceSampleQueue(groups);
ok(sample.length >= 16 && sample.length <= 32, `voice sample is short (${sample.length})`);
const sampleGroups = new Set(sample.map((e) => e.groupId));
eq(sampleGroups.size, groups.length, 'voice sample covers every group');
eq(new Set(sample.map((e) => e.clip.key)).size, sample.length, 'voice sample keys unique');
let vState = {};
const firstSample = AR.nextVoiceSample(groups, vState);
eq(firstSample.clip.key, sample[0].clip.key, 'voice sample starts at first pick');
vState = AR.applyVerdict(vState, firstSample.clip.key, 'rejected', { reason: 'weak-voice', note: '', reviewer: 't' });
const secondSample = AR.nextVoiceSample(groups, vState, firstSample.clip.key);
ok(secondSample && secondSample.clip.key !== firstSample.clip.key, 'voice sample advances');
const vSummary = AR.voiceQualitySummary(groups, vState);
eq(vSummary.sampled, 1, 'voice summary counts reviewed');
eq(vSummary.weakVoice, 1, 'voice summary counts weak-voice flags');
eq(vSummary.weakVoicePercent, 100, 'voice summary percent');
const rejWithVoice = AR.rejectedQueue(groups, vState);
ok(rejWithVoice.some((e) => e.reasonAr === 'صوت ضعيف/غير مناسب لطفل'), 'rejected queue carries weak-voice reason');

console.log(`R4-A TESTS OK — ${passed} assertions passed`);
