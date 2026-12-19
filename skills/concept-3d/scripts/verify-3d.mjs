#!/usr/bin/env node
/**
 * verify-3d.mjs —— 用无头 Chrome/Edge 验证 concept-3d 生成的单文件 3D 页面
 *
 * 用法:
 *   node scripts/verify-3d.mjs <url> [screenshot.png] [--click]
 *
 * 例:
 *   python -m http.server 8123
 *   node scripts/verify-3d.mjs http://127.0.0.1:8123/skills/concept-3d/examples/cell-membrane.html preview.png --click
 *
 * 它做四件事:
 *   1. 打开页面，等待 window.__conceptReady 为 true（最多 20 秒）
 *   2. 检查 JS 报错、canvas 尺寸、绘制调用数、可点击部件数
 *   3. 截图保存到 screenshot.png
 *   4. 加 --click 时：模拟点击第一个部件、拖动拆解滑块、点击重置，验证交互正常
 *
 * 依赖：仅 Node 22+（内置 fetch 与 WebSocket），无需 npm install。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const url = argv.find((a) => !a.startsWith('--') && /^https?:\/\//.test(a));
if (!url) {
  console.error('用法: node verify-3d.mjs <url> [screenshot.png] [--click]');
  process.exit(1);
}
const positional = argv.filter((a) => !a.startsWith('--'));
const outPath = positional[1] ? resolve(positional[1]) : resolve('preview.png');
const testClick = argv.includes('--click');

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].filter(Boolean);
const chromePath = chromeCandidates.find((p) => existsSync(p));
if (!chromePath) {
  console.error('未找到 Chrome/Edge，可用环境变量 CHROME_PATH 指定。');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 200);
const profileDir = mkdtempSync(join(tmpdir(), 'concept3d-verify-'));

const proc = spawn(
  chromePath,
  [
    '--headless=new',
    '--no-first-run',
    '--hide-scrollbars',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    '--window-size=1440,900',
    'about:blank'
  ],
  { stdio: 'ignore' }
);

let ws;
let exitCode = 0;

async function cleanup() {
  try {
    if (ws && ws.readyState === 1) ws.close();
  } catch {}
  try {
    proc.kill();
  } catch {}
  await sleep(300);
}

try {
  // 等待 DevTools 端口
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {}
  }
  if (!target) throw new Error('Chrome DevTools 端口未就绪');

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = () => rej(new Error('WebSocket 连接失败'));
  });

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve: res, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message));
      else res(m.result);
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      consoleErrors.push(d.exception?.description || d.text || 'exception');
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      consoleErrors.push(m.params.entry.text);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++msgId;
      pending.set(id, { resolve: res, reject: rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (r.exceptionDetails) {
      throw new Error(
        r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'
      );
    }
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.navigate', { url });

  // 等待就绪
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      ready = await evaluate('window.__conceptReady === true');
    } catch {}
    if (ready) break;
    await sleep(250);
  }
  if (!ready) {
    const banner = await evaluate(
      "(document.getElementById('errorBanner') || {}).textContent || ''"
    ).catch(() => '');
    throw new Error('页面未就绪（__conceptReady 未变 true）。错误横幅：' + (banner || '无'));
  }
  await sleep(900); // 给首帧渲染与 loading 淡出留时间

  const diag = await evaluate(`(() => {
    const d = window.__conceptDebug;
    const banner = document.getElementById('errorBanner');
    if (!d) return { ok: false, error: banner ? banner.textContent : 'no __conceptDebug' };
    return {
      ok: true,
      canvas: [d.renderer.domElement.width, d.renderer.domElement.height],
      drawCalls: d.renderer.info.render.calls,
      triangles: d.renderer.info.render.triangles,
      pickables: d.pickables.length,
      camera: d.camera.position.toArray().map(n => +n.toFixed(2)),
      error: banner ? banner.textContent : ''
    };
  })()`);

  const result = { url, diag, consoleErrors, interaction: null };

  if (testClick && diag.ok) {
    result.interaction = await evaluate(`(async () => {
      const d = window.__conceptDebug;
      const mesh = d.pickables[0];
      const p = mesh.position.clone();
      mesh.getWorldPosition(p);
      p.project(d.camera);
      const rect = d.renderer.domElement.getBoundingClientRect();
      const x = rect.left + (p.x * 0.5 + 0.5) * rect.width;
      const y = rect.top + (-p.y * 0.5 + 0.5) * rect.height;
      const el = d.renderer.domElement;
      const opts = { clientX: x, clientY: y, bubbles: true, pointerId: 1, button: 0 };
      el.dispatchEvent(new PointerEvent('pointerdown', opts));
      el.dispatchEvent(new PointerEvent('pointerup', opts));
      await new Promise(r => setTimeout(r, 120));
      const card = document.getElementById('infoCard');
      const clickedName = document.getElementById('infoName').textContent;
      const clickedShown = card.hidden === false;

      // 拆解滑块
      const slider = document.getElementById('explode');
      const before = mesh.position.toArray();
      slider.value = '100';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      const after = mesh.position.toArray();
      const moved = Math.hypot(after[0]-before[0], after[1]-before[1], after[2]-before[2]) > 0.01;

      // 重置
      document.getElementById('btnReset').click();
      await new Promise(r => setTimeout(r, 60));
      const resetBack = Math.hypot(mesh.position.x-before[0], mesh.position.y-before[1], mesh.position.z-before[2]) < 0.01;
      const cardHiddenAfterReset = card.hidden;

      return { clickedShown, clickedName, explodeMoved: moved, resetOk: resetBack, cardHiddenAfterReset };
    })()`);
  }

  // 截图前回到初始视角并暂停自动旋转，保证截图稳定可对比
  await evaluate(`(() => {
    const d = window.__conceptDebug;
    if (d) d.controls.autoRotate = false;
    const b = document.getElementById('btnReset');
    if (b) b.click();
    return true;
  })()`).catch(() => {});
  await sleep(400);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(outPath, Buffer.from(shot.data, 'base64'));

  console.log(JSON.stringify(result, null, 2));
  console.log('screenshot -> ' + outPath);

  const interactionOk =
    !testClick ||
    !result.interaction ||
    (result.interaction.clickedShown &&
      result.interaction.explodeMoved &&
      result.interaction.resetOk);
  if (!diag.ok || diag.drawCalls < 1 || diag.pickables < 1 || diag.error || consoleErrors.length > 0 || !interactionOk) {
    exitCode = 1;
  }
} catch (err) {
  console.error('验证失败：' + (err && err.message ? err.message : err));
  exitCode = 1;
} finally {
  await cleanup();
}
process.exit(exitCode);