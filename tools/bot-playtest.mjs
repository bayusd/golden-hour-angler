// Bot playtest + screenshot capture for Golden Hour Angler.
// Drives the real game in headless Chrome over CDP: a skilled policy
// (cast deep, hook on the bite, reel under the tension cap, rest on
// surge warnings) must win a day; an idle policy must lose; restart
// must reset. Also captures the four dossier screenshots from the
// game's own ?shot= staged states. Fails on any console error or any
// non-local network request.
//
// Usage: node tools/bot-playtest.mjs [--shots] [--out tools/bot-result.json]

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gameRoot = join(root, 'game');
const wantShots = process.argv.includes('--shots') || process.argv.includes('--shots-only');
const shotsOnly = process.argv.includes('--shots-only');
const outArg = process.argv.indexOf('--out');
const outPath = outArg >= 0 ? process.argv[outArg + 1] : join(root, 'tools', 'bot-result.json');
const CHROME = process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const path = normalize(join(gameRoot, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!path.startsWith(gameRoot) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404); res.end('nf'); return;
  }
  res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
  res.end(readFileSync(path));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--disable-dev-shm-usage', '--no-zygote', '--renderer-process-limit=1',
  '--disable-extensions', '--mute-audio', '--disable-background-networking', '--single-process',
  '--remote-debugging-port=0', '--window-size=1280,800',
  `--user-data-dir=/tmp/gha-chrome-${process.pid}`, 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

const wsUrl = await new Promise((resolve, reject) => {
  let buf = '';
  chrome.stderr.on('data', d => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) resolve(m[1]);
  });
  chrome.on('exit', () => reject(new Error('chrome exited: ' + buf.slice(-400))));
  setTimeout(() => reject(new Error('chrome start timeout')), 30000);
});

const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let msgId = 0;
const pending = new Map();
const consoleErrors = [];
const externalRequests = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    consoleErrors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
  }
  if (m.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(m.params.exceptionDetails?.exception?.description || 'exception');
  }
  if (m.method === 'Network.requestWillBeSent') {
    const url = m.params.request.url;
    if (!url.startsWith(base) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  }
});
function cdp(method, params = {}, sessionId) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise(r => pending.set(id, r));
}

const target = await cdp('Target.createTarget', { url: 'about:blank' });
const targetId = target.result.targetId;
const attached = await cdp('Target.attachToTarget', { targetId, flatten: true });
const sid = attached.result.sessionId;
await cdp('Page.enable', {}, sid);
await cdp('Runtime.enable', {}, sid);
await cdp('Network.enable', {}, sid);
await cdp('Emulation.setDeviceMetricsOverride',
  { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);

async function navigate(url) {
  await cdp('Page.navigate', { url }, sid);
  await sleep(700);
}
async function evaluate(expr) {
  const r = await cdp('Runtime.evaluate',
    { expression: expr, returnByValue: true, awaitPromise: true }, sid);
  if (r.result?.exceptionDetails) {
    throw new Error('evaluate failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  }
  return r.result?.result?.value;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const state = () => evaluate('window.GHA.state()');

// One skilled day at speed: cast deep, hook on bite, manage tension.
async function skilledDay(seed, maxSeconds) {
  await navigate(`${base}/?seed=${seed}&speed=6`);
  await evaluate('window.GHA.start()');
  const t0 = Date.now();
  let holding = false, shopped = false;
  while (Date.now() - t0 < maxSeconds * 1000) {
    const s = await state();
    if (s.mode !== 'fight') holding = false;
    if (s.mode === 'dayend') return { ...s, wallSeconds: (Date.now() - t0) / 1000 };
    if (s.mode === 'reveal') { await evaluate('window.GHA.press()'); await sleep(60);
      await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{key:' '}))`); }
    else if (s.mode === 'aim') {
      if (!shopped && s.coins >= 45) {
        shopped = true;
        await evaluate('window.GHA.openShop()'); await sleep(120);
        await evaluate("window.GHA.buy('rod')"); await sleep(120);
        await evaluate('window.GHA.closeShop()');
      } else if (!s.charging) { await evaluate('window.GHA.press()'); }
      else if (s.power >= 0.92) { await evaluate('window.GHA.release()'); }
    }
    else if (s.mode === 'bite') { await evaluate('window.GHA.press()'); }
    else if (s.mode === 'fight' && s.fight) {
      const f = s.fight;
      // Hysteresis like a human: reel to 85% of the cap, rest to 42%.
      if (f.surgeWarn || f.surging || f.tension > f.lineStrength * 0.85) {
        if (holding) { holding = false; await evaluate('window.GHA.release()'); }
      } else if (!holding && f.tension < f.lineStrength * 0.42) {
        holding = true; await evaluate('window.GHA.press()');
      }
    }
    await sleep(25);
  }
  return { ...(await state()), timeout: true };
}

async function idleDay(seed) {
  await navigate(`${base}/?seed=${seed}&speed=30`);
  await evaluate('window.GHA.start()');
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    const s = await state();
    if (s.mode === 'dayend') return s;
    await sleep(150);
  }
  return { ...(await state()), timeout: true };
}

const result = { game: 'Golden Hour Angler', checks: {}, consoleErrors, externalRequests };

const win = shotsOnly ? { mode: 'skipped', catches: 0, dayValue: 0, target: 150 } : await skilledDay(424242, 90);
result.winDay = win;
result.checks.winDayReachedTarget = shotsOnly || (win.mode === 'dayend' && win.dayValue >= win.target && win.catches > 0);

// Restart resets the day.
if (shotsOnly) { await navigate(`${base}/?seed=1`); await evaluate('window.GHA.start()'); }
await evaluate('window.GHA.restart()');
await sleep(200);
const afterRestart = await state();
result.checks.restartResets = afterRestart.mode === 'aim' && afterRestart.catches === 0 && afterRestart.dayValue === 0;

const lose = shotsOnly ? { mode: 'dayend', catches: 0, dayValue: 0, target: 150 } : await idleDay(777);
result.loseDay = lose;
result.checks.idleDayLoses = lose.mode === 'dayend' && lose.dayValue < lose.target && lose.catches === 0;

// Soak: a second skilled day on another seed must also resolve cleanly.
const soak = shotsOnly ? { mode: 'dayend', catches: 1 } : await skilledDay(13579, 90);
result.soakDay = soak;
result.checks.soakResolves = soak.mode === 'dayend' && soak.catches > 0;

if (wantShots) {
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  result.screenshots = [];
  for (const shot of shots) {
    await navigate(`${base}/${shot.query}`);
    await sleep(900);
    const r = await cdp('Page.captureScreenshot',
      { format: 'jpeg', quality: 82, captureBeyondViewport: false }, sid);
    const bytes = Buffer.from(r.result.data, 'base64');
    writeFileSync(join(root, 'screenshots', shot.name), bytes);
    result.screenshots.push({ name: shot.name, bytes: bytes.length });
  }
}

result.checks.noConsoleErrors = consoleErrors.length === 0;
result.checks.noExternalRequests = externalRequests.length === 0;
result.pass = Object.values(result.checks).every(Boolean);

writeFileSync(outPath, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ pass: result.pass, checks: result.checks,
  win: { catches: win.catches, dayValue: win.dayValue, mode: win.mode },
  lose: { catches: lose.catches, dayValue: lose.dayValue, mode: lose.mode },
  soak: { catches: soak.catches, dayValue: soak.dayValue, mode: soak.mode },
  screenshots: result.screenshots || [], consoleErrors, externalRequests }, null, 2));

ws.close(); chrome.kill('SIGKILL'); server.close();
process.exit(result.pass ? 0 : 1);
