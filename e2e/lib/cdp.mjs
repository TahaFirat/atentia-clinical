import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { killProcessTree } from './server.mjs';

const BROWSER_CANDIDATES = {
  chrome: [
    process.env.ATENTIA_CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean),
  edge: [
    process.env.ATENTIA_EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/microsoft-edge',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean),
};

export function findBrowserExecutable(preferred = 'chrome') {
  const order = preferred === 'edge' ? ['edge', 'chrome'] : ['chrome', 'edge'];
  for (const kind of order) {
    for (const candidate of BROWSER_CANDIDATES[kind]) {
      if (fs.existsSync(candidate)) {
        return { kind, executablePath: candidate };
      }
    }
  }
  throw new Error(
    `No supported Chromium browser found (tried Chrome and Edge). Set ATENTIA_CHROME_PATH or ATENTIA_EDGE_PATH.`
  );
}

async function removeDirWithRetry(dirPath, attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    try {
      fs.rmSync(dirPath, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 80 * (i + 1)));
    }
  }
}

function wildcardToRegex(pattern) {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

export async function launchBrowser({
  browser = 'chrome',
  headed = false,
  timeoutMs = 20_000,
} = {}) {
  const { kind, executablePath } = findBrowserExecutable(browser);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atentia-e2e-'));

  const args = [
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-dev-shm-usage',
    '--disable-features=Translate',
    '--mute-audio',
  ];
  if (!headed) {
    args.push('--headless=new', '--disable-gpu');
  }
  args.push('about:blank');

  const child = spawn(executablePath, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    detached: process.platform !== 'win32',
  });

  let stderrBuf = '';
  let wsUrl = null;
  let exitedEarly = null;

  child.stderr?.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    stderrBuf += text;
    const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/i);
    if (match && !wsUrl) {
      wsUrl = match[1].trim();
    }
  });

  child.once('exit', (code, signal) => {
    exitedEarly = { code, signal };
  });

  const activePortFile = path.join(userDataDir, 'DevToolsActivePort');
  const deadline = Date.now() + timeoutMs;

  while (!wsUrl && Date.now() < deadline) {
    if (exitedEarly) {
      await removeDirWithRetry(userDataDir);
      throw new Error(
        `Browser (${kind}) exited early (code=${exitedEarly.code}, signal=${exitedEarly.signal}):\n${stderrBuf}`
      );
    }
    if (fs.existsSync(activePortFile)) {
      try {
        const lines = fs.readFileSync(activePortFile, 'utf8').trim().split(/\r?\n/);
        if (lines.length >= 2 && /^\d+$/.test(lines[0])) {
          wsUrl = `ws://127.0.0.1:${lines[0]}${lines[1].trim()}`;
          break;
        }
      } catch {
        // File might still be flushing
      }
    }
    await new Promise((r) => setTimeout(r, 40));
  }

  if (!wsUrl) {
    killProcessTree(child.pid);
    await removeDirWithRetry(userDataDir);
    throw new Error(`Timed out waiting for CDP WebSocket from ${kind}:\n${stderrBuf}`);
  }

  const ws = new WebSocket(wsUrl);
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`CDP WebSocket connect timeout: ${wsUrl}`)), 10_000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener('error', (ev) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${ev?.message || 'connection failed'}`));
      });
    });
  } catch (err) {
    try {
      ws.close();
    } catch {
      // Ignore
    }
    killProcessTree(child.pid);
    await removeDirWithRetry(userDataDir);
    throw err;
  }

  let nextId = 1;
  const pending = new Map();
  const sessionListeners = new Map();
  const globalListeners = new Set();

  ws.addEventListener('message', (event) => {
    let msg;
    try {
      msg = JSON.parse(typeof event.data === 'string' ? event.data : event.data.toString());
    } catch {
      return;
    }
    if (msg.id !== undefined) {
      const entry = pending.get(msg.id);
      if (entry) {
        pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(`CDP ${entry.method} error (${msg.error.code}): ${msg.error.message}`));
        } else {
          entry.resolve(msg.result ?? {});
        }
      }
      return;
    }
    if (msg.method) {
      if (msg.sessionId) {
        const listeners = sessionListeners.get(msg.sessionId);
        if (listeners) {
          for (const fn of listeners) {
            fn(msg.method, msg.params || {});
          }
        }
      }
      for (const fn of globalListeners) {
        fn(msg.method, msg.params || {}, msg.sessionId);
      }
    }
  });

  function send(method, params = {}, sessionId = undefined) {
    return new Promise((resolve, reject) => {
      if (ws.readyState !== WebSocket.OPEN) {
        reject(new Error(`CDP WebSocket not open when sending ${method}`));
        return;
      }
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      ws.send(JSON.stringify(payload));
    });
  }

  function addSessionListener(sessionId, fn) {
    if (!sessionListeners.has(sessionId)) {
      sessionListeners.set(sessionId, new Set());
    }
    sessionListeners.get(sessionId).add(fn);
    return () => {
      const set = sessionListeners.get(sessionId);
      if (set) {
        set.delete(fn);
        if (set.size === 0) {
          sessionListeners.delete(sessionId);
        }
      }
    };
  }

  let closed = false;

  async function close() {
    if (closed) return;
    closed = true;
    for (const [, entry] of pending) {
      entry.reject(new Error('Browser closed'));
    }
    pending.clear();
    try {
      ws.close();
    } catch {
      // Ignore
    }
    killProcessTree(child.pid);
    await removeDirWithRetry(userDataDir);
  }

  async function newPageContext({
    viewport = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
    initScripts = [],
    blockPatterns = [],
    offline = false,
  } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext', {
      disposeOnDetach: true,
    });
    const { targetId } = await send('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
    });
    const { sessionId } = await send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });

    const consoleErrors = [];
    const pageErrors = [];
    const logErrors = [];
    const failedRequests = [];
    const requestUrls = new Map();
    const blockRegexes = blockPatterns.map(wildcardToRegex);

    const isBlockedUrl = (url) => blockRegexes.some((rx) => rx.test(url));

    let loadResolve = null;
    const waitNextLoad = (timeout = 15_000) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          loadResolve = null;
          reject(new Error(`Timed out waiting for Page.loadEventFired (${timeout}ms)`));
        }, timeout);
        loadResolve = () => {
          clearTimeout(timer);
          loadResolve = null;
          resolve();
        };
      });

    const unlisten = addSessionListener(sessionId, (method, params) => {
      if (method === 'Page.loadEventFired' && loadResolve) {
        loadResolve();
      } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        const text = (params.args || [])
          .map((a) => a.value ?? a.description ?? JSON.stringify(a))
          .join(' ');
        consoleErrors.push(text);
      } else if (method === 'Runtime.exceptionThrown') {
        const details = params.exceptionDetails || {};
        const desc =
          details.exception?.description ||
          details.text ||
          'Uncaught runtime exception';
        pageErrors.push(desc);
      } else if (method === 'Log.entryAdded' && params.entry?.level === 'error') {
        const entry = params.entry;
        // Ignore blocked external font network errors when explicitly blocked or offline
        if (
          entry.url &&
          (isBlockedUrl(entry.url) || !/127\.0\.0\.1|localhost/i.test(entry.url)) &&
          entry.source === 'network'
        ) {
          return;
        }
        logErrors.push(`${entry.source || 'log'}: ${entry.text || 'error'}`);
      } else if (method === 'Network.requestWillBeSent') {
        requestUrls.set(params.requestId, params.request?.url || '');
      } else if (method === 'Network.responseReceived') {
        const url = params.response?.url || '';
        const status = params.response?.status || 0;
        const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(url);
        if (status >= 400 && isLocal) {
          failedRequests.push({ url, status });
        }
      } else if (method === 'Network.loadingFailed') {
        const url = requestUrls.get(params.requestId) || '';
        const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(url);
        if (isLocal && !params.canceled) {
          failedRequests.push({ url, errorText: params.errorText || 'loadingFailed' });
        }
      } else if (method === 'Fetch.requestPaused') {
        const reqUrl = params.request?.url || '';
        if (isBlockedUrl(reqUrl)) {
          void send(
            'Fetch.failRequest',
            { requestId: params.requestId, errorReason: 'Failed' },
            sessionId
          ).catch(() => undefined);
        } else {
          void send(
            'Fetch.continueRequest',
            { requestId: params.requestId },
            sessionId
          ).catch(() => undefined);
        }
      }
    });

    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Log.enable', {}, sessionId);
    await send('Network.enable', {}, sessionId);
    await send('DOM.enable', {}, sessionId);

    if (blockPatterns.length > 0) {
      await send(
        'Fetch.enable',
        { patterns: blockPatterns.map((p) => ({ urlPattern: p })) },
        sessionId
      );
    }

    if (viewport) {
      await send(
        'Emulation.setDeviceMetricsOverride',
        {
          width: viewport.width,
          height: viewport.height,
          deviceScaleFactor: viewport.deviceScaleFactor ?? 2,
          mobile: viewport.mobile ?? viewport.width < 768,
        },
        sessionId
      );
    }

    if (offline) {
      await send(
        'Network.emulateNetworkConditions',
        {
          offline: true,
          latency: 0,
          downloadThroughput: 0,
          uploadThroughput: 0,
        },
        sessionId
      );
    }

    for (const source of initScripts) {
      await send('Page.addScriptToEvaluateOnNewDocument', { source }, sessionId);
    }

    async function evalJs(fnOrExpr, ...fnArgs) {
      const expression =
        typeof fnOrExpr === 'function'
          ? `(${fnOrExpr.toString()})(...${JSON.stringify(fnArgs)})`
          : String(fnOrExpr);
      const res = await send(
        'Runtime.evaluate',
        {
          expression,
          awaitPromise: true,
          returnByValue: true,
          userGesture: true,
        },
        sessionId
      );
      if (res.exceptionDetails) {
        const msg =
          res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          'evalJs exception';
        throw new Error(`evalJs failed: ${msg}`);
      }
      return res.result?.value;
    }

    async function goto(url, { timeoutMs: navTimeout = 15_000 } = {}) {
      const loadPromise = waitNextLoad(navTimeout);
      await send('Page.navigate', { url }, sessionId);
      await loadPromise;
    }

    async function reload({ timeoutMs: navTimeout = 15_000 } = {}) {
      const loadPromise = waitNextLoad(navTimeout);
      await send('Page.reload', { ignoreCache: false }, sessionId);
      await loadPromise;
      await waitForFn(
        () => {
          if (document.readyState !== 'complete') return false;
          const root = document.getElementById('root');
          if (!root) return true;
          return root.children.length > 0 && (document.body?.innerText || '').trim().length > 0;
        },
        [],
        { timeoutMs: navTimeout, intervalMs: 50 }
      );
    }

    async function waitForFn(fn, fnArgs = [], { timeoutMs: waitTimeout = 10_000, intervalMs = 60 } = {}) {
      const endAt = Date.now() + waitTimeout;
      let lastErr = null;
      while (Date.now() < endAt) {
        try {
          const val = await evalJs(fn, ...fnArgs);
          if (val) return val;
        } catch (err) {
          lastErr = err;
        }
        await new Promise((r) => setTimeout(r, intervalMs));
      }
      throw new Error(
        `waitForFn timed out after ${waitTimeout}ms${lastErr ? `: ${lastErr.message}` : ''}`
      );
    }

    async function waitForSelector(selector, { timeoutMs: waitTimeout = 10_000, visible = false } = {}) {
      return waitForFn(
        (sel, vis) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          if (!vis) return true;
          const r = el.getBoundingClientRect();
          const st = window.getComputedStyle(el);
          return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
        },
        [selector, visible],
        { timeoutMs: waitTimeout }
      );
    }

    async function waitForText(textOrPattern, { timeoutMs: waitTimeout = 10_000 } = {}) {
      const isRegex = textOrPattern instanceof RegExp;
      const source = isRegex ? textOrPattern.source : String(textOrPattern);
      const flags = isRegex ? textOrPattern.flags : '';
      return waitForFn(
        (src, flg, rxMode) => {
          const txt = document.body?.innerText || '';
          if (rxMode) {
            return new RegExp(src, flg).test(txt);
          }
          return txt.includes(src);
        },
        [source, flags, isRegex],
        { timeoutMs: waitTimeout }
      );
    }

    async function tapAt(x, y) {
      await send(
        'Input.dispatchMouseEvent',
        { type: 'mouseMoved', x, y, button: 'none' },
        sessionId
      );
      await send(
        'Input.dispatchMouseEvent',
        { type: 'mousePressed', x, y, button: 'left', clickCount: 1 },
        sessionId
      );
      await send(
        'Input.dispatchMouseEvent',
        { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 },
        sessionId
      );
    }

    async function click(selector, { timeoutMs: waitTimeout = 8000 } = {}) {
      await waitForSelector(selector, { timeoutMs: waitTimeout });
      const box = await evalJs((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        return {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          width: r.width,
          height: r.height,
          disabled: Boolean(el.disabled),
        };
      }, selector);
      if (!box) throw new Error(`click: element not found: ${selector}`);
      if (box.disabled) throw new Error(`click: element is disabled: ${selector}`);
      if (box.width > 0 && box.height > 0) {
        await tapAt(box.x, box.y);
      } else {
        await evalJs((sel) => document.querySelector(sel)?.click(), selector);
      }
    }

    async function clickText(textOrRegex, { selector = 'button, a, [role="button"]', exact = false, index = 0 } = {}) {
      const isRegex = textOrRegex instanceof RegExp;
      const source = isRegex ? textOrRegex.source : String(textOrRegex);
      const flags = isRegex ? textOrRegex.flags : '';
      const box = await evalJs(
        (sel, src, flg, rxMode, ex, idx) => {
          const rx = rxMode ? new RegExp(src, flg) : null;
          const els = Array.from(document.querySelectorAll(sel));
          const matches = els.filter((el) => {
            const st = window.getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden') return false;
            const txt = (el.innerText || el.textContent || '').trim();
            if (rx) return rx.test(txt);
            return ex ? txt === src : txt.includes(src);
          });
          const target = matches[idx];
          if (!target) return { found: false, count: matches.length };
          target.scrollIntoView({ block: 'center', inline: 'center' });
          const r = target.getBoundingClientRect();
          return {
            found: true,
            disabled: Boolean(target.disabled),
            x: r.left + r.width / 2,
            y: r.top + r.height / 2,
            width: r.width,
            height: r.height,
            text: (target.innerText || '').trim(),
          };
        },
        selector,
        source,
        flags,
        isRegex,
        exact,
        index
      );
      if (!box?.found) {
        throw new Error(`clickText: no matching element for ${String(textOrRegex)} (${selector})`);
      }
      if (box.disabled) {
        throw new Error(`clickText: matched element "${box.text}" is disabled`);
      }
      if (box.width > 0 && box.height > 0) {
        await tapAt(box.x, box.y);
      } else {
        await evalJs(
          (sel, src, flg, rxMode, ex, idx) => {
            const rx = rxMode ? new RegExp(src, flg) : null;
            const els = Array.from(document.querySelectorAll(sel)).filter((el) => {
              const txt = (el.innerText || el.textContent || '').trim();
              return rx ? rx.test(txt) : ex ? txt === src : txt.includes(src);
            });
            els[idx]?.click();
          },
          selector,
          source,
          flags,
          isRegex,
          exact,
          index
        );
      }
    }

    async function setInputValue(selector, value) {
      await waitForSelector(selector);
      await evalJs((sel, val) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error(`Input not found: ${sel}`);
        const proto =
          el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) {
          setter.call(el, val);
        } else {
          el.value = val;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, selector, String(value));
    }

    async function type(selector, text) {
      await click(selector);
      await setInputValue(selector, text);
    }

    async function getComputedStyles(selector, props) {
      return evalJs((sel, propList) => {
        const el = sel === ':root' ? document.documentElement : document.querySelector(sel);
        if (!el) return null;
        const cs = window.getComputedStyle(el);
        const out = {};
        for (const p of propList) {
          out[p] = cs.getPropertyValue(p).trim();
        }
        return out;
      }, selector, props);
    }

    async function getBoundingBox(selector) {
      return evalJs((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, right: r.right, bottom: r.bottom, left: r.left };
      }, selector);
    }

    async function screenshotPngBase64() {
      const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
      return data;
    }

    async function setOffline(isOffline) {
      await send(
        'Network.emulateNetworkConditions',
        {
          offline: Boolean(isOffline),
          latency: 0,
          downloadThroughput: isOffline ? 0 : -1,
          uploadThroughput: isOffline ? 0 : -1,
        },
        sessionId
      );
    }

    async function setViewport(width, height, deviceScaleFactor = 2) {
      await send(
        'Emulation.setDeviceMetricsOverride',
        {
          width,
          height,
          deviceScaleFactor,
          mobile: width < 768,
        },
        sessionId
      );
    }

    function getErrors() {
      return {
        consoleErrors: [...consoleErrors],
        pageErrors: [...pageErrors],
        logErrors: [...logErrors],
        failedRequests: [...failedRequests],
      };
    }

    function clearErrors() {
      consoleErrors.length = 0;
      pageErrors.length = 0;
      logErrors.length = 0;
      failedRequests.length = 0;
    }

    async function dispose() {
      unlisten();
      try {
        await send('Target.disposeBrowserContext', { browserContextId });
      } catch {
        // Context might already be disposed
      }
    }

    return {
      sessionId,
      browserContextId,
      targetId,
      goto,
      reload,
      evalJs,
      waitForFn,
      waitForSelector,
      waitForText,
      click,
      clickText,
      tapAt,
      type,
      setInputValue,
      getComputedStyles,
      getBoundingBox,
      screenshotPngBase64,
      setOffline,
      setViewport,
      getErrors,
      clearErrors,
      close: dispose,
    };
  }

  return {
    kind,
    executablePath,
    wsUrl,
    newPageContext,
    close,
  };
}
