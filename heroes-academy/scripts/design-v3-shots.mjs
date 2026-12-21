// Design v3 evidence: headless screenshots (phone 390x844 + tablet
// 820x1180) + rendered-DOM checks (touch targets, contrast pairs,
// RTL, typography) against the exported web build. Serves DIST via
// CDP Fetch interception like recovery-shots.mjs. Plays ar-f01 to the
// result screen with a bank-driven solver to capture the celebration
// sequence mid-flight and at the proud finale.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const DIST = process.env.HA_V09_DIST || '/tmp/ha-v09-dist';
const OUT = process.env.HOME + '/workspace/goals/fariss/hidden_files/design-v3-impl/shots';
mkdirSync(OUT, { recursive: true });
mkdirSync('/tmp/chrome-v09-shots', { recursive: true });

// Solver: match the live item by prompt + full option-text signature
// (prompts repeat with different correct options, so prompt alone is
// ambiguous). Normalization strips bidi marks and emoji so DOM text
// («بَاب 🚪») matches bank text («بَاب»).
const lesson = JSON.parse(readFileSync('src/content/recovery/lessons/ar-f01.json', 'utf8'));
const bank = JSON.parse(readFileSync('src/content/recovery/lessons/ar-f01.bank.json', 'utf8')).bank;
// Canonical form: sorted Arabic-word + emoji tokens (order/«؟»/bidi-proof).
const norm = (s) => {
  const str = (s || '').replace(/[​-‏‪-‮⁦-⁩﻿؟،؛.]/g, '');
  const ar = str.match(/[؀-ۿ]+/g) || [];
  const em = str.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || [];
  return [...ar, ...em].sort().join(' ');
};
const optText = (o) => norm([o.glyph, o.labelAr, o.emoji].filter(Boolean).join(' '));
const ITEMS = [...lesson.practice, ...bank].map((item) => ({
  prompt: norm(item.promptAr),
  opts: (item.options || []).map(optText).sort(),
  correct: optText((item.options || []).find((o) => o.id === item.correctId) || {}),
}));
const ANSWER = {};
for (const it of ITEMS) ANSWER[it.prompt] = it.correct;

const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-v09-shots',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-pipe', '--window-size=390,844', 'about:blank'
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let id = 0; const pending = new Map(); const errors = []; let buf = '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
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
  await sleep(700);
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }, SID);
  writeFileSync(join(OUT, name), Buffer.from(r.result.data, 'base64'));
  console.log('shot', name);
}
async function setViewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }, SID);
  await sleep(600);
}
async function nav(path) {
  await send('Page.navigate', { url: 'https://preview.local/Hero' + path }, SID);
  await sleep(5000);
}
const bodyText = () => evalJs(`document.body.innerText`);
// Read live prompt + option buttons, match against bank signature, click correct.
async function solveCurrent() {
  const live = await evalJs(`(() => {
    const norm = s => { const str=(s||'').replace(/[\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff؟،؛.]/g,''); const ar=str.match(/[\\u0600-\\u06FF]+/g)||[]; const em=str.match(/[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}]/gu)||[]; return [...ar,...em].sort().join(' '); };
    const leaves = [...document.querySelectorAll('*')].filter(e => e.children.length === 0);
    const prompts = ${JSON.stringify(ITEMS.map((i) => i.prompt))};
    let prompt = null;
    for (const e of leaves) { const t = norm(e.textContent); if (prompts.includes(t)) { prompt = t; break; } }
    const btns = [...document.querySelectorAll('[role="button"], button')].filter(e => {
      const r = e.getBoundingClientRect(); const t = norm(e.textContent);
      return r.width >= 40 && r.height >= 40 && t && !t.includes('رجوع') && !t.includes('التالي') && !t.includes('اسمع');
    });
    return { prompt, opts: btns.map(e => norm(e.textContent)) };
  })()`);
  if (!live || !live.prompt) { console.log('SOLVE: no prompt', JSON.stringify(live)); return false; }
  const sig = [...live.opts].sort().join('|');
  const item = ITEMS.find((i) => i.prompt === live.prompt && i.opts.join('|') === sig)
    ?? ITEMS.find((i) => i.prompt === live.prompt && live.opts.includes(i.correct));
  console.log('SOLVE:', live.prompt, '| opts:', JSON.stringify(live.opts), '| matched:', item ? item.correct : 'NONE');
  if (!item) return false;
  await sleep(1300); // stay above the 800ms fast-tap threshold
  return evalJs(`(() => {
    const norm = s => { const str=(s||'').replace(/[\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff؟،؛.]/g,''); const ar=str.match(/[\\u0600-\\u06FF]+/g)||[]; const em=str.match(/[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}]/gu)||[]; return [...ar,...em].sort().join(' '); };
    const btns = [...document.querySelectorAll('[role="button"], button')].filter(e => {
      const r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 40;
    });
    const b = btns.find(e => norm(e.textContent) === ${JSON.stringify('__CORRECT__')});
    if (!b) return false;
    b.scrollIntoView({block:'center'}); b.click(); return true;
  })()`.replace('__CORRECT__', item.correct));
}
async function clickByText(text, exact = false) {
  return evalJs(`(() => {
    const btns = [...document.querySelectorAll('[role="button"], button')];
    const b = btns.find(e => ${exact ? `(e.textContent||'').trim() === ${JSON.stringify(text)}` : `(e.textContent||'').includes(${JSON.stringify(text)})`});
    if (!b) return false;
    b.scrollIntoView({block:'center'});
    b.click();
    return true;
  })()`);
}
const STRIP = `const strip = s => (s||'').replace(/[\\u2066-\\u2069\\u200e\\u200f\\ufeff]/g, '').trim();`;
async function currentPrompt() {
  return evalJs(`(() => {
    ${STRIP}
    const els = [...document.querySelectorAll('*')].filter(e => e.children.length === 0);
    const prompts = ${JSON.stringify(Object.keys(ANSWER))};
    for (const e of els) { const t = strip(e.textContent); if (prompts.includes(t)) return t; }
    return null;
  })()`);
}
async function clickOption(want) {
  return evalJs(`(() => {
    ${STRIP}
    const btns = [...document.querySelectorAll('[role="button"], button')].filter(e => {
      const r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 40;
    });
    const want = ${JSON.stringify(want)};
    let b = btns.find(e => strip(e.textContent) === want);
    if (!b) b = btns.find(e => strip(e.textContent).includes(want) && !strip(e.textContent).includes('التالي'));
    if (!b) return false;
    b.scrollIntoView({block:'center'});
    b.click();
    return true;
  })()`);
}
async function clickOptionByIndex(i) {
  return evalJs(`(() => {
    ${STRIP}
    const btns = [...document.querySelectorAll('[role="button"], button')].filter(e => {
      const r = e.getBoundingClientRect();
      const t = strip(e.textContent);
      return r.width >= 40 && r.height >= 40 && !t.includes('رجوع') && !t.includes('التالي') && !t.includes('اسمع');
    });
    if (!btns[${i}]) return false;
    btns[${i}].scrollIntoView({block:'center'});
    btns[${i}].click();
    return true;
  })()`);
}

// In-page DOM checks: touch targets + contrast of key text pairs + RTL.
const CHECK_JS = `(() => {
  function lum(rgb) {
    const m = rgb.match(/\\d+(\\.\\d+)?/g); if (!m) return null;
    const [r,g,b] = m.slice(0,3).map(v => { v = parseFloat(v)/255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); });
    return 0.2126*r + 0.7152*g + 0.0722*b;
  }
  function ratio(fg, bg) { const a = lum(fg), b = lum(bg); if (a===null||b===null) return null; const hi=Math.max(a,b), lo=Math.min(a,b); return Math.round(((hi+0.05)/(lo+0.05))*100)/100; }
  function effBg(el) {
    let e = el;
    while (e) { const bg = getComputedStyle(e).backgroundColor; if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg; e = e.parentElement; }
    return 'rgb(255,255,255)';
  }
  const btns = [...document.querySelectorAll('[role="button"], button')].map(e => {
    const r = e.getBoundingClientRect();
    return { label: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 36), w: Math.round(r.width), h: Math.round(r.height) };
  }).filter(b => b.w > 0 && b.h > 0);
  const small = btns.filter(b => b.h < 52 || b.w < 52);
  const pairs = [];
  const textEls = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent||'').trim().length > 0);
  const seen = new Set();
  for (const e of textEls) {
    const cs = getComputedStyle(e);
    const key = cs.color + '|' + effBg(e);
    if (seen.has(key)) continue; seen.add(key);
    const fs = parseFloat(cs.fontSize);
    pairs.push({ text: (e.textContent||'').trim().slice(0,24), fg: cs.color, bg: effBg(e), ratio: ratio(cs.color, effBg(e)), fontSize: fs, large: fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700) });
    if (pairs.length >= 40) break;
  }
  const navLabel = textEls.find(e => (e.textContent||'').trim() === 'الرئيسية');
  const bubble = textEls.find(e => (e.textContent||'').includes('أهلًا بطل'));
  return {
    dir: document.documentElement.getAttribute('dir'),
    bodyDir: getComputedStyle(document.body).direction,
    buttons: btns.length,
    minTarget: btns.length ? Math.min(...btns.map(b => Math.min(b.w, b.h))) : null,
    smallTargets: small,
    contrastPairs: pairs,
    contrastFailNormal: pairs.filter(p => p.ratio !== null && p.ratio < 4.5 && !p.large),
    navFont: navLabel ? parseFloat(getComputedStyle(navLabel).fontSize) : null,
    bubbleFont: bubble ? parseFloat(getComputedStyle(bubble).fontSize) : null,
    hasPieceBoard: document.body.innerText.includes('قطع البطل'),
    hasGrowth: document.body.innerText.includes('عالمك ينمو'),
    hasTrial: document.body.innerText.includes('تجريبي'),
    easternDigits: /[٠-٩]/.test(document.body.innerText),
  };
})()`;

const t = await send('Target.createTarget', { url: 'about:blank' });
const att = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true });
SID = att.result.sessionId;
await send('Page.enable', {}, SID);
await send('Runtime.enable', {}, SID);
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, SID);
await send('Page.bringToFront', {}, SID);
await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__errs=[]; window.addEventListener('error', e => window.__errs.push(String((e.error&&e.error.stack)||e.message||e.error))); window.addEventListener('unhandledrejection', e => window.__errs.push('REJ: ' + String((e.reason&&e.reason.stack)||e.reason))); const _ce = console.error; console.error = (...a) => { window.__errs.push(a.map(x => String(x && x.message || x)).join(' ')); _ce(...a); };" }, SID);

const evidence = { phone: {}, tablet: {}, celebration: {}, errors: [] };

async function runViewport(kind, w, h) {
  await setViewport(w, h);
  await nav('/');
  await shot(`${kind}-01-splash.png`);
  await nav('/recovery');
  await shot(`${kind}-02-home.png`);
  evidence[kind].homeChecks = await evalJs(CHECK_JS);
  await nav('/recovery/subject/arabic');
  await shot(`${kind}-03-subject.png`);
  await nav('/recovery/games/letter');
  await shot(`${kind}-04-games.png`);
  await nav('/parent');
  await shot(`${kind}-05-parent.png`);
  evidence[kind].parentChecks = await evalJs(CHECK_JS);
}

await runViewport('phone', 390, 844);

// Lesson flow (phone): teach -> practice -> test A -> celebration.
await setViewport(390, 844);
await nav('/recovery/lesson/ar-f01');
await shot('phone-06-lesson-teach.png');
evidence.phone.lessonChecks = await evalJs(CHECK_JS);
for (let i = 0; i < 5; i++) {
  const ok = await clickByText('التالي');
  if (!ok) break;
  await sleep(1200);
  if ((await bodyText()).includes('لعبة الأسئلة')) break;
}
await shot('phone-07-lesson-practice.png');
// Practice solver: click mapped correct option, then التالي.
// Fallback: try options in turn until solved (practice allows retries).
for (let i = 0; i < 24; i++) {
  const txt = await bodyText();
  if (txt.includes('لعبة الأسئلة —') || txt.includes('🏁')) break;
  if (txt.includes('أحسنت يا بطل')) {
    await clickByText('التالي');
    await sleep(1200);
    continue;
  }
  let clicked = await solveCurrent();
  if (!clicked) clicked = await clickOptionByIndex(i % 4);
  await sleep(1100);
}
await shot('phone-08-test-a.png');
// Test solver: 10 items, signature-matched, >800ms latency each.
for (let i = 0; i < 16; i++) {
  const txt = await bodyText();
  if (txt.includes('الدرس التالي') || txt.includes('قطعة جديدة') || txt.includes('نجحت في لعبة')) break;
  const ok = await solveCurrent();
  if (!ok) { await sleep(1000); continue; }
  await sleep(900);
}
// Capture celebration mid-sequence (~1.2s in) then finale.
await sleep(500);
await shot('phone-09-celebration-mid.png');
await sleep(2200);
await shot('phone-10-celebration-proud.png');
evidence.celebration.text = (await bodyText()).slice(0, 600);
evidence.celebration.checks = await evalJs(CHECK_JS);
// Back home: board should show cape unlocked + next glowing.
await clickByText('العودة إلى البيت');
await sleep(2500);
await shot('phone-11-home-after.png');
evidence.celebration.homeAfter = (await bodyText()).slice(0, 400);

await runViewport('tablet', 820, 1180);
await nav('/recovery/lesson/ar-f01');
await shot('tablet-06-lesson-teach.png');
evidence.tablet.lessonChecks = await evalJs(CHECK_JS);

evidence.errors = errors;
writeFileSync(join(OUT, '..', 'dom-checks-v3.json'), JSON.stringify(evidence, null, 2));
console.log('EVIDENCE_HOME_PHONE', JSON.stringify(evidence.phone.homeChecks).slice(0, 2500));
console.log('EVIDENCE_CELEB', JSON.stringify(evidence.celebration).slice(0, 1500));
console.log('ERRORS_COUNT', errors.length);
console.log('ERRORS_ALL', JSON.stringify(errors).slice(0, 3000));
chrome.kill();
process.exit(0);
