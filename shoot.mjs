// shoot.mjs — screenshot helper for Coastal Cup Soccer.
// Launches headless Chromium from the Playwright cache, loads a ?shot= URL,
// waits for window.__shotReady, captures a PNG (or JPEG at quality if asked).
// Talks Chrome DevTools Protocol over Node's built-in WebSocket — no deps.
// Usage: node shoot.mjs <url> <out.png|out.jpg> [jpeg-quality]
import { spawn } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const [,, url, outPath, qualityArg] = process.argv;
if (!url || !outPath) {
  console.error('usage: node shoot.mjs <url> <out.png|out.jpg> [jpeg-quality]');
  process.exit(2);
}
const isJpeg = outPath.toLowerCase().endsWith('.jpg') || outPath.toLowerCase().endsWith('.jpeg');
const quality = qualityArg ? Number(qualityArg) : 85;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=1280,720', '--remote-debugging-port=9334', 'about:blank',
], { stdio: 'ignore' });

async function getJson(path) {
  const r = await fetch(`http://127.0.0.1:9334${path}`);
  return r.json();
}

let target = null;
for (let i = 0; i < 50; i += 1) {
  await sleep(200);
  try {
    const targets = await getJson('/json/list');
    target = targets.find((t) => t.type === 'page');
    if (target) break;
  } catch { /* chrome not up yet */ }
}
if (!target) {
  console.error('no CDP target');
  chrome.kill();
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let id = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
function send(method, params = {}) {
  return new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
});
await send('Page.navigate', { url });

let ready = false;
for (let i = 0; i < 60; i += 1) {
  await sleep(250);
  const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
  if (r.result && r.result.result && r.result.result.value === true) {
    ready = true;
    break;
  }
  const errs = await send('Runtime.evaluate', { expression: 'window.__shotError || null', returnByValue: true });
  if (errs.result && errs.result.result && errs.result.result.value) {
    console.error('page error:', errs.result.result.value);
    break;
  }
}
if (!ready) console.error('WARNING: __shotReady never became true; capturing anyway');
await sleep(150);

const shot = await send('Page.captureScreenshot', isJpeg ? { format: 'jpeg', quality } : { format: 'png' });
const data = shot.result && shot.result.data;
if (!data) {
  console.error('capture failed:', JSON.stringify(shot).slice(0, 400));
  chrome.kill();
  process.exit(1);
}
writeFileSync(outPath, Buffer.from(data, 'base64'));
console.log('wrote', outPath, statSync(outPath).size, 'bytes');
ws.close();
chrome.kill();
process.exit(0);
