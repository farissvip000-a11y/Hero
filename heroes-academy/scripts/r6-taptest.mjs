// R6 headless tap-test + screenshots for the phonics-feed game (v0.9.2).
// Serves ../docs via CDP Fetch interception (same pattern as screenshots-r4).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const DOCS = process.env.HOME + '/workspace/ha-r6-wt/docs';
const OUT = process.env.HOME + '/workspace/goals/fariss/hidden_files/scout-round6/evidence';
mkdirSync(OUT, { recursive: true });
const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-r6-tap',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-pipe', '--window-size=420,900', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let id = 0; const pending = new Map(); const errors = []; let buf = '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.b64': 'text/plain' };
let SID;
chrome.stdio[4].on('data', async d => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const raw = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!raw.trim()) continue;
    const m = JSON.parse(raw);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
    if (m.method === 'Fetch.requestPaused') {
      const url = new URL(m.params.request.url);
      let path = decodeURIComponent(url.pathname);
      if (path.startsWith('/Hero/')) path = path.slice(5);
      if (path === '/Hero' || path === '/' || !extname(path)) path = '/index.html';
      const file = join(DOCS, path);
      if (existsSync(file) && statSync(file).isFile()) {
        send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: MIME[extname(file)] || 'application/octet-stream' }],
          body: readFileSync(file).toString('base64') }, SID);
      } else {
        send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 404, body: '' }, SID);
      }
    }
  }
});
const send = (method, params = {}, sessionId) => new Promise(res => {
  const i = ++id; pending.set(i, res);
  const msg = { id: i, method, params }; if (sessionId) msg.sessionId = sessionId;
  chrome.stdio[3].write(JSON.stringify(msg) + '\0');
});
await sleep(2500);
const targets = await send('Target.getTargets');
const page = targets.result.targetInfos.find(t => t.type === 'page');
const att = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
SID = att.result.sessionId;
const S = (m, p) => send(m, p, SID);
await S('Page.enable'); await S('Runtime.enable');
await S('Fetch.enable', { patterns: [{ urlPattern: 'https://preview.local/*' }] });
await S('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 2, mobile: true });

const results = [];
function check(name, cond) { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}`); console.log(results[results.length - 1]); }
async function goto(path, wait = 5000) { await S('Page.navigate', { url: 'https://preview.local/Hero' + path }); await sleep(wait); }
async function shot(name) { const s = await S('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/${name}`, Buffer.from(s.result.data, 'base64')); console.log('shot', name); }
async function evalJs(expression) { const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; }
async function bodyText() { return (await evalJs(`document.body.innerText`)) || ''; }
async function clickText(text, wait = 1200) {
  const val = await evalJs(`(() => {
    const els = [...document.querySelectorAll('*')].filter(e => e.children.length===0 && (e.textContent||'').includes(${JSON.stringify(text)}));
    if (!els.length) return 'not-found';
    const el = els[0]; el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return JSON.stringify({x: r.x + r.width/2, y: r.y + r.height/2});
  })()`);
  if (!val || val === 'not-found') { console.log('click not found:', text); return false; }
  const pt = JSON.parse(val);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(wait);
  return true;
}
async function clickButtonContaining(text) {
  const val = await evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')].filter(e => (e.textContent||'').includes(${JSON.stringify(text)}));
    if (!els.length) return 'not-found';
    const el = els[0]; el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return JSON.stringify({x: r.x + r.width/2, y: r.y + r.height/2});
  })()`);
  if (!val || val === 'not-found') { console.log('button not found:', text); return false; }
  const pt = JSON.parse(val);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(1500);
  return true;
}
async function clickNthButtonWithText(text, n) {
  const val = await evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')].filter(e => (e.textContent||'').replace(/[\u2066-\u2069\u200e\u200f]/g,'').trim().startsWith(${JSON.stringify(text)}));
    if (!els.length) return 'not-found:0';
    const el = els[els.length - 1 - ${n}]; el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return JSON.stringify({x: r.x + r.width/2, y: r.y + r.height/2});
  })()`);
  if (!val || String(val).startsWith('not-found')) return false;
  const pt = JSON.parse(val);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(2500);
  return true;
}

// 1) Games center lists the new game
await goto('/games', 9000);
let txt = await bodyText();
for (let i = 0; i < 4 && !txt.includes('أطعم البطل بالمقاطع'); i++) { await sleep(3000); txt = await bodyText(); }
check('games center lists أطعم البطل بالمقاطع', txt.includes('أطعم البطل بالمقاطع'));
await shot('r6-01-games-center.png');

// 2) Open game, practice mode (skips transfer quiz), feed mode
await clickText('أطعم البطل بالمقاطع', 4000);
txt = await bodyText();
check('game screen title present', txt.includes('أطعم البطل'));
await clickText('وضع التدريب', 1500);
txt = await bodyText();
check('feed prompt present', txt.includes('ركّب كلمة'));
await shot('r6-02-feed-start.png');

// 3) Feed: tap tiles until the word completes (engine places only correct next tile)
async function stripText() {
  return await evalJs(`(() => {
    const els = [...document.querySelectorAll('*')].filter(e => e.children.length===0);
    const strip = els.find(e => (e.textContent||'').trim() === '…') || els.find(e => /^[\\u0621-\\u064A\\u064B-\\u0652]+$/.test((e.textContent||'').trim()) && /[\\u064B-\\u0652]/.test((e.textContent||'').trim()) && (e.textContent||'').trim().length <= 12);
    return strip ? strip.textContent.trim() : '';
  })()`);
}
let completed = false;
for (let attempt = 0; attempt < 40 && !completed; attempt++) {
  txt = await bodyText();
  if (txt.includes('شبع البطل')) { completed = true; break; }
  const tiles = await evalJs(`[...document.querySelectorAll('[role="button"],button')].map(e => (e.textContent||'').replace(/[\u2066-\u2069\u200e\u200f]/g,'').trim().split(' ')[0]).filter(t => /^[\\u0621-\\u064A\\u064B-\\u0652]{1,6}$/.test(t) && !['سهل','متوسط','صعب'].includes(t) && (/[\\u064B-\\u0652]/.test(t) || t.length <= 2))`);
  console.log('feed attempt', attempt, 'tiles:', JSON.stringify(tiles), 'strip:', JSON.stringify(await stripText()));
  if (!tiles || !tiles.length) {
    console.log('feed: no tiles yet, buttons:', JSON.stringify(await evalJs(`[...document.querySelectorAll('[role="button"],button')].map(e => (e.textContent||'').replace(/[\u2066-\u2069\u200e\u200f]/g,'').trim()).slice(-14)`)));
    await sleep(2000); continue;
  }
  // try each tile text once per sweep; correct-next tile grows the strip
  for (const t of [...new Set(tiles)]) {
    const before = await stripText();
    await clickNthButtonWithText(t, 0);
    txt = await bodyText();
    if (txt.includes('شبع البطل')) { completed = true; break; }
    const after = await stripText();
    if (after.length > before.length) break; // progress; rescan
  }
}
check('feed word completed (شبع البطل)', completed);
await shot('r6-03-feed-done.png');

// 4) Hunt mode: honest audio state + tap the shown letter
await clickButtonContaining('صيد الحرف');
txt = await bodyText();
check('hunt prompt present', txt.includes('الحرف'));
const honestAudio = txt.includes('قيد التسجيل') || txt.includes('اسمع الحرف');
check('hunt audio honest (قيد التسجيل or playable)', honestAudio);
await shot('r6-04-hunt.png');
const targetLetter = await evalJs(`(() => {
  const els = [...document.querySelectorAll('*')].filter(e => e.children.length===0 && /^[\\u0621-\\u064A]$/.test((e.textContent||'').trim()));
  const big = els.map(e => ({ t: e.textContent.trim(), s: parseFloat(getComputedStyle(e).fontSize) })).sort((a, b) => b.s - a.s)[0];
  return big ? big.t : '';
})()`);
console.log('hunt target letter:', targetLetter);
console.log('hunt buttons:', JSON.stringify(await evalJs(`[...document.querySelectorAll('[role="button"],button')].map(e => (e.textContent||'').replace(/[\u2066-\u2069\u200e\u200f]/g,'').trim())`)));
for (let i = 0; i < 3; i++) {
  if (targetLetter) console.log('hunt click', i, await clickNthButtonWithText(targetLetter, 0));
  await sleep(1200);
  txt = await bodyText();
  if (txt.includes('وجدت الحرف')) break;
}
check('hunt correct tap celebrated', txt.includes('وجدت الحرف'));

// 5) Streak mode: tap options until round advances/completes
await clickButtonContaining('سلسلة القراءة');
txt = await bodyText();
check('streak prompt present', txt.includes('سلسلتك'));
await shot('r6-05-streak.png');
let streakAdvanced = false;
// Streak options are the last buttons in DOM order (current screen card);
// earlier matches belong to the still-mounted games-center screen and
// clicking them would navigate away. Option labels: «<emoji> <meaning>».
const streakProgress = async () => {
  const t = await bodyText();
  const m = t.match(/كلمة (\d+) من 6/);
  return m ? Number(m[1]) : 0;
};
const progressBefore = await streakProgress();
for (let attempt = 0; attempt < 6 && !streakAdvanced; attempt++) {
  const opts = await evalJs(`[...document.querySelectorAll('[role="button"],button')].map(e => (e.textContent||'').replace(/[\\u2066-\\u2069\\u200e\\u200f]/g,'').trim()).filter(t => /^\\S+ [\\u0621-\\u064A]/.test(t) && !t.includes('🎯')).slice(-3)`);
  console.log('streak attempt', attempt, 'opts:', JSON.stringify(opts));
  if (!opts || !opts.length) { await sleep(2000); continue; }
  for (const o of opts) {
    await clickNthButtonWithText(o, 0);
    await sleep(1500);
    txt = await bodyText();
    if (txt.includes('قراءة مستقلة') || txt.includes('قرأتها') || txt.includes('أكملت الجولة') || (await streakProgress()) > progressBefore) { streakAdvanced = true; break; }
  }
}
check('streak item answered', streakAdvanced);
await shot('r6-06-streak-answered.png');

// expo-speech 'unavailable' is a pre-existing headless-environment notice
// from the app-wide speak init (present in v0.9.1 too); the app handles it
// and child paths stay clip-only. Filter it, keep everything else strict.
const realErrors = errors.filter(e => !e.includes('favicon') && !e.includes('expo-speech unavailable'));
check('no console/page errors', realErrors.length === 0);
if (realErrors.length) console.log(realErrors.slice(0, 5));
writeFileSync(`${OUT}/r6-taptest-results.txt`, results.join('\n') + '\n');
console.log('DONE', results.filter(r => r.startsWith('PASS')).length, '/', results.length);
chrome.kill();
process.exit(results.every(r => r.startsWith('PASS')) ? 0 : 1);
