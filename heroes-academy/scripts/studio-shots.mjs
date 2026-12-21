// Headless screenshots of the Audio Studio screens (Round 2 evidence).
// Serves /tmp/ha-studio via CDP Fetch interception, seeds a parent PIN
// (1234) + sample studio state, unlocks, and captures queue / record /
// approvals / timing. Microphone recording itself cannot run headless —
// device mic evidence remains Fariss-gated (S1/S6 in the design doc).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const DIST = '/tmp/ha-studio';
const OUT = process.env.HOME + '/workspace/goals/fariss/hidden_files/recovery/ui-screenshots/studio';
mkdirSync(OUT, { recursive: true });
mkdirSync('/tmp/chrome-studio-shots', { recursive: true });
const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-studio-shots',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required',
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
  '--remote-debugging-pipe', '--window-size=420,900', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let id = 0; const pending = new Map(); const errors = []; let buf = '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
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
      const file = join(DIST, path);
      if (existsSync(file) && statSync(file).isFile()) {
        const body = readFileSync(file).toString('base64');
        send('Fetch.fulfillRequest', {
          requestId: m.params.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: MIME[extname(file)] || 'application/octet-stream' }],
          body
        }, SID);
      } else {
        send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 404, body: '' }, SID);
      }
    }
  }
});
function send(method, params = {}, sessionId) {
  return new Promise(res => {
    const mid = ++id; pending.set(mid, res);
    chrome.stdio[3].write(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  });
}
async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, SID);
  return r.result?.result?.value;
}
async function shot(name) {
  await evalJs(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  await sleep(900);
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }, SID);
  writeFileSync(join(OUT, name), Buffer.from(r.result.data, 'base64'));
  console.log('shot', name);
}
async function nav(path) {
  await send('Page.navigate', { url: 'https://preview.local/Hero' + path }, SID);
  await sleep(5000);
}
async function clickText(text) {
  const ok = await evalJs(`(() => {
    const els = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent||'').includes(${JSON.stringify(text)}));
    if (!els.length) return false;
    let el = els[0];
    for (let i = 0; i < 6 && el; i++) { if (el.getAttribute && (el.getAttribute('role') === 'button' || el.onclick)) break; el = el.parentElement; }
    (el || els[0]).click();
    return true;
  })()`);
  await sleep(1500);
  return ok;
}

const PIN_RECORD = 'v2:studiosalt1234:a98862af34e61372836f4c9f3590b9f94246be4d9701553e71122bffe9efc86e';
const seedStudio = {
  version: 1,
  clips: {
    sample_haraka_01_fatha: {
      status: 'recorded',
      takes: [{ id: 'take-1-1', uri: 'file:///studio/sample_haraka_01_fatha/take-1.m4a', durationMs: 1800, createdAt: '2026-12-20T20:00:00.000Z', peakDb: -12, likelySilent: false, sizeBytes: 14400 }],
      selectedTakeId: 'take-1-1', reviewState: 're-recorded', exportedAt: null, reviewedAt: null, reviewNote: ''
    },
    sample_haraka_02_fatha: {
      status: 'recorded',
      takes: [
        { id: 'take-1-2', uri: 'file:///studio/sample_haraka_02_fatha/take-1.m4a', durationMs: 1600, createdAt: '2026-12-20T20:01:00.000Z', peakDb: -50, likelySilent: true, sizeBytes: 12800 },
        { id: 'take-2-3', uri: 'file:///studio/sample_haraka_02_fatha/take-2.m4a', durationMs: 1900, createdAt: '2026-12-20T20:02:00.000Z', peakDb: -10, likelySilent: false, sizeBytes: 15200 }
      ],
      selectedTakeId: 'take-2-3', reviewState: 're-recorded', exportedAt: null, reviewedAt: null, reviewNote: ''
    },
    sample_haraka_03_fatha: {
      status: 'exported',
      takes: [{ id: 'take-1-4', uri: 'file:///studio/sample_haraka_03_fatha/take-1.m4a', durationMs: 1700, createdAt: '2026-12-20T20:03:00.000Z', peakDb: -11, likelySilent: false, sizeBytes: 13600 }],
      selectedTakeId: 'take-1-4', reviewState: 'approved', exportedAt: '2026-12-20T20:10:00.000Z', reviewedAt: '2026-12-20T20:09:00.000Z', reviewNote: ''
    }
  }
};
const seedScript = `
  try {
    localStorage.setItem('parentPin', ${JSON.stringify(PIN_RECORD)});
    localStorage.setItem('ha.audioStudio.v1', ${JSON.stringify(JSON.stringify(seedStudio))});
  } catch (e) {}
  window.__errs=[]; window.addEventListener('error', e => window.__errs.push(String((e.error&&e.error.stack)||e.message||e.error)));
  window.addEventListener('unhandledrejection', e => window.__errs.push('REJ: ' + String((e.reason&&e.reason.stack)||e.reason)));
`;

const t = await send('Target.createTarget', { url: 'about:blank' });
const att = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true });
SID = att.result.sessionId;
await send('Page.enable', {}, SID);
await send('Runtime.enable', {}, SID);
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, SID);
await send('Page.bringToFront', {}, SID);
await send('Page.addScriptToEvaluateOnNewDocument', { source: seedScript }, SID);

async function unlock() {
  const typed = await evalJs(`(() => {
    const input = document.querySelector('input');
    if (!input) return 'no-input';
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '1234');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return 'typed';
  })()`);
  await sleep(600);
  const clicked = await clickText('فتح');
  await sleep(2000);
  const body = await evalJs(`document.body.innerText.slice(0, 300)`);
  console.log('UNLOCK', typed, clicked, JSON.stringify(body));
}

await nav('/parent-studio');
await shot('01-studio-pin-gate.png');
await unlock();
await shot('02-studio-queue.png');
const queueChecks = await evalJs(`(() => {
  const txt = document.body.innerText;
  const btns = [...document.querySelectorAll('[role="button"], button')].map(e => {
    const r = e.getBoundingClientRect();
    return { label: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 50), w: Math.round(r.width), h: Math.round(r.height) };
  }).filter(b => b.w > 0 && b.h > 0);
  return {
    hasProgress: txt.includes('3 من 153'),
    hasBatches: txt.includes('الحركات — دفعة 1'),
    hasStorage: txt.includes('التخزين المحلي'),
    hasExport: txt.includes('تصدير حزمة التسجيلات'),
    hasMicCard: txt.includes('إذن الميكروفون'),
    smallTargets: btns.filter(b => b.h < 48).map(b => b.label + ':' + b.h),
    dir: getComputedStyle(document.body).direction,
  };
})()`);
console.log('QUEUE_CHECKS', JSON.stringify(queueChecks));

await nav('/parent-studio-record?key=sample_haraka_02_fatha');
await unlock();
await sleep(1500);
await shot('03-studio-record.png');
const recChecks = await evalJs(`(() => {
  const txt = document.body.innerText;
  return {
    hasBigText: txt.includes('بَ'),
    hasTakes: txt.includes('اللقطات (2)'),
    hasSilentFlag: txt.includes('تبدو صامتة'),
    hasRecordBtn: txt.includes('تسجيل'),
    hasCompare: txt.includes('للمقارنة فقط'),
    errs: (window.__errs || []).slice(0, 3),
  };
})()`);
console.log('RECORD_CHECKS', JSON.stringify(recChecks));

await nav('/parent-studio-approvals');
await unlock();
await sleep(1500);
await shot('04-studio-approvals.png');
const appChecks = await evalJs(`(() => {
  const txt = document.body.innerText;
  return {
    hasQueue: txt.includes('بانتظار سماعك واعتمادك (2)'),
    hasApprovedSection: txt.includes('معتمد محليًا (1)'),
    approveGated: txt.includes('اسمع أولًا'),
    hasRedo: txt.includes('إعادة تسجيل'),
  };
})()`);
console.log('APPROVAL_CHECKS', JSON.stringify(appChecks));

await nav('/parent-studio-timing');
await unlock();
await sleep(4000);
await shot('05-studio-timing.png');
const timChecks = await evalJs(`(() => {
  const txt = document.body.innerText;
  return {
    hasWords: txt.includes('مسائي') || txt.includes('مُسَائِي'),
    hasNudge: txt.includes('50ms') || txt.includes('الكلمة المحددة'),
    hasSave: txt.includes('حفظ التوقيت'),
    hasEvidence: txt.includes('محاذاة آلية') || txt.includes('تقديري') || txt.includes('يحتاج مراجعة') || txt.includes('بانتظار'),
    errs: (window.__errs || []).slice(0, 3),
  };
})()`);
console.log('TIMING_CHECKS', JSON.stringify(timChecks));

await evalJs(`(() => { const chips = [...document.querySelectorAll('[role="button"]')].filter(e => (e.getAttribute('aria-label')||'').startsWith('كلمة')); if (chips[1]) { chips[1].click(); chips[1].scrollIntoView({ block: 'center' }); } return chips.length; })()`);
await sleep(1500);
const nudgeChecks = await evalJs(`(() => {
  const txt = document.body.innerText;
  return { hasNudge: txt.includes('الكلمة المحددة') && txt.includes('50ms'), hasApprove: txt.includes('اعتماد'), hasExport: txt.includes('تصدير ملف التوقيت') };
})()`);
console.log('NUDGE_CHECKS', JSON.stringify(nudgeChecks));
await shot('06-studio-timing-nudge.png');

// --- Machine-verified Quran trial playback (is-1-h1 consumer) ---
await nav('/recovery/lesson/is-1-h1');
await sleep(3000);
await shot('07-quran-lesson-trial.png');
const quranChecks = await evalJs(`(() => {
  const txt = document.body.innerText;
  const playBtns = [...document.querySelectorAll('[role="button"]')].filter(e => (e.getAttribute('aria-label')||'').includes('اسمع التلاوة'));
  return {
    hasTrialLabel: txt.includes('تحقق آلي — قبول فارس معلّق'),
    hasAttribution: txt.includes('مشاري راشد العفاسي') && txt.includes('AlQuran Cloud'),
    hasBasmalaText: txt.includes('بِسْمِ'),
    playButtons: playBtns.length,
    noPendingNotice: !txt.includes('التلاوة بصوت القارئ قريبًا') && !txt.includes('الصوت قيد المراجعة'),
    errs: (window.__errs || []).slice(0, 3),
  };
})()`);
console.log('QURAN_CHECKS', JSON.stringify(quranChecks));
await evalJs(`(() => { const b = [...document.querySelectorAll('[role="button"]')].find(e => (e.getAttribute('aria-label')||'').includes('اسمع التلاوة')); if (b) b.click(); return !!b; })()`);
await sleep(2500);
await shot('08-quran-lesson-playing.png');
const playState = await evalJs(`(() => {
  const txt = document.body.innerText;
  const audios = [...document.querySelectorAll('audio')].map(a => ({ paused: a.paused, src: (a.currentSrc || a.src || '').slice(-40), t: a.currentTime }));
  const resources = performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('quran_091'));
  return { playingIndicator: txt.includes('🔊…'), playFailed: txt.includes('تعذّر تشغيل الصوت'), audios, quranFetches: resources.length, errs: (window.__errs || []).slice(0, 3) };
})()`);
console.log('QURAN_PLAY_STATE', JSON.stringify(playState));

console.log('ERRORS', JSON.stringify(errors.slice(0, 8)));
chrome.kill();
process.exit(0);
