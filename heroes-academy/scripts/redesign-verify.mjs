// Redesign verification: headless smoke of routes + screenshots (tablet/phone)
// + overlap/clipping audit + tap-path test. Serves docs/ on localhost.
// Usage: node scripts/redesign-verify.mjs [docsDir] [outDir] [routesCsv]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const DOCS = process.argv[2] || process.env.HOME + '/workspace/projects/brother-game-r4/docs';
const OUT = process.argv[3] || '/tmp/ha-redesign-shots';
const ROUTES = (process.argv[4] || '/,/home,/subject/arabic,/subject/math,/subject/science,/subject/islamic,/subject/english,/subject/ict,/subject/art,/games,/rewards').split(',');
mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.b64': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/Hero/')) path = path.slice(5);
    if (path === '/Hero' || path === '/' || !extname(path)) path = '/index.html';
    const body = await readFile(join(DOCS, path));
    res.writeHead(200, { 'Content-Type': MIME[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end(''); }
});
await new Promise((r) => server.listen(8797, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:8797';
const chrome = spawn(process.env.HA_CHROME || '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell', [
  '--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-redesign-' + Date.now(),
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-pipe', '--window-size=820,1180', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let id = 0; const pending = new Map(); const errors = []; let buf = ''; let SID;
chrome.stdio[4].on('data', (d) => {
  buf += d.toString(); let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const raw = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!raw.trim()) continue;
    const m = JSON.parse(raw);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  }
});
const send = (method, params = {}, sessionId) => new Promise((res) => {
  const i = ++id; pending.set(i, res);
  const msg = { id: i, method, params }; if (sessionId) msg.sessionId = sessionId;
  chrome.stdio[3].write(JSON.stringify(msg) + '\0');
});
await sleep(2500); console.log('chrome spawned');
const targets = await send('Target.getTargets'); console.log('targets', JSON.stringify(targets).slice(0,200));
const page = targets.result.targetInfos.find((t) => t.type === 'page');
SID = (await send('Target.attachToTarget', { targetId: page.targetId, flatten: true })).result.sessionId;
const S = (m, p) => send(m, p, SID);
await S('Page.enable'); await S('Runtime.enable');
const evalJs = async (expression) => { const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
async function goto(path, wait = 5000) { await S('Page.navigate', { url: ORIGIN + '/Hero' + path }); await sleep(wait); }
async function shot(name) { const s = await S('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/${name}`, Buffer.from(s.result.data, 'base64')); console.log('shot', name); }
const auditJs = `(() => {
  const els = [...document.querySelectorAll('[role="button"],button')];
  const rects = els.map(e => { const r = e.getBoundingClientRect(); const cx=r.x+r.width/2, cy=r.y+r.height/2; const hit=(cx>=0&&cy>=0&&cx<innerWidth&&cy<innerHeight)?document.elementFromPoint(cx,cy):null; const hitBtn=hit?hit.closest('[role="button"],button'):null; return { t:(e.textContent||'').replace(/\s+/g,' ').trim().slice(0,30), x:r.x,y:r.y,w:r.width,h:r.height, dis:e.getAttribute('aria-disabled')==='true'||e.disabled, hitOk:hitBtn===e, scrollClipped: (()=>{ let a=e.parentElement; while(a){ if(a.scrollHeight>a.clientHeight+4 && getComputedStyle(a).overflowY!=='visible'){ const ar=a.getBoundingClientRect(); return r.y+r.h>ar.bottom+2 || r.y<ar.top-2; } a=a.parentElement; } return false; })() }; }).filter(r=>r.hitOk)
    .filter(r => r.w>0 && r.h>0 && r.y >= 0 && r.y+r.h <= innerHeight); // fully visible only; fold-clipped scroll rows are not overlaps
  let overlaps = 0; const pairs=[];
  for (let i=0;i<rects.length;i++) for (let j=i+1;j<rects.length;j++) {
    const a=rects[i],b=rects[j];
    const ox=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x), oy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
    if (ox>4 && oy>4 && !a.scrollClipped && !b.scrollClipped) { overlaps++; if(pairs.length<5) pairs.push(a.t+' <> '+b.t); }
  }
  const small = rects.filter(r=>!r.dis && (r.h<44)).map(r=>r.t+':'+Math.round(r.h));
  const clipped = rects.filter(r=>r.x<-2||r.x+r.w>innerWidth+2).map(r=>r.t);
  return JSON.stringify({buttons:rects.length, overlaps, pairs, small:small.slice(0,8), clipped:clipped.slice(0,8),
    text:(document.body.innerText||'').replace(/\\s+/g,' ').slice(0,160), href:location.pathname});
})()`;
const report = [];
for (const [name, w, h] of (process.env.HA_PHONE_ONLY ? [['phone', 390, 844]] : [['tablet', 820, 1180], ['phone', 390, 844]])) {
  await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
  for (const route of ROUTES) {
    errors.length = 0;
    await goto(route, route === '/' ? 6000 : Number(process.env.HA_WAIT || 4500));
    const a = JSON.parse((await evalJs(auditJs)) || '{}');
    const fn = `${name}-${route.replace(/^\//, '').replace(/\//g, '_') || 'root'}.png`;
    await shot(fn);
    report.push({ viewport: name, route, ...a, errors: [...errors] });
    console.log(name, route, 'btns', a.buttons, 'overlap', a.overlaps, 'small', a.small?.length, 'clip', a.clipped?.length, 'err', errors.length, '|', a.text?.slice(0, 80));
  }
}
// Tap path: home -> primary (1 tap to lesson); home -> subject -> lesson (2 taps)
await S('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 1, mobile: true });
async function clickText(text, wait = 2500) {
  const val = await evalJs(`(() => { const els=[...document.querySelectorAll('[role="button"],button')].filter(e=>(e.textContent||'').includes(${JSON.stringify(text)}) && e.getAttribute('aria-disabled')!=='true'); if(!els.length) return null; const el=els[0]; el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  if (!val) return false;
  const { x, y } = JSON.parse(val);
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(wait); return true;
}
await goto('/home', 5000);
const tap1 = await clickText('تابع من حيث وقفت');
console.log('TAP home->primary clicked', tap1, 'now', await evalJs('location.pathname'));
await shot('tablet-tap1-lesson.png');
await goto('/home', 4500);
const tapA = await clickText('اللغة العربية');
console.log('TAP home->subject clicked', tapA, 'now', await evalJs('location.pathname'));
const tapB = await clickText('ابتهالات');
console.log('TAP subject->lesson clicked', tapB, 'now', await evalJs('location.pathname'));
await shot('tablet-tap2-lesson.png');
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
chrome.kill(); server.close();
console.log('DONE', OUT);
