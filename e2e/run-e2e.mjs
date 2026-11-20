import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from './lib/cdp.mjs';
import { formatTerminalReport, summarizeResults } from './lib/reporters.mjs';
import { runBuild, startPreviewServer } from './lib/server.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TESTS_DIR = path.join(ROOT_DIR, 'e2e', 'tests');

function parseArgs(argv) {
  const opts = {
    tiers: new Set([1, 2, 3, 4]),
    filter: '',
    browser: 'chrome',
    build: false,
    json: false,
    reportPath: '',
    headed: false,
    skipHeavyCli: false,
    list: false,
  };

  for (const arg of argv) {
    if (arg.startsWith('--tier=')) {
      const val = arg.slice('--tier='.length).trim().toLowerCase();
      if (val === 'all') {
        opts.tiers = new Set([1, 2, 3, 4]);
      } else {
        const parsed = val
          .split(',')
          .map((s) => Number.parseInt(s.trim(), 10))
          .filter((n) => [1, 2, 3, 4].includes(n));
        if (parsed.length === 0) {
          throw new Error(`Invalid --tier value: "${val}". Expected 1|2|3|4|all or comma-separated.`);
        }
        opts.tiers = new Set(parsed);
      }
    } else if (arg.startsWith('--filter=')) {
      opts.filter = arg.slice('--filter='.length).trim().toLowerCase();
    } else if (arg.startsWith('--browser=')) {
      const b = arg.slice('--browser='.length).trim().toLowerCase();
      if (b !== 'chrome' && b !== 'edge') {
        throw new Error(`Invalid --browser value: "${b}". Expected chrome or edge.`);
      }
      opts.browser = b;
    } else if (arg === '--build') {
      opts.build = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg.startsWith('--report=')) {
      opts.reportPath = arg.slice('--report='.length).trim();
    } else if (arg === '--headed') {
      opts.headed = true;
    } else if (arg === '--skip-heavy-cli') {
      opts.skipHeavyCli = true;
    } else if (arg === '--list') {
      opts.list = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node e2e/run-e2e.mjs [options]
  --tier=1|2|3|4|all   Filter tiers (comma-separated, e.g. --tier=1,2)
  --filter=<pattern>   Filter tests by id, feature, or title (comma-separated allowed)
  --browser=chrome|edge Browser preference (default: chrome)
  --build              Run "npm run build" before starting preview server
  --list               List matching tests and counts without running them
  --json               Print JSON report to stdout
  --report=<path>      Write JSON report to file
  --headed             Launch visible browser instead of headless
  --skip-heavy-cli     Skip slow native CLI checks (cap sync / gradlew)
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI flag: "${arg}". Run with --help to see supported options.`);
    }
  }

  return opts;
}

async function discoverTests() {
  if (!fs.existsSync(TESTS_DIR)) return [];
  const entries = fs
    .readdirSync(TESTS_DIR)
    .filter((name) => name.endsWith('.e2e.mjs'))
    .sort();

  const allTests = [];
  for (const file of entries) {
    const fullPath = path.join(TESTS_DIR, file);
    const mod = await import(pathToFileURL(fullPath).href);
    const list = Array.isArray(mod.default)
      ? mod.default
      : Array.isArray(mod.tests)
        ? mod.tests
        : [];
    for (const t of list) {
      allTests.push({ ...t, sourceFile: file });
    }
  }
  return allTests;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const startedAt = new Date().toISOString();
  const runStartMs = Date.now();

  const allTests = await discoverTests();
  const selectedTests = allTests.filter((t) => {
    if (!opts.tiers.has(t.tier)) return false;
    if (opts.filter) {
      const hay = `${t.id} ${t.feature} ${t.title}`.toLowerCase();
      const needles = opts.filter
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!needles.some((needle) => hay.includes(needle))) return false;
    }
    return true;
  });

  if (selectedTests.length === 0) {
    const emptyMsg = 'No E2E tests matched the requested --tier / --filter criteria.';
    if (opts.json) {
      if (opts.list) {
        console.log(
          JSON.stringify(
            {
              total: 0,
              byTier: { 1: 0, 2: 0, 3: 0, 4: 0 },
              tests: [],
              error: emptyMsg,
            },
            null,
            2
          )
        );
      } else {
        const emptyReport = summarizeResults([], {
          startedAt,
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - runStartMs,
          browser: null,
          baseUrl: null,
          skipHeavyCli: opts.skipHeavyCli,
        });
        console.log(JSON.stringify({ ...emptyReport, error: emptyMsg }, null, 2));
      }
    } else {
      console.error(emptyMsg);
    }
    process.exit(1);
  }

  if (opts.list) {
    const byTier = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const t of selectedTests) {
      byTier[t.tier] = (byTier[t.tier] || 0) + 1;
    }
    if (opts.json) {
      console.log(
        JSON.stringify(
          {
            total: selectedTests.length,
            byTier,
            tests: selectedTests.map((t) => ({
              id: t.id,
              tier: t.tier,
              feature: t.feature,
              title: t.title,
              sourceFile: t.sourceFile,
            })),
          },
          null,
          2
        )
      );
    } else {
      console.log(
        `Discovered ${selectedTests.length} E2E tests (Tier 1: ${byTier[1]}, Tier 2: ${byTier[2]}, Tier 3: ${byTier[3]}, Tier 4: ${byTier[4]})`
      );
      for (const t of selectedTests) {
        console.log(`  [T${t.tier}] ${t.id} (${t.feature}) — ${t.title}`);
      }
    }
    process.exit(0);
  }

  if (opts.build) {
    if (!opts.json) console.log('Building production web bundle (npm run build)...');
    runBuild(ROOT_DIR);
  }

  const needsBrowser = selectedTests.some((t) => Boolean(t.needsBrowser));
  let server = null;
  let browser = null;
  let cleaningUp = false;

  const cleanup = async () => {
    if (cleaningUp) return;
    cleaningUp = true;
    await Promise.allSettled([
      browser ? browser.close() : Promise.resolve(),
      server ? server.stop() : Promise.resolve(),
    ]);
  };

  const onSignal = async (sig) => {
    await cleanup();
    process.exit(sig === 'SIGINT' ? 130 : 143);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  const results = [];

  try {
    if (needsBrowser) {
      server = await startPreviewServer({ cwd: ROOT_DIR });
      browser = await launchBrowser({
        browser: opts.browser,
        headed: opts.headed,
      });
    }

    if (!opts.json) {
      console.log(
        `Running ${selectedTests.length} E2E test(s)${needsBrowser ? ` [${browser.kind} @ ${server.url}]` : ' [non-browser]'}...`
      );
    }

    for (const test of selectedTests) {
      const t0 = Date.now();
      try {
        const details = await test.fn({
          rootDir: ROOT_DIR,
          baseUrl: server ? server.url : null,
          browser,
          skipHeavyCli: opts.skipHeavyCli,
        });
        const durationMs = Date.now() - t0;
        results.push({
          id: test.id,
          tier: test.tier,
          feature: test.feature,
          title: test.title,
          status: 'pass',
          durationMs,
          ...(details ? { details } : {}),
        });
        if (!opts.json) {
          console.log(`  PASS  ${test.id} (${test.feature}) — ${test.title} [${durationMs}ms]`);
        }
      } catch (err) {
        const durationMs = Date.now() - t0;
        const message = err instanceof Error ? err.message : String(err);
        results.push({
          id: test.id,
          tier: test.tier,
          feature: test.feature,
          title: test.title,
          status: 'fail',
          durationMs,
          error: message,
        });
        if (!opts.json) {
          console.log(`  FAIL  ${test.id} (${test.feature}) — ${test.title} [${durationMs}ms]`);
          console.log(`        -> ${message.split('\n')[0]}`);
        }
      }
    }
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await cleanup();
  }

  const finishedAt = new Date().toISOString();
  const report = summarizeResults(results, {
    startedAt,
    finishedAt,
    durationMs: Date.now() - runStartMs,
    browser: browser ? browser.kind : null,
    baseUrl: server ? server.url : null,
    skipHeavyCli: opts.skipHeavyCli,
  });

  if (opts.reportPath) {
    const absReport = path.isAbsolute(opts.reportPath)
      ? opts.reportPath
      : path.resolve(ROOT_DIR, opts.reportPath);
    fs.mkdirSync(path.dirname(absReport), { recursive: true });
    fs.writeFileSync(absReport, JSON.stringify(report, null, 2), 'utf8');
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatTerminalReport(report));
  }

  process.exit(report.summary.failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('E2E runner fatal error:', err);
  process.exit(1);
});
