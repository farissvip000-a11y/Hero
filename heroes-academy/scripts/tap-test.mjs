// Publish tap-test gate (meeting 005): headless taps on the BUILT docs
// proving no enabled sound button is silent — the exact regression
// that shipped in v0.10.0/v0.11.0 (recovery lesson sound buttons
// vanished, parent button looked broken) must fail the publish.
//
// Taps: baa letter, recovery lesson ar-f01, math curriculum m1-1,
// basmala + Ash-Shams ayah (is-1-h1), parent button (visible without
// scrolling, ≥48dp, long-press progress, PIN setup, wrong/right PIN),
// and the ar-u1-l1 instruction button (clip or honest «قيد التسجيل»,
// NEVER device TTS).
//
// A button that is honestly absent/disabled with a «قيد التسجيل»
// notice passes (clip not generated yet); an ENABLED button that
// produces no media playback within the wait FAILS the publish.
//
// Usage: node scripts/tap-test.mjs [docsDir]
// Env: HA_CHROME (chromium path), HA_TAP_PORT (default 8799).
// Exit 0 = all pass, 1 = failure. Target runtime < 2 minutes.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { existsSync } from 'node:fs';

const DOCS = process.argv[2] || process.env.HA_DOCS_DIR || join(process.cwd(), '..', 'docs');
const PORT = Number(process.env.HA_TAP_PORT || 8799);
const CHROME = process.env.HA_CHROME
  || '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell';
if (!existsSync(join(DOCS, 'index.html'))) {
  console.error(`tap-test: no built docs at ${DOCS} (index.html missing)`);
  process.exit(1);
}
if (!existsSync(CHROME)) {
  console.error(`tap-test: chromium not found at ${CHROME} (set HA_CHROME)`);
  process.exit(1);
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/Hero/')) path = path.slice(5);
    if (path === '/Hero' || path === '/' || !extname(path)) path = '/index.html';
    const body = await readFile(join(DOCS, path));
    const type = MIME[extname(path)] || 'application/octet-stream';
    // Range support so media elements can stream like on GitHub Pages.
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
const ORIGIN = `http://127.0.0.1:${PORT}`;

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox',
  '--user-data-dir=/tmp/chrome-tap-test-' + Date.now(),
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
      if (/\.(ogg|mp3)(\?|$)/.test(url) && (status === 200 || status === 206)) {
        mediaHits.push({ url, status, at: Date.now() });
      }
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
// Instrument TTS + media element playback before any app code runs.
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
async function goto(path, wait = 4500) {
  await S('Page.navigate', { url: ORIGIN + '/Hero' + path });
  await sleep(wait);
}
async function waitForText(text, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const found = await evalJs(`document.body && document.body.innerText.includes(${JSON.stringify(text)})`);
    if (found) return true;
    await sleep(400);
  }
  return false;
}
// Find a button by aria-label or visible text (substring), scroll-free
// rect included. Returns {x,y,w,h,label,text,disabled} or null.
async function findButton(needle) {
  return evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')];
    const el = els.find((e) => (e.getAttribute('aria-label')||'').includes(${JSON.stringify(needle)})
      || (e.innerText||'').includes(${JSON.stringify(needle)}));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width/2, y: r.y + r.height/2, top: r.top, bottom: r.bottom,
      w: r.width, h: r.height, label: el.getAttribute('aria-label')||'',
      text: (el.innerText||'').slice(0,80),
      disabled: el.getAttribute('aria-disabled') === 'true' || el.disabled === true };
  })()`);
}
async function clickAt(x, y) {
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(80);
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function scrollToButton(needle) {
  await evalJs(`(() => {
    const els = [...document.querySelectorAll('[role="button"],button')];
    const el = els.find((e) => (e.getAttribute('aria-label')||'').includes(${JSON.stringify(needle)})
      || (e.innerText||'').includes(${JSON.stringify(needle)}));
    if (el) el.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(500);
  return findButton(needle);
}
const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} — ${detail}`);
}
// Tap a sound button; pass iff media actually plays (network media
// response or HTMLMediaElement.play) shortly after the tap.
async function tapSound(name, needle, { honestMissingOk = false } = {}) {
  const btn = await scrollToButton(needle);
  if (!btn) {
    const missing = await evalJs(`document.body.innerText.includes('قيد التسجيل')`);
    if (honestMissingOk && missing) return record(name, true, 'honest «قيد التسجيل» state (clip not generated yet)');
    return record(name, false, `button «${needle}» not found${missing ? ' (only قيد التسجيل notice)' : ''}`);
  }
  if (btn.disabled) return record(name, honestMissingOk, `button «${needle}» disabled`);
  const before = mediaHits.length;
  const playsBefore = await evalJs('window.__haMediaPlays ? window.__haMediaPlays.length : 0');
  await clickAt(btn.x, btn.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 5000) {
    if (mediaHits.length > before) {
      return record(name, true, `media ${mediaHits[mediaHits.length - 1].url.split('/').pop()} ${mediaHits[mediaHits.length - 1].status}`);
    }
    const plays = await evalJs('window.__haMediaPlays ? window.__haMediaPlays.length : 0');
    if (plays > playsBefore) return record(name, true, 'media element play()');
    await sleep(300);
  }
  return record(name, false, `ENABLED-BUT-SILENT: «${needle}» tapped, no media playback`);
}

try {
  // 1) Parent button on home: named, prominent, visible w/o scrolling.
  await goto('/home');
  await waitForText('ولي الأمر');
  const parent = await findButton('ولي الأمر');
  if (!parent) record('parent-button', false, '«ولي الأمر» button not found on /home');
  else {
    const visible = parent.top >= 0 && parent.bottom <= 915;
    record('parent-button-visible', visible && parent.h >= 48,
      `top=${Math.round(parent.top)} bottom=${Math.round(parent.bottom)} h=${Math.round(parent.h)} label=«${parent.label}»`);
    await clickAt(parent.x, parent.y);
    await sleep(2500);
    const onParent = await evalJs(`location.pathname.includes('/parent')`);
    const barrier = await findButton('أنا ولي الأمر');
    record('parent-opens-pin-gate', !!onParent && !!barrier,
      `path=${await evalJs('location.pathname')} barrier=${barrier ? 'found' : 'missing'}`);
    if (barrier) {
      // Quick tap: must explain itself (early-release hint), not silence.
      await clickAt(barrier.x, barrier.y);
      await sleep(600);
      const hint = await evalJs(`document.body.innerText.includes('واصل الضغط')`);
      record('parent-longpress-hint', !!hint, hint ? 'early-release hint shown'
        : 'no feedback on quick tap; body=' + JSON.stringify(await evalJs('document.body.innerText.slice(0,300)')));
      // Hold 3s with visible progress, then PIN setup appears.
      const b2 = await findButton('أنا ولي الأمر');
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: b2.x, y: b2.y, button: 'left', clickCount: 1 });
      await sleep(1500);
      const progress = await evalJs(`(() => { const el = document.querySelector('[role="progressbar"]');
        if (!el) return null;
        const now = el.getAttribute('aria-valuenow');
        if (now !== null) return now;
        const fill = document.querySelector('[data-testid="hold-progress-fill"]');
        if (fill && el.getBoundingClientRect().width > 0) {
          return String(Math.round(100 * fill.getBoundingClientRect().width / el.getBoundingClientRect().width));
        }
        return null; })()`);
      record('parent-longpress-progress', progress !== null && Number(progress) > 0,
        `progressbar aria-valuenow=${progress} mid-hold` + (progress === null
          ? '; roles=' + JSON.stringify(await evalJs(`[...document.querySelectorAll('[role]')].map(e=>e.getAttribute('role')).join(',')`)) : ''));
      await sleep(2200);
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b2.x, y: b2.y, button: 'left', clickCount: 1 });
      await sleep(800);
      const setup = await evalJs(`document.body.innerText.includes('أنشئ رقمًا سريًا')`);
      record('parent-pin-setup', !!setup, setup ? 'PIN setup form after 3s hold' : 'setup form missing');
      if (setup) {
        const setPin = async (label, value) => {
          const rect = await evalJs(`(() => { const el = document.querySelector('input[aria-label="${label}"]');
            if (!el) return null; const r = el.getBoundingClientRect();
            return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
          if (!rect) return false;
          await clickAt(rect.x, rect.y);
          await S('Input.insertText', { text: value });
          return true;
        };
        await setPin('الرقم السري الجديد', '1234');
        await setPin('تأكيد الرقم السري', '1234');
        const save = await scrollToButton('حفظ الرقم');
        if (save) await clickAt(save.x, save.y);
        await sleep(2500);
        const panel = await evalJs(`document.body.innerText.includes('إعدادات التطبيق')`);
        record('parent-pin-create+settings', !!panel, panel ? 'panel + settings reachable after PIN' : 'panel/settings not reached');
        // Relock by leaving, then wrong PIN rejected, right PIN opens.
        await goto('/home', 3000);
        await goto('/parent', 3000);
        await waitForText('الرقم السري');
        await setPin('الرقم السري', '0000');
        let open = await scrollToButton('فتح');
        if (open) await clickAt(open.x, open.y);
        await sleep(1500);
        const wrong = await evalJs(`document.body.innerText.includes('غير صحيح')`);
        record('parent-wrong-pin', !!wrong, wrong ? 'wrong PIN rejected with message' : 'wrong PIN not rejected visibly');
        await setPin('الرقم السري', '1234');
        open = await scrollToButton('فتح');
        if (open) await clickAt(open.x, open.y);
        await sleep(2500);
        const panel2 = await evalJs(`document.body.innerText.includes('إعدادات التطبيق')`);
        record('parent-right-pin', !!panel2, panel2 ? 'right PIN opens panel' : 'right PIN did not open panel');
      }
    }
  }

  // 2) Baa letter sound.
  await goto('/arabic/ar-02');
  await waitForText('باء');
  await tapSound('baa-letter', 'اسمع الحرف');

  // 3) Recovery lesson ar-f01 (the v0.11 silent regression).
  await goto('/recovery/lesson/ar-f01');
  await waitForText('اسمع');
  await tapSound('recovery-ar-f01', 'اسمع');
  const trialLabel = await evalJs(`document.body.innerText.includes('اعتماد فارس النهائي')`);
  record('recovery-trial-label', !!trialLabel, trialLabel ? 'honest trial label visible' : 'trial label missing');

  // 4) Math curriculum lesson m1-1 sound button. The lesson sits
  // behind the math-ladder mastery gate, so seed proven mastery for
  // the prerequisite skills first (test profile only, fresh browser).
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
  await goto('/curriculum/m1-1');
  const mathReady = await waitForText('شرح الدرس');
  if (!mathReady) {
    record('math-m1-1', false, 'lesson did not render; body=' +
      JSON.stringify(await evalJs('document.body.innerText.slice(0,400)')));
  } else {
    await tapSound('math-m1-1', 'اسمع شرح الدرس', { honestMissingOk: true });
  }

  // 5) Basmala + Ash-Shams (official reciter only).
  await goto('/recovery/lesson/is-1-h1');
  await waitForText('البسملة');
  await tapSound('basmala', 'اسمع البسملة');
  await tapSound('ash-shams-ayah', 'اسمع الآية');

  // 6) Instruction button ar-u1-l1: clip or honest state, never TTS.
  await goto('/curriculum/ar-u1-l1');
  await sleep(1500);
  const ttsBefore = await evalJs('window.__haTtsCalls || 0');
  const instr = await findButton('اسمع التعليمات');
  if (instr && !instr.disabled) {
    const before = mediaHits.length;
    await clickAt(instr.x, instr.y);
    await sleep(2500);
    const played = mediaHits.length > before;
    const missingShown = await evalJs(`document.body.innerText.includes('قيد التسجيل')`);
    record('instruction-ar-u1-l1', played || !!missingShown,
      played ? 'instruction clip played' : missingShown ? 'honest «قيد التسجيل» after tap' : 'enabled-but-silent instruction button');
  } else {
    const missingShown = await evalJs(`document.body.innerText.includes('قيد التسجيل')`);
    record('instruction-ar-u1-l1', !!missingShown,
      missingShown ? 'honest «قيد التسجيل» state, no silent button' : 'no instruction button and no honest state');
  }
  const ttsAfter = await evalJs('window.__haTtsCalls || 0');
  record('instruction-no-device-tts', ttsAfter === ttsBefore,
    `speechSynthesis calls before=${ttsBefore} after=${ttsAfter}`);
} catch (e) {
  record('tap-test-runner', false, String(e && e.message || e));
} finally {
  chrome.kill();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\ntap-test: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.error(`tap-test FAILED: ${failed.map((f) => f.name).join(', ')} — publish blocked`);
  process.exit(1);
}
console.log('tap-test OK — no enabled-but-silent sound button');
