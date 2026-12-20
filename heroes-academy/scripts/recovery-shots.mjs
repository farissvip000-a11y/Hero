import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const DIST = '/tmp/ha-recovery';
const OUT = process.env.HOME + '/workspace/goals/fariss/hidden_files/recovery/ui-screenshots';
mkdirSync(OUT, { recursive: true });
mkdirSync('/tmp/chrome-recovery-shots15', { recursive: true });
const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-recovery-shots15',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required',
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
  await sleep(5500);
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
  await sleep(1200);
  return ok;
}

const t = await send('Target.createTarget', { url: 'about:blank' });
const att = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true });
SID = att.result.sessionId;
await send('Page.enable', {}, SID);
await send('Runtime.enable', {}, SID);
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, SID);
await send('Page.bringToFront', {}, SID);
await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__errs=[]; window.addEventListener('error', e => window.__errs.push(String((e.error&&e.error.stack)||e.message||e.error))); window.addEventListener('unhandledrejection', e => window.__errs.push('REJ: ' + String((e.reason&&e.reason.stack)||e.reason))); const _ce = console.error; console.error = (...a) => { window.__errs.push(a.map(x => String(x && x.message || x)).join(' ')); _ce(...a); };" }, SID);

await nav('/recovery');
await shot('01-home-hero-world.png');
const checks = await evalJs(`(() => {
  const btns = [...document.querySelectorAll('[role="button"], button')].map(e => {
    const r = e.getBoundingClientRect();
    return { label: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
  }).filter(b => b.w > 0 && b.h > 0);
  const small = btns.filter(b => b.h < 48 || b.w < 48);
  return {
    dir: document.documentElement.getAttribute('dir'),
    lang: document.documentElement.getAttribute('lang'),
    buttons: btns.length,
    smallTargets: small,
    hasPlayNow: document.body.innerText.includes('العب الآن'),
    hasTrialLabel: document.body.innerText.includes('نسخة تجريبية'),
    bodyDir: getComputedStyle(document.body).direction,
    textSample: document.body.innerText.slice(0, 200),
  };
})()`);
console.log('DESIGN_CHECKS', JSON.stringify(checks));

await nav('/recovery/subject/arabic');
await shot('02-subject-arabic.png');
await nav('/recovery/placement/arabic');
await shot('03-placement.png');
await nav('/recovery/subject/arabic');
await evalJs(`(() => { const b = [...document.querySelectorAll('[role="button"]')].find(e => (e.textContent||'').includes('ابدأ') && !(e.textContent||'').includes('لعبة')); if (b) b.click(); return !!b; })()`);
await sleep(3000);
console.log('LESSON_DOM', JSON.stringify(await evalJs(`location.href + ' | errs:' + JSON.stringify(window.__errs||[]).slice(0,1500)`)));
await shot('04-lesson-teach.png');
for (let i = 0; i < 4; i++) {
  const ok = await clickText('التالي');
  if (!ok) break;
}
await shot('05-lesson-practice.png');
for (let i = 0; i < 8; i++) {
  const clicked = await evalJs(`(() => {
    const btns = [...document.querySelectorAll('[role="button"]')].filter(e => {
      const r = e.getBoundingClientRect();
      return r.height >= 48 && r.width >= 48 && !(e.textContent||'').includes('رجوع');
    });
    if (!btns.length) return false;
    btns[0].click();
    return true;
  })()`);
  await sleep(900);
  if (!clicked) break;
}
await shot('06-lesson-after-practice.png');
const hasTest = await evalJs(`document.body.innerText.includes('لعبة الأسئلة')`);
if (hasTest) await shot('07-test-a.png');
await nav('/recovery/subject/math');
await evalJs(`(() => { const b = [...document.querySelectorAll('[role="button"]')].find(e => (e.textContent||'').includes('ابدأ') && !(e.textContent||'').includes('لعبة')); if (b) b.click(); return !!b; })()`);
await sleep(3000);
await shot('08-math-lesson.png');
await nav('/recovery/review/ar-f01');
await shot('09-review.png');
await nav('/recovery/connection');
await shot('10-connection.png');
await nav('/recovery/games/letter');
await shot('11-game-letter-demo.png');
await clickText('العب');
await shot('12-game-letter.png');
await nav('/recovery/games/count');
await clickText('العب');
await shot('13-game-count.png');
await nav('/recovery/games/path');
await clickText('العب');
await shot('14-game-path.png');
await nav('/curriculum');
console.log('CURRICULUM_DOM', JSON.stringify(await evalJs(`document.body.innerText.slice(0, 200)`)));
await nav('/parent');
await shot('15-parent-gate.png');

console.log('ERRORS_COUNT', errors.length);
console.log('ERRORS_ALL', JSON.stringify(errors).slice(0, 4000));
chrome.kill();
process.exit(0);
