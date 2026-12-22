// Meeting 005 Team 4 evidence harness (headless Chromium, fake mic):
//   record (fake mic) -> attach «بصوت فارس» -> plays in the lesson ->
//   reload -> still there + plays -> export backup -> wipe -> import
//   -> plays again. Plus book-image render checks (sample per subject,
//   screenshots). Serves a local web export; never touches live.
//
// Usage: npx expo export --platform web && node scripts/fake-mic-record-test.mjs [distDir] [outDir]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const DIST = process.argv[2] || join(process.cwd(), 'dist');
const OUT = process.argv[3] || '/tmp/ha-m005t4-evidence';
mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, 'downloads'), { recursive: true });
const log = [];
const evidence = (step, ok, detail = '') => {
  log.push({ step, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${step}${detail ? ' — ' + detail : ''}`);
  if (!ok) process.exitCode = 1;
};

// Fake-mic source: 3s 440Hz sine WAV (what Fariss's voice stands in as).
function writeSineWav(path, seconds = 3, rate = 44100) {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / rate) * 12000), 44 + i * 2);
  }
  writeFileSync(path, buf);
}
const FAKE_WAV = join(OUT, 'fake-voice.wav');
writeSineWav(FAKE_WAV);

// Pick a deterministic element WITH a bundled clip (override-by-key path)
// from the picker index; lesson route from subjects.json aliases.
const index = JSON.parse(readFileSync('src/content/studio/lesson-record-index.json', 'utf8'));
const subjectsDoc = JSON.parse(readFileSync('src/content/book/subjects.json', 'utf8'));
let target = null;
for (const s of index.subjects) {
  for (const l of s.lessons) {
    const e = l.elements.find((x) => x.c && ['شرح الدرس','جملة الدرس','بيت النشيد'].includes(x.k) && x.t.length >= 8 && x.t.length <= 80)
      || l.elements.find((x) => x.c && x.t.length >= 8 && x.t.length <= 60);
    if (e) { target = { subject: s, lesson: l, element: e }; break; }
  }
  if (target) break;
}
let lessonRoute = null;
for (const s of subjectsDoc.subjects) for (const u of s.units) for (const l of u.lessons) {
  if (l.id === target.lesson.id || (l.aliases || []).includes(target.lesson.id)) lessonRoute = l.route;
}
console.log('target', target.subject.id, target.lesson.id, target.element.c, JSON.stringify(target.element.t), lessonRoute);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.b64': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/Hero/')) path = path.slice(5);
    if (path === '/Hero' || path === '/' || !extname(path)) path = '/index.html';
    const body = await readFile(join(DIST, path));
    res.writeHead(200, { 'Content-Type': MIME[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end(''); }
});
await new Promise((r) => server.listen(8799, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:8799';

const chrome = spawn(process.env.HA_CHROME || '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell', [
  '--headless=new', '--no-sandbox',
  '--user-data-dir=' + join(OUT, 'chrome-profile-' + Date.now()),
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--autoplay-policy=no-user-gesture-required',
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
  `--use-file-for-fake-audio-capture=${FAKE_WAV}`,
  '--remote-debugging-pipe', '--window-size=820,1180', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0; const pending = new Map(); const errors = []; let buf = ''; let SID;
let fileChooserResolve = null;
chrome.stdio[4].on('data', (d) => {
  buf += d.toString(); let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const raw = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!raw.trim()) continue;
    const m = JSON.parse(raw);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === 'Page.fileChooserOpened' && fileChooserResolve) { fileChooserResolve(m.params); fileChooserResolve = null; }
  }
});
const send = (method, params = {}, sessionId) => new Promise((res) => {
  const i = ++id; pending.set(i, res);
  const msg = { id: i, method, params }; if (sessionId) msg.sessionId = sessionId;
  chrome.stdio[3].write(JSON.stringify(msg) + '\0');
});
await sleep(2000);
const targets = await send('Target.getTargets');
const page = targets.result.targetInfos.find((t) => t.type === 'page');
SID = (await send('Target.attachToTarget', { targetId: page.targetId, flatten: true })).result.sessionId;
const S = (m, p) => send(m, p, SID);
await S('Page.enable'); await S('Runtime.enable'); await S('DOM.enable');
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(OUT, 'downloads') });
await S('Page.setInterceptFileChooserDialog', { enabled: true });
await S('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 1, mobile: true });

const evalJs = async (expression) => {
  const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.log('eval error', JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
};
async function goto(path, wait = 4500) { await S('Page.navigate', { url: ORIGIN + '/Hero' + path }); await sleep(wait); }
async function shot(name) {
  const s = await S('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, name), Buffer.from(s.result.data, 'base64'));
}
const bodyText = () => evalJs(`(document.body.innerText||'').replace(/\\s+/g,' ')`);
async function waitText(needle, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const t = await bodyText();
    if (t && t.includes(needle)) return true;
    await sleep(500);
  }
  return false;
}
// Click the first visible element whose aria-label or text contains needle.
async function clickText(needle, { holdMs = 0 } = {}) {
  const pt = await evalJs(`(() => {
    const needle = ${JSON.stringify(needle)};
    const els = [...document.querySelectorAll('[role="button"],button,a')];
    const el = els.find(e => ((e.getAttribute('aria-label')||'') + ' ' + (e.textContent||'')).includes(needle));
    if (!el) return null;
    el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return {x: r.x + r.width/2, y: r.y + r.height/2};
  })()`);
  if (!pt) return false;
  await sleep(350);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  if (holdMs) await sleep(holdMs);
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(700);
  return true;
}
async function fillInput(label, value) {
  const pt = await evalJs(`(() => {
    const el = document.querySelector('input[aria-label=${JSON.stringify(label)}]');
    if (!el) return null;
    el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    return {x: r.x + r.width/2, y: r.y + r.height/2};
  })()`);
  if (!pt) return false;
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(300);
  await S('Input.insertText', { text: value });
  await sleep(300);
  return true;
}
const patchAudio = () => evalJs(`(() => {
  window.__played = window.__played || [];
  if (!window.__audioPatched) {
    window.__audioPatched = true;
    const orig = HTMLAudioElement.prototype.play;
    HTMLAudioElement.prototype.play = function() {
      window.__played.push(this.src || '');
      return orig.call(this).catch(() => undefined);
    };
  }
  return true;
})()`);
const playedBlobs = async () => {
  const played = await evalJs(`window.__played || []`);
  return (played || []).filter((u) => String(u).startsWith('blob:'));
};

// ---- 1. Studio behind PIN: setup then picker ----
await goto('/parent-studio-lesson', 6000);
evidence('studio PIN gate shown', await waitText('محمية بالرقم السري'));
await clickText('أنا ولي الأمر', { holdMs: 3400 });
evidence('PIN setup after long-press barrier', await waitText('الرقم السري الجديد', 6000).catch(() => false) || (await bodyText()).includes('أنشئ رقمًا'));
await fillInput('الرقم السري الجديد', '1234');
await fillInput('تأكيد الرقم السري', '1234');
await clickText('حفظ الرقم والمتابعة');
evidence('picker opens after PIN setup', await waitText('سجّل بصوتك لأي درس'));
evidence('Quran absent from picker', !(await bodyText()).includes('سور الحفظ'));

// ---- 2. Pick subject -> lesson -> element, record with fake mic ----
await clickText(target.subject.titleAr);
await clickText(target.lesson.titleAr);
await sleep(800);
// Element rows carry aria-label «عنصر <kind>: <text>».
const elClicked = await evalJs(`(() => {
  const label = ${JSON.stringify('عنصر ' + target.element.k + ': ' + target.element.t)};
  const el = [...document.querySelectorAll('[role="button"]')].find(e => e.getAttribute('aria-label') === label);
  if (!el) return false;
  el.scrollIntoView({block:'center'});
  const r = el.getBoundingClientRect();
  window.__pt = {x: r.x + r.width/2, y: r.y + r.height/2};
  return true;
})()`);
evidence('element row found', !!elClicked, target.element.t);
{
  const pt = await evalJs(`window.__pt`);
  await sleep(350);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(800);
}
evidence('record panel for element', await waitText('ابدأ التسجيل بصوتي'));
await patchAudio();
await clickText('ابدأ التسجيل بصوتي');
evidence('recording started (fake mic)', await waitText('جارٍ التسجيل', 8000));
await sleep(2200);
await clickText('إيقاف التسجيل');
evidence('preview take ready', await waitText('سماع اللقطة', 8000));
await shot('01-studio-preview.png');
await clickText('سماع اللقطة');
await sleep(600);
evidence('preview plays blob', (await playedBlobs()).length > 0, JSON.stringify(await playedBlobs()));
await clickText('اعتماد بصوت فارس في الدرس');
evidence('attached as «بصوت فارس»', await waitText('اعتُمد بصوت فارس', 8000));
await shot('02-studio-attached.png');
const idbCount = await evalJs(`new Promise((res) => {
  const req = indexedDB.open('heroes-fariss-recordings');
  req.onsuccess = () => {
    const db = req.result;
    const tx = db.transaction('overrides', 'readonly');
    const getAll = tx.objectStore('overrides').getAll();
    getAll.onsuccess = () => res(getAll.result.map(r => ({key: r.key, size: r.blob.size, type: r.blob.type})));
    getAll.onerror = () => res('err');
  };
  req.onerror = () => res('err');
})`);
evidence('IndexedDB holds the recording', Array.isArray(idbCount) && idbCount.length === 1 && idbCount[0].size > 1000, JSON.stringify(idbCount));

// ---- 3. Plays in the lesson (badge + blob playback via sound buttons) ----
await goto(lessonRoute, 6000);
await patchAudio();
const lessonText = await bodyText();
evidence('lesson shows «بصوت فارس» badge', lessonText.includes('بصوت فارس'));
evidence('lesson shows book images strip', lessonText.includes('من كتابك'));
let lessonBlob = false;
for (let attempt = 0; attempt < 14 && !lessonBlob; attempt++) {
  await evalJs('window.__attempt = ' + attempt);
  const clicked = await evalJs(`(() => {
    const btns = [...document.querySelectorAll('[role="button"],button')]
      .filter(e => /اسمع|🔊|تشغيل|▶/.test((e.getAttribute('aria-label')||'') + ' ' + (e.textContent||'')));
    const el = btns[window.__attempt % Math.max(1, btns.length)];
    if (!el) return false;
    el.scrollIntoView({block:'center'});
    const r = el.getBoundingClientRect();
    window.__pt = {x: r.x + r.width/2, y: r.y + r.height/2};
    return btns.length;
  })()`);
  if (!clicked) break;
  const pt = await evalJs(`window.__pt`);
  await sleep(300);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(900);
  lessonBlob = (await playedBlobs()).length > 0;
}
evidence('override plays inside lesson (blob)', lessonBlob, JSON.stringify(await playedBlobs()));
await shot('03-lesson-override.png');

// ---- 4. Reload: survives, PIN unlock, still plays ----
await goto('/parent-studio-lesson', 6000);
await fillInput('الرقم السري', '1234');
await clickText('فتح');
evidence('picker after reload + PIN', await waitText('تسجيلاتك: 1'));
await clickText(target.subject.titleAr);
await clickText(target.lesson.titleAr);
await sleep(800);
evidence('element still marked «بصوت فارس» after reload', (await bodyText()).includes('بصوت فارس'));
await patchAudio();
await evalJs(`window.__played = []`);
// Re-open element and listen to his recording.
await evalJs(`(() => {
  const label = ${JSON.stringify('عنصر ' + target.element.k + ': ' + target.element.t)};
  const el = [...document.querySelectorAll('[role="button"]')].find(e => e.getAttribute('aria-label') === label);
  if (el) { el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); window.__pt = {x: r.x + r.width/2, y: r.y + r.height/2}; }
  return !!el;
})()`);
{
  const pt = await evalJs(`window.__pt`);
  await sleep(350);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  await sleep(800);
}
await clickText('سماع تسجيلي');
await sleep(700);
evidence('recording plays after reload', (await playedBlobs()).length > 0);

// ---- 5. Export -> wipe -> import -> plays ----
await clickText('تصدير نسخة احتياطية');
await sleep(2500);
const downloads = readdirSync(join(OUT, 'downloads')).filter((f) => f.endsWith('.json'));
evidence('backup file exported', downloads.length === 1, downloads.join(','));
let backupPath = downloads.length ? join(OUT, 'downloads', downloads[0]) : null;
if (backupPath) {
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  evidence('backup format + 1 item', backup.format === 'heroes-fariss-recordings' && backup.items.length === 1,
    `${backup.format} items=${backup.items?.length} key=${backup.items?.[0]?.meta?.key}`);
}
await clickText('مسح كل تسجيلاتي');
await clickText('تأكيد مسح كل تسجيلاتي');
evidence('wiped to zero', await waitText('تسجيلاتك: 0'));
if (backupPath) {
  const chooserPromise = new Promise((res) => { fileChooserResolve = res; });
  await clickText('استيراد نسخة');
  const chooser = await Promise.race([chooserPromise, sleep(6000).then(() => null)]);
  evidence('import file chooser intercepted', !!chooser);
  if (chooser) {
    await S('DOM.setFileInputFiles', { files: [backupPath], backendNodeId: chooser.backendNodeId });
    await sleep(3500);
    evidence('import restored 1 recording', await waitText('تسجيلاتك: 1'));
    await patchAudio();
    await evalJs(`window.__played = []`);
    await clickText('سماع تسجيلي');
    await sleep(700);
    evidence('imported recording plays', (await playedBlobs()).length > 0);
    await shot('04-after-import.png');
  }
}

// ---- 6. Book images render: sample lesson per subject ----
const samples = [
  ['arabic', '/curriculum/ar-u1-l2'],
  ['math', '/curriculum/m1-1'],
  ['science', '/recovery/lesson/sc-1-1'],
  ['islamic', '/recovery/lesson/is-2-3'],
  ['ict', '/recovery/lesson/ict-1-1'],
];
for (const [subject, route] of samples) {
  await goto(route, 5500);
  const imgs = await evalJs(`[...document.images].map(i => ({src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight}))`);
  const webps = (imgs || []).filter((i) => i.src.includes('.webp'));
  const loaded = webps.filter((i) => i.w > 0);
  evidence(`book images render: ${subject}`, loaded.length > 0, `${loaded.length}/${webps.length} webp loaded`);
  await shot(`05-book-${subject}.png`);
}

evidence('no page exceptions', errors.length === 0, errors.slice(0, 3).join(' | '));
writeFileSync(join(OUT, 'evidence.json'), JSON.stringify({ target: { subject: target.subject.id, lesson: target.lesson.id, element: target.element, route: lessonRoute }, log, errors }, null, 1));
console.log(`\nEvidence: ${OUT}/evidence.json`);
chrome.kill();
server.close();
