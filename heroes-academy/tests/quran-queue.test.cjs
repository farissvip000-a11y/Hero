// Quran repeat engine + completeness tests (meeting 005, Team 3).
// Run: node tests/quran-queue.test.cjs
// Compiles src/audio/quranQueue.ts headlessly, then tests pure queue
// logic, the player with a mock backend (didJustFinish / safety / stop),
// gate filtering of pending ear-priority ayahs, and in-app completeness
// (283 ayahs + independent basmala, 7 lessons, pending discipline).
const assert = require('assert');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
execSync(
  'npx tsc src/audio/quranQueue.ts --module commonjs --target es2020 ' +
    '--resolveJsonModule --esModuleInterop --skipLibCheck --outDir /tmp/ha-quran-test',
  { cwd: root, stdio: 'pipe' },
);
const q = require('/tmp/ha-quran-test/quranQueue.js');

let passed = 0;
function eq(a, b, msg) { assert.strictEqual(a, b, msg); passed++; }
function deepEq(a, b, msg) { assert.deepStrictEqual(a, b, msg); passed++; }
function ok(c, msg) { assert.ok(c, msg); passed++; }
function throws(fn, msg) { assert.throws(fn, RangeError, msg); passed++; }
const keys = (gen) => [...gen].map((i) => i.key);

// ---- pure queue logic -----------------------------------------------------
deepEq(keys(q.queueForAyah(91, 3, 3)),
  ['quran_091_003', 'quran_091_003', 'quran_091_003'], 'single ayah ×3');
eq(keys(q.queueForAyah(80, 42, 10)).length, 10, 'single ayah ×10');
eq(keys(q.queueForAyah(80, 42, 1)).length, 1, 'single ayah ×1');
deepEq(keys(q.queueForRange(84, 3, 5, 2)),
  ['quran_084_003', 'quran_084_004', 'quran_084_005',
   'quran_084_003', 'quran_084_004', 'quran_084_005'], 'range 3–5 ×2 rounds in order');
{
  const items = [...q.queueForRange(84, 3, 5, 2)];
  deepEq(items.map((i) => [i.round, i.indexInRound]),
    [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3]], 'range round/index counters');
}
throws(() => [...q.queueForRange(84, 5, 3, 1)], 'range from>to rejected');
throws(() => [...q.queueForRange(84, 0, 3, 1)], 'range from<1 rejected');
throws(() => [...q.queueForRange(84, 20, 26, 1)], 'range beyond surah rejected');
throws(() => [...q.queueForAyah(91, 16, 1)], 'ayah beyond surah rejected');
throws(() => [...q.queueForAyah(91, 0, 1)], 'ayah 0 rejected');
throws(() => [...q.queueForAyah(2, 1, 1)], 'non-grade-4 surah rejected');
throws(() => [...q.queueForAyah(91, 1, 0)], 'count 0 rejected');
throws(() => [...q.queueForRange(91, 1, 3, -1)], 'negative rounds rejected');

{
  const surah = [...q.queueForSurah(91, 1)];
  eq(surah.length, 16, 'whole surah = basmala + 15 ayahs');
  eq(surah[0].key, 'quran_basmala', 'basmala first, independent clip');
  eq(surah[1].key, 'quran_091_001', 'ayah 1 after basmala, not glued');
  const loop2 = [...q.queueForSurah(91, 2)];
  eq(loop2.length, 31, 'surah ×2: basmala once at start by default');
  eq(loop2.filter((i) => i.key === 'quran_basmala').length, 1, 'basmala once');
  const each = [...q.queueForSurah(91, 2, { basmala: 'each-round' })];
  eq(each.length, 32, 'basmala each round when requested');
  const none = [...q.queueForSurah(77, 1, { basmala: 'none' })];
  eq(none.length, 50, 'المرسلات 50 ayahs, no basmala mode');
}
{
  // infinite generator: take 7, never materializes
  const gen = q.queueForAyah(83, 1, 'infinite');
  const taken = [];
  for (let i = 0; i < 7; i++) taken.push(gen.next().value.key);
  deepEq(taken, Array(7).fill('quran_083_001'), 'infinite ayah repeat yields on demand');
  const sgen = q.queueForSurah(91, 'infinite');
  let n = 0;
  for (const _ of sgen) { n++; if (n === 40) break; }
  eq(n, 40, 'infinite surah loop yields on demand');
}
{
  // gate filtering: pending ear-priority ayah never enters child queue
  const gate = { isPlayable: (k) => k !== 'quran_077_013' };
  const range = keys(q.queueForRange(77, 11, 15, 1, gate));
  deepEq(range, ['quran_077_011', 'quran_077_012', 'quran_077_014', 'quran_077_015'],
    'pending 77:13 skipped in range, no substitute');
  eq(keys(q.queueForAyah(77, 13, 5, gate)).length, 0, 'pending ayah alone = empty queue');
  eq(keys(q.queueForSurah(78, 1, { isPlayable: (k) => k !== 'quran_078_032' })).length,
    40, 'النبأ surah queue skips pending 78:32 (basmala+39)');
}
eq(q.clipDurationSec('quran_basmala') > 5, true, 'basmala duration registered');
ok(q.clipDurationSec('quran_077_013') > 0, 'priority ayah duration registered');

// ---- player with mock backend ---------------------------------------------
function mockBackend({ hangKeys = new Set() } = {}) {
  const played = [];
  let stopCalls = 0;
  let release = null;
  return {
    played,
    get stopCalls() { return stopCalls; },
    play(key) {
      played.push(key);
      if (hangKeys.has(key)) return new Promise((res) => { release = res; });
      return Promise.resolve(); // didJustFinish immediately
    },
    stop() { stopCalls++; if (release) { const r = release; release = null; r(); } },
  };
}

(async () => {
  {
    const backend = mockBackend();
    const player = new q.QuranQueuePlayer(backend);
    const events = [];
    player.subscribe((e) => events.push(e.type === 'item' ? e.item.key : `done:${e.reason}:${e.played}`));
    const played = await player.play(q.queueForRange(91, 1, 3, 2));
    eq(played, 6, 'player: range ×2 played 6');
    deepEq(backend.played,
      ['quran_091_001', 'quran_091_002', 'quran_091_003',
       'quran_091_001', 'quran_091_002', 'quran_091_003'], 'player: order preserved');
    eq(events[events.length - 1], 'done:finished:6', 'player: done event');
    eq(player.current, null, 'player: current cleared after finish');
  }
  {
    // stop() during a hanging clip prevents the next ayah
    const backend = mockBackend({ hangKeys: new Set(['quran_091_002']) });
    const player = new q.QuranQueuePlayer(backend);
    const done = [];
    player.subscribe((e) => { if (e.type === 'done') done.push(e.reason); });
    const promise = player.play(q.queueForRange(91, 1, 5, 1));
    await new Promise((r) => setTimeout(r, 20));
    eq(player.current.key, 'quran_091_002', 'player: current ayah tracked for highlight');
    player.stop();
    const played = await promise;
    eq(played, 1, 'player: stop during ayah 2 → only ayah 1 completed');
    deepEq(backend.played, ['quran_091_001', 'quran_091_002'], 'player: no ayah after stop');
    ok(done.includes('stopped'), 'player: stopped event emitted');
    eq(player.current, null, 'player: current cleared after stop');
  }
  {
    // infinite loop cut by stop after a few items
    const backend = mockBackend({ hangKeys: new Set(['quran_083_001']) });
    const player = new q.QuranQueuePlayer(backend);
    const promise = player.play(q.queueForAyah(83, 1, 'infinite'));
    await new Promise((r) => setTimeout(r, 20));
    player.stop();
    await promise;
    eq(backend.played.length, 1, 'player: infinite queue stops immediately');
  }
  {
    // backend error → done:error, no throw to UI
    const player = new q.QuranQueuePlayer({
      play: () => Promise.reject(new Error('decode fail')),
      stop: () => {},
    });
    const reasons = [];
    player.subscribe((e) => { if (e.type === 'done') reasons.push(e.reason); });
    const played = await player.play(q.queueForAyah(91, 1, 3));
    eq(played, 0, 'player: error plays 0');
    deepEq(reasons, ['error'], 'player: error event');
  }

  // ---- in-app completeness --------------------------------------------------
  const clipsTs = fs.readFileSync(path.join(root, 'src/audio/clips.ts'), 'utf8');
  const clipKeys = new Set([...clipsTs.matchAll(/"([A-Za-z0-9_\-]+)":\s*require/g)].map((m) => m[1]));
  const expected = { 91: 15, 84: 25, 81: 29, 83: 36, 80: 42, 78: 40, 79: 46, 77: 50 };
  let ayahTotal = 0;
  for (const [surah, count] of Object.entries(expected)) {
    for (let a = 1; a <= count; a++) {
      const key = q.ayahKey(Number(surah), a);
      ok(clipKeys.has(key), `completeness: ${key} in clips.ts`);
      ok(fs.existsSync(path.join(root, 'assets/audio', `${key}.mp3`)), `completeness: ${key}.mp3 on disk`);
      ayahTotal++;
    }
  }
  eq(ayahTotal, 283, 'completeness: 283 ayahs');
  ok(clipKeys.has('quran_basmala'), 'completeness: independent basmala key');

  const meta = JSON.parse(fs.readFileSync(path.join(root, 'src/audio/clip-meta.json'), 'utf8'));
  const quranMeta = meta.clips.filter((c) => c.key.startsWith('quran_'));
  eq(quranMeta.length, 284, 'completeness: 284 clip-meta quran entries');
  ok(quranMeta.every((c) => c.reciter === 'مشاري راشد العفاسي' && c.sourceUrl && c.terms && c.sha256),
    'completeness: every quran clip carries reciter/source/terms/fingerprint');
  const pending = quranMeta.filter((c) => c.reviewStatus === 'pending').map((c) => c.key).sort();
  deepEq(pending, ['quran_077_013', 'quran_078_032', 'quran_079_004'],
    'discipline: exactly the 3 ear-priority ayahs pending');
  ok(quranMeta.filter((c) => c.reviewStatus === 'pending').every((c) => !c.machineVerified),
    'discipline: pending ayahs carry no machineVerified label');
  eq(quranMeta.filter((c) => c.reviewStatus === 'machine-verified').length, 281,
    'discipline: 281 machine-verified (honest label, Fariss ear final)');

  const lessons = {
    'is-1-h1': [91, 15], 'is-1-h2': [84, 25], 'is-1-h3': [81, 29],
    'is-1-h4': [83, 36], 'is-1-h5': [80, 42], 'is-1-t1': [78, 40],
    'is-1-t2': [79, 46], 'is-1-t3': [77, 50],
  };
  for (const [id, [surah, count]] of Object.entries(lessons)) {
    const lesson = JSON.parse(fs.readFileSync(
      path.join(root, `src/content/recovery/lessons/${id}.json`), 'utf8'));
    const ayahs = lesson.steps.flatMap((s) => s.visual.ayahs);
    eq(ayahs.length, count, `lesson ${id}: all ${count} ayahs present`);
    deepEq(ayahs.map((a) => a.n), Array.from({ length: count }, (_, i) => i + 1),
      `lesson ${id}: ayahs sequential 1..${count}`);
    ok(ayahs.every((a) => a.audioKey === q.ayahKey(surah, a.n)),
      `lesson ${id}: ayah audioKeys match surah/ayah`);
    eq(lesson.steps[0].basmalaAudioKey, 'quran_basmala', `lesson ${id}: independent basmala at start`);
    ok(lesson.steps.every((s) => s.reciter && s.reciter.reciterAr === 'مشاري راشد العفاسي'),
      `lesson ${id}: reciter attribution on every step`);
    eq(lesson.trialLabelAr, 'تحقق آلي — قبول فارس معلّق', `lesson ${id}: honest trial label`);
  }
  const subjects = JSON.parse(fs.readFileSync(
    path.join(root, 'src/content/book/subjects.json'), 'utf8'));
  const isl = subjects.subjects.find((s) => s.id === 'islamic');
  const children = isl.units.flatMap((u) => u.lessons.flatMap((l) => l.children || []));
  deepEq(children.map((c) => [c.id, c.status]),
    Object.keys(lessons).map((id) => [id, 'built']),
    'subjects map: 8 surahs built in book order, none coming');

  console.log(`QURAN QUEUE TESTS PASS: ${passed} assertions`);
})().catch((e) => {
  console.error('QURAN QUEUE TESTS FAIL:', e.message);
  process.exit(1);
});
