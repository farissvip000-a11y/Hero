// Round-4 art checks: original SVG hero, world scenes, game emblems, stickers.
// Static checks only; run with: node tests/r4-art.cjs
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let failures = 0;
function check(name, ok) {
  if (ok) console.log('PASS ' + name);
  else { failures += 1; console.log('FAIL ' + name); }
}
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }

const artFiles = [
  'src/components/art/HeroMascot.tsx',
  'src/components/art/WorldArt.tsx',
  'src/components/art/GameArt.tsx',
  'src/components/art/StickerArt.tsx',
];
const art = Object.fromEntries(artFiles.map((f) => [f, read(f)]));

// 1. All 5 mascot states defined.
for (const st of ['idle', 'happy', 'encourage', 'celebrate', 'rest']) {
  check('mascot state ' + st, art['src/components/art/HeroMascot.tsx'].includes("'" + st + "'"));
}
check('mascot blink + reduceMotion + onPress', /blink/.test(art['src/components/art/HeroMascot.tsx']) && /reduceMotion/.test(art['src/components/art/HeroMascot.tsx']) && /onPress/.test(art['src/components/art/HeroMascot.tsx']));

// 2. Five world arts.
for (const w of ['arabic', 'math', 'english', 'games', 'stories']) {
  check('world art ' + w, art['src/components/art/WorldArt.tsx'].includes("'" + w + "'"));
}
check('WORLD_ART_KEYS exported', /export const WORLD_ART_KEYS/.test(art['src/components/art/WorldArt.tsx']));

// 3. Seven game arts.
for (const g of ['letter-hunter', 'word-builder', 'memory', 'number-train', 'shop', 'maze', 'daily']) {
  check('game art ' + g, art['src/components/art/GameArt.tsx'].includes("'" + g + "'"));
}

// 4. Twelve achievement stickers (ACHIEVEMENTS_V2 ids).
const v2 = ['letters-set', 'all-letters', 'unseen-words', 'story-understood', 'five-stories', 'addition-mastered', 'times-table', 'three-tables', 'spaced-reviews', 'weak-improved', 'stable-mastery', 'stable-five'];
for (const id of v2) {
  check('sticker ' + id, art['src/components/art/StickerArt.tsx'].includes("'" + id + "'"));
}
for (const m of ['star', 'book', 'train', 'falcon', 'palm', 'moon', 'trophy', 'rocket', 'heart', 'crown', 'gem', 'shield']) {
  check('sticker motif ' + m, art['src/components/art/StickerArt.tsx'].includes("case '" + m + "'"));
}
check('sticker locked state', /locked/.test(art['src/components/art/StickerArt.tsx']));

// 5. No emoji characters in art component files.
const emojiRe = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/u;
for (const f of artFiles) {
  check('no emoji in ' + f, !emojiRe.test(art[f]));
}

// 6. Total art size under 1.5MB.
const totalBytes = artFiles.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
console.log('art total bytes: ' + totalBytes);
check('art total < 1.5MB', totalBytes < 1.5 * 1024 * 1024);

// 7. Hero.tsx exports preserved.
const hero = read('src/components/Hero.tsx');
check('HeroMood type exported', /export type HeroMood/.test(hero));
for (const m of ['welcome', 'idle', 'happy', 'encourage', 'celebrate', 'rest']) {
  check('HeroMood ' + m, hero.includes("'" + m + "'"));
}
check('Hero default export + props', /export default function Hero/.test(hero) && /showLine/.test(hero) && /size/.test(hero));
check('Hero wraps HeroMascot', /HeroMascot/.test(hero));
check('no emoji in Hero.tsx', !emojiRe.test(hero));

// 8. Wiring present.
check('home uses WorldArt', /WorldArt/.test(read('app/home.tsx')));
check('games index uses GameArt', /GameArt/.test(read('app/games/index.tsx')));
check('rewards uses StickerArt', /StickerArt/.test(read('app/rewards.tsx')));
check('GameShell artKey prop', /artKey/.test(read('src/components/GameShell.tsx')) && /GameArt/.test(read('src/components/GameShell.tsx')));
check('Celebration uses HeroMascot', /HeroMascot/.test(read('src/components/Celebration.tsx')));

// 9. react-native-svg used, no external image assets in art files.
for (const f of artFiles) {
  check('svg primitives in ' + f, /react-native-svg/.test(art[f]) && !/require\(|from '.*\.(png|jpg|jpeg|gif|webp)'/.test(art[f]));
}

if (failures) { console.log(failures + ' FAILURES'); process.exit(1); }
console.log('ALL R4 ART TESTS PASSED');
