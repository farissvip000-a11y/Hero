const assert = require('assert');
const { updateMastery, isMastered, nextReviewDays, levelForXp, XP } = require('/tmp/ha-test/mastery.js');
const { makeChoices } = require('/tmp/ha-test/quiz.js');
// mastery: 8 attempts, 2 sessions, >=80% => mastered
let m = { score: 0, streak: 0, attempts: 0, sessions: 2 };
for (let i = 0; i < 8; i++) m = updateMastery(m, i !== 3);
assert.strictEqual(m.attempts, 8);
assert.ok(Math.abs(m.score - 0.875) < 1e-9, 'score 87.5%');
assert.strictEqual(isMastered(m), true, 'mastered after 8 attempts 2 sessions 87.5%');
let m1 = { score: 0, streak: 0, attempts: 0, sessions: 1 };
for (let i = 0; i < 8; i++) m1 = updateMastery(m1, true);
assert.strictEqual(isMastered(m1), false, 'one session is not mastery');
assert.strictEqual(nextReviewDays(m, false), 1, 'wrong answer reviews tomorrow');
assert.strictEqual(levelForXp(0), 'مبتدئ');
assert.strictEqual(levelForXp(1000), 'أسطورة الأكاديمية');
assert.strictEqual(XP.lesson, 10);
// quiz choices contain correct exactly once
const pool = ['a','b','c','d','e'].map((id) => ({ id, label: id }));
const choices = makeChoices(pool[0], pool, 4, 3);
assert.strictEqual(choices.length, 4);
assert.strictEqual(choices.filter((c) => c.id === 'a').length, 1);
console.log('ENGINE TESTS OK');
