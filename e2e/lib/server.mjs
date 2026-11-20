import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ANSI_REGEX = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text) {
  return String(text || '').replace(ANSI_REGEX, '');
}

export function killProcessTree(pid) {
  if (!pid || typeof pid !== 'number' || pid <= 0) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        process.kill(pid, 'SIGKILL');
      }
    }
  } catch {
    // Process already exited
  }
}

export function runBuild(cwd) {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd.exe' : 'npm';
  const args = isWin ? ['/d', '/s', '/c', 'npm run build'] : ['run', 'build'];
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 120_000,
  });
  if (res.status !== 0) {
    throw new Error(
      `npm run build failed (exit ${res.status}):\n${res.stdout || ''}\n${res.stderr || ''}`
    );
  }
}

export async function startPreviewServer({
  cwd,
  host = '127.0.0.1',
  port = 0,
  timeoutMs = 20_000,
} = {}) {
  const distIndex = path.join(cwd, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error(
      `Built bundle not found at ${distIndex}. Pass --build or run "npm run build" first.`
    );
  }

  const viteBin = path.join(cwd, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(viteBin)) {
    throw new Error(`Vite binary not found at ${viteBin}. Ensure dependencies are installed.`);
  }

  const child = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(port), '--host', host],
    {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32',
    }
  );

  let output = '';
  let resolvedUrl = null;
  let exitedEarly = null;

  const urlRegex = new RegExp(`https?://(?:${host.replace(/\./g, '\\.')}|localhost):(\\d+)/?`, 'i');

  const onChunk = (chunk) => {
    const clean = stripAnsi(chunk.toString('utf8'));
    output += clean;
    const match = clean.match(urlRegex);
    if (match && !resolvedUrl) {
      resolvedUrl = `http://${host}:${match[1]}`;
    }
  };

  child.stdout?.on('data', onChunk);
  child.stderr?.on('data', onChunk);
  child.once('exit', (code, signal) => {
    exitedEarly = { code, signal };
  });

  const deadline = Date.now() + timeoutMs;

  try {
    while (!resolvedUrl && Date.now() < deadline) {
      if (exitedEarly) {
        throw new Error(
          `vite preview exited early (code=${exitedEarly.code}, signal=${exitedEarly.signal}):\n${output}`
        );
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    if (!resolvedUrl) {
      throw new Error(`Timed out waiting for vite preview URL after ${timeoutMs}ms:\n${output}`);
    }

    // Poll HTTP 200 readiness
    let ready = false;
    while (Date.now() < deadline) {
      if (exitedEarly) {
        throw new Error(`vite preview exited before HTTP readiness:\n${output}`);
      }
      try {
        const resp = await fetch(`${resolvedUrl}/`);
        if (resp.status === 200) {
          ready = true;
          break;
        }
      } catch {
        // Retry until ready
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    if (!ready) {
      throw new Error(`vite preview at ${resolvedUrl} did not return HTTP 200 within ${timeoutMs}ms`);
    }

    const parsed = new URL(resolvedUrl);
    return {
      url: resolvedUrl,
      port: Number(parsed.port),
      pid: child.pid,
      stop: async () => {
        killProcessTree(child.pid);
      },
    };
  } catch (err) {
    killProcessTree(child.pid);
    throw err;
  }
}
