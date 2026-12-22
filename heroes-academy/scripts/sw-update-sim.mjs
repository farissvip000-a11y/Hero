// SW update-path simulation (Round 7): runs the real built sw.js files
// (old build + new build) in a mocked SW environment and verifies the
// update mechanics: new shell cache installs, old shell cache is
// deleted on activate, the audio cache survives, and every precache
// URL resolves to a real file in the new build. The headless sandbox
// cannot register a live SW (script fetch bypasses CDP interception;
// localhost networking is unreliable there), so this simulation plus
// the harness build-swap test are the update evidence; a live SW
// registration check remains part of Fariss's device session.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const OLD_DOCS = process.env.HA_OLD_DOCS || (process.env.HOME + '/workspace/ha-r6-wt/docs');
const NEW_DOCS = process.argv[2] || (process.env.HOME + '/workspace/projects/brother-game-r4/docs');

function makeEnv(initialDocsDir) {
  let docsDir = initialDocsDir;
  const cachesStore = new Map(); // name -> Map(url -> response)
  const listeners = {};
  const env = {
    cachesStore,
    self: null,
    setDocsDir(d) { docsDir = d; },
  };
  const fetchMock = async (req) => {
    const url = typeof req === 'string' ? req : req.url;
    let path = new URL(url, 'https://preview.local').pathname;
    if (path.startsWith('/Hero/')) path = path.slice(5);
    if (path === '/Hero' || path === '/') path = '/index.html';
    const file = join(docsDir, path);
    if (!existsSync(file)) return { status: 404, ok: false, clone() { return this; }, async blob() { return { size: 0 }; } };
    const body = readFileSync(file);
    return {
      status: 200, ok: true, headers: { get: () => null },
      clone() { return this; },
      async blob() { return { size: body.length }; },
      async arrayBuffer() { return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength); },
      async text() { return body.toString('utf-8'); },
    };
  };
  const caches = {
    async open(name) {
      if (!cachesStore.has(name)) cachesStore.set(name, new Map());
      const store = cachesStore.get(name);
      return {
        async addAll(reqs) {
          for (const r of reqs) {
            const res = await fetchMock(r);
            if (res.status !== 200) throw new Error('precache failed: ' + (typeof r === 'string' ? r : r.url));
            store.set(typeof r === 'string' ? r : r.url, res);
          }
        },
        async match(req) { return store.get(typeof req === 'string' ? req : req.url); },
        async put(req, res) { store.set(typeof req === 'string' ? req : req.url, res); },
        async delete(req) { return store.delete(typeof req === 'string' ? req : req.url); },
        async keys() { return [...store.keys()].map((url) => ({ url })); },
      };
    },
    async keys() { return [...cachesStore.keys()]; },
    async delete(name) { return cachesStore.delete(name); },
    async match(req) {
      for (const store of cachesStore.values()) {
        const hit = store.get(typeof req === 'string' ? req : req.url);
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const self = {
    addEventListener(type, fn) { listeners[type] = fn; },
    skipWaiting() { return Promise.resolve(); },
    clients: { claim() { return Promise.resolve(); } },
    location: { origin: 'https://preview.local' },
  };
  env.self = self;
  env.listeners = listeners;
  env.sandbox = {
    self, caches, fetch: fetchMock, console, URL, Request: class { constructor(url, opts) { this.url = typeof url === 'string' ? (url.startsWith('http') ? url : 'https://preview.local' + url) : url.url; this.method = 'GET'; this.headers = { get: () => null }; } },
    Response: class { constructor(body, opts) { this.body = body; this.status = opts?.status ?? 200; this.headers = opts?.headers ?? {}; } },
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Uint8Array, Promise, Map, Set, JSON, Math, parseInt,
  };
  env.sandbox.globalThis = env.sandbox;
  return env;
}

async function runSw(docsDir, env) {
  const code = readFileSync(join(docsDir, 'sw.js'), 'utf-8');
  const sandbox = { ...env.sandbox };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const mkEvent = () => { let p; return { waitUntil(x) { p = x; }, done: () => p }; };
  const install = mkEvent();
  env.listeners.install(install);
  await install.done();
  const activate = mkEvent();
  env.listeners.activate(activate);
  await activate.done();
}

const results = [];
function check(name, cond, extra = '') { const l = `${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`; results.push(l); console.log(l); }

// Phase 1: old build installs
const env = makeEnv(OLD_DOCS);
await runSw(OLD_DOCS, env);
const oldCaches = [...env.cachesStore.keys()];
console.log('old caches:', oldCaches);
check('old SW installs shell cache', oldCaches.some((c) => c.startsWith('heroes-academy-') && c !== 'heroes-academy-audio-v1'));
// Seed an audio-cache entry (must survive the update)
const audio = await env.sandbox.caches.open('heroes-academy-audio-v1');
await audio.put('https://preview.local/Hero/assets/test.ogg', { status: 200 });

// Phase 2: new build SW (same CacheStorage, new docs files)
env.setDocsDir(NEW_DOCS);
await runSw(NEW_DOCS, env);
const newCaches = [...env.cachesStore.keys()];
console.log('new caches:', newCaches);
const oldShell = oldCaches.find((c) => c.startsWith('heroes-academy-') && c !== 'heroes-academy-audio-v1');
const newShell = newCaches.find((c) => c.startsWith('heroes-academy-') && c !== 'heroes-academy-audio-v1' && c !== oldShell);
check('new shell cache installed', !!newShell, newShell || 'none');
check('old shell cache deleted on activate', !newCaches.includes(oldShell));
check('audio cache preserved across update', newCaches.includes('heroes-academy-audio-v1'));
const audioAfter = await env.sandbox.caches.open('heroes-academy-audio-v1');
check('cached clip survives update', !!(await audioAfter.match('https://preview.local/Hero/assets/test.ogg')));
const shellStore = env.cachesStore.get(newShell);
const shellUrls = [...shellStore.keys()];
check('new precache has no audio', shellUrls.every((u) => !u.endsWith('.ogg')));
check('new precache includes entry JS', shellUrls.some((u) => u.includes('entry-')));
console.log('precached URLs:', shellUrls.length);

const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(failed ? `SW SIM FAIL: ${failed}` : 'SW SIM OK');
process.exit(failed ? 1 : 0);
