export class AssertionError extends Error {
  constructor(message, details = undefined) {
    super(message);
    this.name = 'AssertionError';
    this.details = details;
  }
}

export function assert(condition, message, details = undefined) {
  if (!condition) {
    throw new AssertionError(message || 'Assertion failed', details);
  }
}

export function assertEqual(actual, expected, message) {
  if (!Object.is(actual, expected)) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
      { actual, expected }
    );
  }
}

export function assertNotEqual(actual, unexpected, message) {
  if (Object.is(actual, unexpected)) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected value not to equal ${JSON.stringify(unexpected)}`,
      { actual, unexpected }
    );
  }
}

export function assertDeepEqual(actual, expected, message) {
  const aJson = JSON.stringify(actual);
  const eJson = JSON.stringify(expected);
  if (aJson !== eJson) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected ${eJson}, got ${aJson}`,
      { actual, expected }
    );
  }
}

export function assertIncludes(haystack, needle, message) {
  const ok = Array.isArray(haystack)
    ? haystack.includes(needle)
    : typeof haystack === 'string' && haystack.includes(needle);
  if (!ok) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected ${typeof haystack === 'string' ? 'string' : 'array'} to include ${JSON.stringify(needle)}`,
      { needle, sample: typeof haystack === 'string' ? haystack.slice(0, 300) : haystack }
    );
  }
}

export function assertNotIncludes(haystack, needle, message) {
  const found = Array.isArray(haystack)
    ? haystack.includes(needle)
    : typeof haystack === 'string' && haystack.includes(needle);
  if (found) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected ${typeof haystack === 'string' ? 'string' : 'array'} NOT to include ${JSON.stringify(needle)}`,
      { needle }
    );
  }
}

export function assertMatch(str, regex, message) {
  if (typeof str !== 'string' || !regex.test(str)) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected string to match ${regex}`,
      { sample: typeof str === 'string' ? str.slice(0, 300) : str }
    );
  }
}

export function assertNotMatch(str, regex, message) {
  if (typeof str === 'string' && regex.test(str)) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected string NOT to match ${regex}`,
      { match: str.match(regex)?.[0] }
    );
  }
}

export function assertGreaterThan(actual, min, message) {
  if (!(typeof actual === 'number' && Number.isFinite(actual) && actual > min)) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected ${actual} > ${min}`,
      { actual, min }
    );
  }
}

export function assertLessThan(actual, max, message) {
  if (!(typeof actual === 'number' && Number.isFinite(actual) && actual < max)) {
    throw new AssertionError(
      `${message ? `${message}: ` : ''}expected ${actual} < ${max}`,
      { actual, max }
    );
  }
}

export async function assertRejects(fn, message) {
  let rejected = false;
  try {
    await fn();
  } catch {
    rejected = true;
  }
  if (!rejected) {
    throw new AssertionError(message || 'Expected async function to reject or throw');
  }
}

export function defineTests(tests) {
  return tests.map((t) => ({
    needsBrowser: false,
    ...t,
  }));
}

export function summarizeResults(results, meta = {}) {
  const byTier = {};
  const byFeature = {};
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  for (const r of results) {
    if (r.status === 'pass') passed++;
    else if (r.status === 'fail') failed++;
    else skipped++;

    const tierKey = String(r.tier);
    if (!byTier[tierKey]) {
      byTier[tierKey] = { tier: r.tier, total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 };
    }
    byTier[tierKey].total++;
    byTier[tierKey][r.status === 'pass' ? 'passed' : r.status === 'fail' ? 'failed' : 'skipped']++;
    byTier[tierKey].durationMs += r.durationMs || 0;

    if (!byFeature[r.feature]) {
      byFeature[r.feature] = { feature: r.feature, total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 };
    }
    byFeature[r.feature].total++;
    byFeature[r.feature][r.status === 'pass' ? 'passed' : r.status === 'fail' ? 'failed' : 'skipped']++;
    byFeature[r.feature].durationMs += r.durationMs || 0;
  }

  return {
    startedAt: meta.startedAt || new Date().toISOString(),
    finishedAt: meta.finishedAt || new Date().toISOString(),
    durationMs: meta.durationMs ?? results.reduce((acc, r) => acc + (r.durationMs || 0), 0),
    browser: meta.browser || null,
    baseUrl: meta.baseUrl || null,
    skipHeavyCli: Boolean(meta.skipHeavyCli),
    summary: {
      total: results.length,
      passed,
      failed,
      skipped,
    },
    tiers: Object.values(byTier).sort((a, b) => a.tier - b.tier),
    features: Object.values(byFeature).sort((a, b) => {
      const na = Number.parseInt(String(a.feature).replace(/\D/g, ''), 10) || 0;
      const nb = Number.parseInt(String(b.feature).replace(/\D/g, ''), 10) || 0;
      return na - nb || String(a.feature).localeCompare(String(b.feature));
    }),
    results,
  };
}

function padRight(str, len) {
  const s = String(str);
  return s.length >= len ? s : s + ' '.repeat(len - s.length);
}

function padLeft(str, len) {
  const s = String(str);
  return s.length >= len ? s : ' '.repeat(len - s.length) + s;
}

export function formatTerminalReport(report) {
  const lines = [];
  lines.push('');
  lines.push('====================================================================');
  lines.push(' ATENTIA E2E TEST SUITE SUMMARY');
  lines.push('====================================================================');
  lines.push(
    ` Total: ${report.summary.total}  |  Passed: ${report.summary.passed}  |  Failed: ${report.summary.failed}  |  Skipped: ${report.summary.skipped}  |  Duration: ${(report.durationMs / 1000).toFixed(2)}s`
  );
  if (report.browser) lines.push(` Browser: ${report.browser}`);
  if (report.baseUrl) lines.push(` Preview: ${report.baseUrl}`);

  lines.push('');
  lines.push(' By Tier:');
  lines.push(' Tier     Total   Pass   Fail   Skip   Duration');
  lines.push(' ------------------------------------------------');
  for (const t of report.tiers) {
    lines.push(
      ` ${padRight(`Tier ${t.tier}`, 8)} ${padLeft(t.total, 5)}  ${padLeft(t.passed, 5)}  ${padLeft(t.failed, 5)}  ${padLeft(t.skipped, 5)}  ${padLeft(`${t.durationMs}ms`, 9)}`
    );
  }

  lines.push('');
  lines.push(' By Feature:');
  lines.push(' Feature  Total   Pass   Fail   Skip   Duration');
  lines.push(' ------------------------------------------------');
  for (const f of report.features) {
    lines.push(
      ` ${padRight(f.feature, 8)} ${padLeft(f.total, 5)}  ${padLeft(f.passed, 5)}  ${padLeft(f.failed, 5)}  ${padLeft(f.skipped, 5)}  ${padLeft(`${f.durationMs}ms`, 9)}`
    );
  }

  const failures = report.results.filter((r) => r.status === 'fail');
  if (failures.length > 0) {
    lines.push('');
    lines.push(' Failures:');
    lines.push(' --------------------------------------------------------------------');
    for (const f of failures) {
      lines.push(` [FAIL] ${f.id} (${f.feature}, Tier ${f.tier}) — ${f.title}`);
      lines.push(`        ${f.error}`);
    }
  }

  lines.push('====================================================================');
  return lines.join('\n');
}
