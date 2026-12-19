import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const DIST = process.env.HOME + '/workspace/projects/brother-game-r4/heroes-academy/dist';
const OUT = process.env.HOME + '/workspace/projects/brother-game/screenshots-round4/after';
mkdirSync(OUT, { recursive: true });
const chrome = spawn('/opt/hatch/bin/hatch-chromium-sandbox', [
  '--headless=new', '--no-sandbox', '--user-data-dir=/tmp/chrome-r4-shots',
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
        console.log('404:', path);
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
await sleep(700);
const targets = await send('Target.getTargets');
const page = targets.result.targetInfos.find(t => t.type === 'page');
const att = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
SID = att.result.sessionId;
const S = (m, p) => send(m, p, SID);
await S('Page.enable'); await S('Runtime.enable');
await S('Fetch.enable', { patterns: [{ urlPattern: 'https://preview.local/*' }] });
await S('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 2, mobile: true });

async function goto(path, wait = 4000) {
  await S('Page.navigate', { url: 'https://preview.local/Hero' + path });
  await sleep(wait);
}
async function shot(name) {
  const s = await S('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}`, Buffer.from(s.result.data, 'base64'));
  console.log('shot', name);
}
async function evalJs(expression) {
  const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
}
async function clickText(text) {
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
  await sleep(1500);
  return true;
}

await goto('/', 5000);
await shot('00-welcome.png');
await goto('/home', 4000);
await shot('01-home-art.png');
await goto('/games', 4000);
await shot('02-games-art.png');
await goto('/rewards', 4000);
await shot('03-rewards-stickers.png');
await goto('/parent-audio-review', 4000);
await shot('04-audio-review-pin.png');
await goto('/parent-field-test', 4000);
await shot('05-field-test-pin.png');
await goto('/parent', 4000);
await shot('06-parent.png');
await goto('/curriculum', 4000);
await shot('07-curriculum.png');
console.log('errors:', errors.length ? errors.slice(0, 5) : 'none');
chrome.kill();
process.exit(0);
