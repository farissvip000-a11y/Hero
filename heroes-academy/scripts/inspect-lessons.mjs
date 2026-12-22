// Inspection round (meeting 005, Fariss: «جولة تفقدية للتأكد انه لم تسقط
// اي صفحة»): open EVERY built lesson headless on the built docs (or a
// live URL), tap its first enabled sound button, and prove media plays
// — zero enabled-but-silent. Also: Quran repeat controls, parent
// listening for the 3 ear-priority ayahs, book-image render check.
//
// Usage: node scripts/inspect-lessons.mjs [docsDir|https://.../Hero]
// Output: per-lesson lines + per-subject summary + JSON report to
// /tmp/ha-inspect-report.json. Exit 1 on any failure.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const TARGET = process.argv[2] || join(process.cwd(), '..', 'docs');
const LIVE = /^https?:\/\//.test(TARGET);
const PORT = Number(process.env.HA_INSPECT_PORT || 8801);
const CHROME = process.env.HA_CHROME
  || '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell';

let server = null;
let ORIGIN;
if (LIVE) {
  ORIGIN = TARGET.replace(/\/$/, ''); // includes /Hero prefix
} else {
  if (!existsSync(join(TARGET, 'index.html'))) { console.error('no docs at', TARGET); process.exit(1); }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.startsWith('/Hero/')) path = path.slice(5);
      if (path === '/Hero' || path === '/' || !extname(path)) path = '/index.html';
      const body = await readFile(join(TARGET, path));
      const type = MIME[extname(path)] || 'application/octet-stream';
      const range = req.headers.range && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (range) {
        const start = Number(range[1]);
        const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${body.length}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
        res.end(body.subarray(start, end + 1));
      } else {
        res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
        res.end(body);
      }
    } catch { res.writeHead(404); res.end(''); }
  });
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  ORIGIN = `http://127.0.0.1:${PORT}/Hero`;
}

// ---- lesson inventory -------------------------------------------------
const subjects = JSON.parse(readFileSync('src/content/book/subjects.json', 'utf8'));
const lessonImages = JSON.parse(readFileSync('src/content/book/lesson-images.json', 'utf8'));
const imageRoutes = new Set(Object.values(lessonImages.lessons).map((l) => l.route));
const lessons = new Map(); // route -> {subject, id, title}
for (const s of subjects.subjects) {
  for (const u of s.units) for (const l of u.lessons) {
    if (l.status === 'built') lessons.set(l.route, { subject: s.id, id: l.id, title: l.titleAsPrinted });
  }
}
const recoveryIds = JSON.parse(readFileSync('src/content/recovery/lessons/index.json', 'utf8')).lessons;
for (const id of recoveryIds) {
  const route = `/recovery/lesson/${id}`;
  if (!lessons.has(route)) {
    const subject = id.startsWith('ar-') ? 'arabic-foundation' : id.startsWith('ma-') ? 'math-foundation'
      : id.startsWith('en-') ? 'english-foundation' : id.startsWith('is-') ? 'islamic' : id.split('-')[0];
    lessons.set(route, { subject, id, title: id });
  }
}
console.log(`inspect: ${lessons.size} unique built lessons (book built=${subjects.builtEntries}, recovery=${recoveryIds.length}) target=${ORIGIN}`);

// ---- chrome CDP -------------------------------------------------------
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox',
  '--user-data-dir=/tmp/chrome-inspect-' + Date.now(),
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-pipe', '--window-size=412,915', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0; const pending = new Map(); const mediaHits = []; let buf = ''; let SID;
chrome.stdio[4].on('data', (d) => {
  buf += d.toString(); let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const raw = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!raw.trim()) continue;
    const m = JSON.parse(raw);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Network.responseReceived') {
      const { url, status } = m.params.response;
      if (/\.(ogg|mp3)(\?|$)/.test(url) && (status === 200 || status === 206)) mediaHits.push({ url, status, at: Date.now() });
    }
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
await S('Page.enable'); await S('Runtime.enable'); await S('Network.enable');
await S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
await S('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__haTtsCalls=0;window.__haMediaPlays=[];
    try{const ss=window.speechSynthesis;if(ss){const o=ss.speak.bind(ss);ss.speak=(u)=>{window.__haTtsCalls++;return o(u);};}}catch(e){}
    try{const op=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__haMediaPlays.push(this.currentSrc||this.src||'');return op.apply(this,arguments);};}catch(e){}`,
});
const evalJs = async (expression) => {
  const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text || 'eval failed');
  return r.result?.result?.value;
};
async function goto(path) {
  await S('Page.navigate', { url: ORIGIN + path });
  // wait until app rendered (body text beyond splash) or timeout
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    await sleep(500);
    const st = await evalJs(`(() => { const t = document.body ? document.body.innerText : '';
      return { len: t.length, loading: !!document.getElementById('ha-loading') }; })()`).catch(() => null);
    if (st && !st.loading && st.len > 80) return true;
  }
  return false;
}
async function clickAt(x, y) {
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(80);
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
// First enabled sound button (prefer شرح/آية/بسملة/حرف), scrolled into view.
async function findSoundButton() {
  return evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')];
    const label = (e) => (e.getAttribute('aria-label') || '') + ' ' + (e.innerText || '');
    const isSound = (e) => /اسمع|🔊|Listen/.test(label(e));
    const enabled = (e) => e.getAttribute('aria-disabled') !== 'true' && e.disabled !== true;
    const cands = els.filter((e) => isSound(e) && enabled(e));
    const pref = [/اسمع شرح/, /اسمع الآية/, /اسمع البسملة/, /اسمع الحرف/, /اسمع/, /Listen/, /🔊/];
    let el = null;
    for (const re of pref) { el = cands.find((e) => re.test(label(e))); if (el) break; }
    if (!el) el = cands[0] || null;
    const honest = document.body.innerText.includes('قيد التسجيل');
    const imgs = [...document.querySelectorAll('img')].map((i) => ({ ok: i.complete && i.naturalWidth > 0, src: (i.src || '').split('/').pop() }));
    if (!el) return { btn: null, soundCount: cands.length, honest, imgs };
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { btn: { x: r.x + r.width / 2, y: r.y + r.height / 2, label: label(el).trim().slice(0, 70) },
      soundCount: cands.length, honest, imgs };
  })()`);
}
async function tapAndHear(btn) {
  const before = mediaHits.length;
  const playsBefore = await evalJs('window.__haMediaPlays ? window.__haMediaPlays.length : 0');
  await clickAt(btn.x, btn.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    if (mediaHits.length > before) return { heard: true, via: mediaHits[mediaHits.length - 1].url.split('/').pop() };
    const plays = await evalJs('window.__haMediaPlays ? window.__haMediaPlays.length : 0');
    if (plays > playsBefore) {
      const src = await evalJs('window.__haMediaPlays[window.__haMediaPlays.length-1]');
      return { heard: true, via: 'play() ' + String(src).split('/').pop() };
    }
    await sleep(300);
  }
  return { heard: false };
}

const results = [];
try {
  // Seed mastery so gated curriculum lessons open (test profile only).
  await goto('/home');
  await evalJs(`(() => {
    const ev = { attempts: 10, correct: 10, independentAttempts: 10, independentCorrect: 10,
      hintedCorrect: 0, hintsUsed: 0, maxHintLevel: 0, sessions: 2,
      lastTrainedAt: new Date().toISOString(), lastDay: new Date().toISOString().slice(0,10),
      errorCounts: {}, lastIndependentTest: null,
      retention: { stage: 0, nextDueAt: null, lastPassedAt: null },
      history: [{ day: '2026-12-20', attempts: 5, correct: 5 }, { day: '2026-12-21', attempts: 5, correct: 5 }],
      streak: 10, nextReview: '', firstTempMasteredAt: null };
    const skills = ['math-counting','math-quantity-match','math-add-concrete','math-add-carry','math-sub-borrow','math-place-value','math-large-numbers','math-multiplication','math-division','math-fractions','math-measurement','math-geometry','math-angles'];
    const mastery = {}; for (const k of skills) mastery[k] = ev;
    localStorage.setItem('mastery', JSON.stringify(mastery));
    localStorage.setItem('storageVersion', '2');
  })()`);

  for (const [route, meta] of lessons) {
    const rendered = await goto(route);
    await sleep(900); // let lazy chunks/buttons settle
    const found = await findSoundButton().catch(() => null);
    let rec = { route, ...meta, rendered, soundButtons: found?.soundCount ?? 0,
      honestMissing: !!found?.honest, images: found?.imgs ?? [],
      imageExpected: imageRoutes.has(route), heard: false, via: null, btnLabel: found?.btn?.label ?? null };
    if (rendered && found?.btn) {
      const r = await tapAndHear(found.btn);
      rec.heard = r.heard; rec.via = r.via ?? null;
      if (!r.heard) { // honest state may appear after tap
        rec.honestMissing = await evalJs(`document.body.innerText.includes('قيد التسجيل')`).catch(() => false);
      }
    }
    rec.ok = rendered && (rec.heard || (rec.soundButtons === 0 && rec.honestMissing));
    rec.imageOk = !rec.imageExpected || rec.images.some((i) => i.ok);
    results.push(rec);
    console.log(`${rec.ok ? 'PASS' : 'FAIL'} ${meta.subject} ${route} rendered=${rendered} soundBtns=${rec.soundButtons} heard=${rec.heard}${rec.via ? ' via ' + rec.via : ''} honest=${rec.honestMissing} img=${rec.images.filter((i) => i.ok).length}/${rec.images.length}${rec.imageExpected ? ' (expected)' : ''} btn=«${rec.btnLabel ?? '—'}»`);
  }

  // Quran repeat controls (Ash-Shams lesson): select ×3 then play repeat.
  await goto('/recovery/lesson/is-1-h1');
  await sleep(1200);
  const repeatBtn = await evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')];
    const el = els.find((e) => (e.getAttribute('aria-label') || '').includes('شغّل تكرار الآية'));
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: el.getAttribute('aria-label') };
  })()`);
  let repeatOk = false; let repeatVia = null;
  if (repeatBtn) { const r = await tapAndHear(repeatBtn); repeatOk = r.heard; repeatVia = r.via; }
  console.log(`${repeatOk ? 'PASS' : 'FAIL'} quran-repeat is-1-h1 btn=${repeatBtn ? 'found' : 'MISSING'} heard=${repeatOk} via=${repeatVia}`);
  results.push({ route: 'quran-repeat', subject: 'islamic', ok: repeatOk, heard: repeatOk, via: repeatVia });

  // Parent listening: 3 ear-priority ayahs (PIN setup 1234 first).
  await goto('/parent');
  await sleep(1200);
  const barrier = await evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')];
    const el = els.find((e) => ((e.getAttribute('aria-label') || '') + (e.innerText || '')).includes('أنا ولي الأمر'));
    if (!el) return null; const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (barrier) {
    await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: barrier.x, y: barrier.y, button: 'left', clickCount: 1 });
    await sleep(3600);
    await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: barrier.x, y: barrier.y, button: 'left', clickCount: 1 });
    await sleep(900);
    const setPin = async (label, value) => {
      const rect = await evalJs(`(() => { const el = document.querySelector('input[aria-label="${label}"]');
        if (!el) return null; const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (!rect) return false;
      await clickAt(rect.x, rect.y);
      await S('Input.insertText', { text: value });
      return true;
    };
    const setupShown = await evalJs(`document.body.innerText.includes('أنشئ رقمًا سريًا')`);
    if (setupShown) {
      await setPin('الرقم السري الجديد', '1234');
      await setPin('تأكيد الرقم السري', '1234');
      const save = await evalJs(`(() => { const els=[...document.querySelectorAll('[role="button"],button')];
        const el=els.find(e=>((e.getAttribute('aria-label')||'')+(e.innerText||'')).includes('حفظ الرقم'));
        if(!el) return null; el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
      if (save) await clickAt(save.x, save.y);
      await sleep(2000);
    } else {
      await setPin('الرقم السري', '1234');
      const open = await evalJs(`(() => { const els=[...document.querySelectorAll('[role="button"],button')];
        const el=els.find(e=>((e.getAttribute('aria-label')||'')+(e.innerText||'')).trim().startsWith('فتح'));
        if(!el) return null; const r=el.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
      if (open) await clickAt(open.x, open.y);
      await sleep(2000);
    }
  }
  for (const ref of ['المرسلات', 'النبأ', 'النازعات']) {
    const btn = await evalJs(`(() => {
      const els = [...document.querySelectorAll('[role="button"],button')];
      const el = els.find((e) => ((e.getAttribute('aria-label') || '') + (e.innerText || '')).includes(${JSON.stringify(ref)})
        && ((e.getAttribute('aria-label') || '') + (e.innerText || '')).includes('بانتظار سماعك'));
      if (!el) return null; el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: (el.innerText || '').slice(0, 60) };
    })()`);
    let ok = false; let via = null;
    if (btn) { await sleep(400); const b2 = await evalJs(`(() => {
        const els = [...document.querySelectorAll('[role="button"],button')];
        const el = els.find((e) => ((e.getAttribute('aria-label') || '') + (e.innerText || '')).includes(${JSON.stringify(ref)})
          && ((e.getAttribute('aria-label') || '') + (e.innerText || '')).includes('بانتظار سماعك'));
        if (!el) return null; const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      const r = await tapAndHear(b2 || btn); ok = r.heard; via = r.via; }
    console.log(`${ok ? 'PASS' : 'FAIL'} parent-listening ${ref} btn=${btn ? 'found' : 'MISSING'} heard=${ok} via=${via}`);
    results.push({ route: `parent-listening-${ref}`, subject: 'parent', ok, heard: ok, via });
  }
} catch (e) {
  console.error('inspect runner error', e);
  results.push({ route: 'runner', subject: 'runner', ok: false, error: String(e && e.message || e) });
} finally {
  chrome.kill();
  if (server) server.close();
}
const bySubject = {};
for (const r of results) {
  bySubject[r.subject] = bySubject[r.subject] || { total: 0, ok: 0, heard: 0, honest: 0, imgExpected: 0, imgOk: 0 };
  const b = bySubject[r.subject];
  b.total += 1; if (r.ok) b.ok += 1; if (r.heard) b.heard += 1;
  if (r.honestMissing && !r.heard) b.honest += 1;
  if (r.imageExpected) { b.imgExpected += 1; if (r.imageOk) b.imgOk += 1; }
}
console.log('\n=== per-subject ===');
for (const [s, b] of Object.entries(bySubject)) {
  console.log(`${s}: ${b.ok}/${b.total} ok, heard=${b.heard}, honest-missing=${b.honest}, images ${b.imgOk}/${b.imgExpected}`);
}
const failed = results.filter((r) => !r.ok);
console.log(`\ninspect: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED:', failed.map((f) => f.route).join(', '));
await writeFile('/tmp/ha-inspect-report.json', JSON.stringify({ target: ORIGIN, bySubject, results }, null, 1));
process.exit(failed.length ? 1 : 0);
