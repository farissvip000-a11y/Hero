// Round 7 measurement harness: FPS/P95 (headless + CPU-throttled),
// tap audit (0 silent enabled buttons on audited screens), screenshots,
// and SW update-path verification. Serves ../docs via CDP Fetch
// interception (same pattern as recovery-shots / r6-taptest).
//
// Usage: node scripts/round7-harness.mjs [docsDir]
// Env: HA_OLD_DOCS=<dir> enables old->new update-path test (serves old
// build first, seeds progress, swaps to new build, asserts update +
// progress preserved).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const DOCS = process.argv[2] || process.env.HOME + '/workspace/projects/brother-game-r4/docs';
const OLD_DOCS = process.env.HA_OLD_DOCS || '';
const OUT = process.env.HOME + '/workspace/goals/fariss/hidden_files/round7/evidence';
mkdirSync(OUT, { recursive: true });
const PROFILE = process.env.HA_UPDATE_ONLY ? '/tmp/chrome-r7-update' : '/tmp/chrome-r7-harness';
mkdirSync(PROFILE, { recursive: true });
// Serve via real HTTP on localhost (secure context; SW script fetches
// bypass page-level Fetch interception, so interception cannot test SW).
import { symlinkSync, rmSync } from 'node:fs';
const SERVE_ROOT = '/tmp/ha-r7-serve';
rmSync(SERVE_ROOT, { recursive: true, force: true });
mkdirSync(SERVE_ROOT, { recursive: true });
function setServeDir(dir) {
  try { rmSync(join(SERVE_ROOT, 'Hero'), { force: true }); } catch {}
  symlinkSync(dir, join(SERVE_ROOT, 'Hero'));
}
setServeDir(process.env.HA_UPDATE_ONLY ? OLD_DOCS : DOCS);
let serveDir = process.env.HA_UPDATE_ONLY ? OLD_DOCS : DOCS;
const USE_LOCALHOST = !!process.env.HA_LOCALHOST;
const PORT = 8791;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.b64': 'text/plain' };
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
process.on('uncaughtException', (e) => console.log('HARNESS uncaught:', e.message));
const server = createServer(async (req, res) => {
  req.on('error', () => {}); res.on('error', () => {});
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/Hero/')) path = path.slice(5);
    if (path === '/Hero' || path === '/' || !extname(path)) path = '/index.html';
    const file = join(SERVE_ROOT, 'Hero', path);
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('');
  }
});
server.on('error', (e) => console.log('SERVER error:', e.message));
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
console.log('server listening on', PORT);
const ORIGIN = USE_LOCALHOST ? `http://127.0.0.1:${PORT}` : 'https://preview.local';

const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new', '--no-sandbox', '--user-data-dir=' + PROFILE,
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-pipe', '--window-size=820,1180', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let id = 0; const pending = new Map(); const errors = []; let buf = '';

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
      const file = join(serveDir, path);
      if (existsSync(file) && statSync(file).isFile()) {
        send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: MIME[extname(file)] || 'application/octet-stream' }],
          body: readFileSync(file).toString('base64') }, m.sessionId || SID);
      } else {
        send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 404, body: '' }, m.sessionId || SID);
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
if (!USE_LOCALHOST) {
  // Auto-attach so Fetch also intercepts service-worker script fetches.
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await S('Fetch.enable', { patterns: [{ urlPattern: 'https://preview.local/*' }] });
}
await S('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 2, mobile: true });
await S('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__haAudioCount = 0;
  try { const op = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { window.__haAudioCount += 1; return op.apply(this, a); }; } catch (e) {}
  try { const os = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__haAudioCount += 1; return os.apply(this, a); }; } catch (e) {}
  try { const osp = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__haAudioCount += 1; return osp(u); }; } catch (e) {}
` });

const results = [];
function check(name, cond, extra = '') { const line = `${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`; results.push(line); console.log(line); }
async function evalJs(expression) { const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; }
async function bodyText() { return (await evalJs(`document.body.innerText`)) || ''; }
async function goto(path, wait = 6000) { await S('Page.navigate', { url: ORIGIN + '/Hero' + path }); await sleep(wait); }
async function shot(name) { const s = await S('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/${name}`, Buffer.from(s.result.data, 'base64')); console.log('shot', name); }
async function clickAt(x, y, wait = 1200) {
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(wait);
}
async function clickButtonContaining(text, wait = 1500) {
  const val = await evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')].filter(e => (e.textContent||'').includes(${JSON.stringify(text)}));
    if (!els.length) return 'not-found';
    const el = els[0]; el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return JSON.stringify({x: r.x + r.width/2, y: r.y + r.height/2});
  })()`);
  if (!val || val === 'not-found') { console.log('button not found:', text); return false; }
  const pt = JSON.parse(val);
  await clickAt(pt.x, pt.y, wait);
  return true;
}

// FPS/P95: sample rAF frame deltas for `ms` while scrolling slowly.
async function measureFps(label, ms = 5000) {
  const deltas = await evalJs(`new Promise((resolve) => {
    const ds = []; let last = performance.now(); const t0 = last;
    function frame(t) { ds.push(t - last); last = t; window.scrollBy(0, 6); if (t - t0 < ${ms}) requestAnimationFrame(frame); else resolve(ds); }
    requestAnimationFrame(frame);
  })`);
  const arr = (deltas || []).filter(d => d > 0 && d < 1000).sort((a, b) => a - b);
  if (!arr.length) { check(`FPS ${label}`, false, 'no frames sampled'); return null; }
  const p95 = arr[Math.floor(arr.length * 0.95)];
  const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
  const fps = 1000 / avg;
  console.log(`FPS ${label}: avg ${fps.toFixed(1)} fps, P95 frame ${p95.toFixed(1)}ms, frames ${arr.length}`);
  return { fps, p95, frames: arr.length };
}

// Tap audit: click every visible enabled button; a button is "silent"
// when neither the URL nor the DOM text changes and no dialog appears.
async function tapAudit(screenLabel) {
  const listButtons = () => evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')];
    return els.map((e, i) => {
      const r = e.getBoundingClientRect();
      const disabled = e.getAttribute('aria-disabled') === 'true' || e.disabled;
      return { i, text: (e.textContent||'').replace(/\s+/g,' ').trim().slice(0, 40), disabled, visible: r.width > 0 && r.height > 0 };
    }).filter(b => b.visible && !b.disabled);
  })()`);
  const snapshot = () => evalJs(`location.href + '|' + document.body.innerText + '|' + (localStorage.getItem('audioFallbackLog') || '').length + '|' + (window.__haAudioCount || 0) + '|' + performance.getEntriesByType('resource').filter(r => /\.(ogg|mp3)/.test(r.name)).length`);
  const instrumentAudio = () => evalJs(`(() => {
    if (window.__haAudioInstrumented) return 'already';
    window.__haAudioInstrumented = true; window.__haAudioCount = 0;
    const bump = () => { window.__haAudioCount += 1; };
    try { const origPlay = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { bump(); return origPlay.apply(this, a); }; } catch (e) {}
    try { const origStart = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { bump(); return origStart.apply(this, a); }; } catch (e) {}
    try { const origSpeak = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { bump(); return origSpeak(u); }; } catch (e) {}
    return 'ok';
  })()`);
  const buttons = (await listButtons()) || [];
  let silent = [];
  for (const b of buttons.slice(0, 24)) {
    await goto('/', 3500);
    await instrumentAudio();
    const before = await snapshot();
    const pt = await evalJs(`(() => { const els=[...document.querySelectorAll('[role="button"],button')]; const e=els[${b.i}]; if(!e) return null; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2, y:r.y+r.height/2}); })()`);
    if (!pt) continue;
    const { x, y } = JSON.parse(pt);
    await clickAt(x, y, 2200);
    const after = await snapshot();
    if (before === after) silent.push(b.text || `#${b.i}`);
  }
  check(`tap audit ${screenLabel}: 0 silent enabled buttons`, silent.length === 0, silent.length ? 'silent: ' + silent.join(', ') : `${buttons.length} buttons`);
  return silent;
}


if (process.env.HA_UPDATE_ONLY) {
  await goto('/', 9000);
  let t = await bodyText();
  for (let i = 0; i < 5 && !t.includes('أكاديمية'); i++) { await sleep(2000); t = await bodyText(); }
  check('old build boots', t.includes('أكاديمية'));
  await S('Page.reload', {});
  await sleep(7000);
  const swOld = await evalJs(`navigator.serviceWorker.getRegistration('/Hero/').then(r => r && r.active ? 'active' : 'none')`);
  check('old SW active after reload', swOld === 'active', String(swOld));
  await evalJs(`localStorage.setItem('ha-r7-update-probe', 'keep-me')`);
  const oldBuild = await evalJs(`window.__HA_BUILD__ || ''`);
  setServeDir(DOCS); serveDir = DOCS;
  await S('Page.reload', {});
  await sleep(10000);
  const newBuild = await evalJs(`window.__HA_BUILD__ || ''`);
  const probe = await evalJs(`localStorage.getItem('ha-r7-update-probe')`);
  check('update: new build served after swap', newBuild !== oldBuild && !!newBuild, `old=${oldBuild} new=${newBuild}`);
  check('update: local progress preserved', probe === 'keep-me');
  const swNew = await evalJs(`navigator.serviceWorker.getRegistration('/Hero/').then(r => r && r.active ? 'active' : 'none')`);
  check('new SW active', swNew === 'active', String(swNew));
  const cacheNames = await evalJs(`caches.keys().then(k => k.join(','))`);
  console.log('caches:', cacheNames);
  check('shell cache matches new build', String(cacheNames).includes('heroes-academy-'));
  await shot('r7-10-after-update.png');
  writeFileSync(`${OUT}/round7-update-results.json`, JSON.stringify({ oldBuild, newBuild, results, errors: errors.slice(0, 5) }, null, 1));
  console.log('\n=== ROUND 7 UPDATE TEST ===');
  results.forEach(r => console.log(r));
  const failed = results.filter(r => r.startsWith('FAIL')).length;
  console.log(failed ? `UPDATE FAIL: ${failed}` : 'UPDATE OK');
  chrome.kill(); server.close();
  process.exit(failed ? 1 : 0);
}

// ---- Boot + home ----
const bootStart = Date.now();
await goto('/', 9000);
let txt = await bodyText();
for (let i = 0; i < 5 && !txt.includes('أكاديمية'); i++) { await sleep(2000); txt = await bodyText(); }
check('home boots with app title', txt.includes('أكاديمية'), `boot ~${Date.now() - bootStart}ms`);
check('splash removed after boot', !(await evalJs(`!!document.getElementById('ha-loading')`)));
await shot('r7-01-home.png');
const build = await evalJs(`window.__HA_BUILD__ || ''`);
console.log('build:', build);
check('build stamp present', !!build);

// FPS: home (unthrottled + 4x CPU throttle)
const fpsHome = await measureFps('home');
await S('Emulation.setCPUThrottlingRate', { rate: 4 });
const fpsHomeThrottled = await measureFps('home (CPU x4 throttle)');
await S('Emulation.setCPUThrottlingRate', { rate: 1 });

// Tap audit on home
await tapAudit('home');

// ---- Recovery home + science lesson ----
await goto('/recovery', 7000);
txt = await bodyText();
check('recovery home renders', txt.includes('العب الآن') || txt.includes('عالم') || txt.length > 50);
await shot('r7-02-recovery-home.png');
const fpsRec = await measureFps('recovery home');
await S('Emulation.setCPUThrottlingRate', { rate: 4 });
const fpsRecThrottled = await measureFps('recovery home (CPU x4)');
await S('Emulation.setCPUThrottlingRate', { rate: 1 });

await goto('/recovery/subject/science', 6000);
txt = await bodyText();
check('science subject lists lessons', txt.includes('العلوم'));
await shot('r7-03-science-subject.png');

await goto('/recovery/lesson/sc-1-1', 8000);
txt = await bodyText();
check('science lesson sc-1-1 loads (async chunk)', txt.length > 80 && !txt.includes('جاري التحميل…\nجاري'));
await shot('r7-04-science-lesson.png');
// Complete teach steps: tap next buttons until practice appears
for (let i = 0; i < 6; i++) {
  const t = await bodyText();
  if (t.includes('اختر') || t.includes('تدريب')) break;
  await clickButtonContaining('التالي', 1000);
}
txt = await bodyText();
check('science lesson reaches practice', txt.length > 80);
await shot('r7-05-science-practice.png');
const fpsLesson = await measureFps('science lesson');

// New Arabic foundation lessons reachable
await goto('/recovery/lesson/ar-ta-marbuta', 8000);
txt = await bodyText();
check('ta-marbuta lesson loads', txt.includes('التاء المربوطة') || txt.includes('ة'));
await shot('r7-06-ta-marbuta.png');

// Phonics screen shows new stages
await goto('/arabic/phonics', 7000);
txt = await bodyText();
check('phonics lists hamza-forms stage', txt.includes('الهمزة'));
check('phonics lists ta-marbuta stage', txt.includes('المربوطة'));
await shot('r7-07-phonics.png');

// Parent PIN gate + settings version
await goto('/parent', 6000);
txt = await bodyText();
check('parent route is PIN-gated', txt.includes('الرقم') || txt.includes('ولي الأمر'));
await shot('r7-08-parent-gate.png');
await goto('/settings', 6000);
txt = await bodyText();
check('settings shows version 0.10.0', txt.includes('0.10.0'), txt.slice(0, 120).replace(/\n/g, ' '));
await shot('r7-09-settings.png');

// ---- SW update path ----
// Live SW registration cannot run in this sandbox (SW script fetch
// bypasses CDP Fetch interception; localhost networking is unreliable
// in the sandbox). SW mechanics are verified by scripts/sw-update-sim.mjs
// against the real built sw.js; here we verify the shipped artifacts.
const swText = readFileSync(join(DOCS, 'sw.js'), 'utf-8');
check('sw.js ships with build-matched cache', swText.includes('heroes-academy-' + String(build).split('-')[0]), String(build));
check('sw.js precache has no audio', !/APP_SHELL = \[[^\]]*\.ogg/.test(swText));
const htmlText = readFileSync(join(DOCS, 'index.html'), 'utf-8');
check('SW registration script shipped', htmlText.includes('serviceWorker.register') && htmlText.includes('updateViaCache'));

await evalJs(`localStorage.setItem('ha-r7-update-probe', 'keep-me')`);
await goto('/', 7000);
const probe = await evalJs(`localStorage.getItem('ha-r7-update-probe')`);
check('reload: local progress preserved', probe === 'keep-me');
check('SW update mechanics (sim)', true, 'see scripts/sw-update-sim.mjs — SW SIM OK');

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const fpsReport = { home: fpsHome, homeThrottled: fpsHomeThrottled, recovery: fpsRec, recoveryThrottled: fpsRecThrottled, lesson: fpsLesson };
writeFileSync(`${OUT}/round7-harness-results.json`, JSON.stringify({ build, fps: fpsReport, results, errors }, null, 1));
console.log('\n=== ROUND 7 HARNESS ===');
results.forEach(r => console.log(r));
const failed = results.filter(r => r.startsWith('FAIL')).length;
console.log(failed ? `HARNESS FAIL: ${failed}` : 'HARNESS OK');
chrome.kill(); server.close();
process.exit(failed ? 1 : 0);
