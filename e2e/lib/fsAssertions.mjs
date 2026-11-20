import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const BASELINE_OPAL_SHA256_PREFIXES = {
  webAppIcon192: '89B894A49DA9',
  iosAppIcon1024: '0C7D376B4D01',
  iosSplash: '1B5002B74A55',
  androidForeground432: '646950918BC0',
};

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

export function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return sha256Buffer(buf);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function parsePngMetadata(filePath, { samplePixels = false } = {}) {
  const buf = fs.readFileSync(filePath);
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let hasTrns = false;
  let hasIend = false;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) {
      throw new Error(`Truncated PNG chunk (${type}) in ${filePath}`);
    }
    const data = buf.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data.readUInt8(8);
      colorType = data.readUInt8(9);
    } else if (type === 'tRNS') {
      hasTrns = true;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      hasIend = true;
      break;
    }
    offset = dataEnd + 4; // skip CRC
  }

  if (!width || !height || !hasIend) {
    throw new Error(`Malformed PNG structure (missing IHDR or IEND): ${filePath}`);
  }

  const sha256 = sha256Buffer(buf);
  const meta = {
    filePath,
    byteLength: buf.length,
    width,
    height,
    bitDepth,
    colorType,
    hasTrns,
    hasAlphaChannel: colorType === 4 || colorType === 6 || hasTrns,
    isRgbNoAlpha: colorType === 2 && !hasTrns,
    sha256,
    paletteSample: null,
  };

  if (samplePixels && bitDepth === 8 && (colorType === 2 || colorType === 6)) {
    const bpp = colorType === 6 ? 4 : 3;
    const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
    const stride = width * bpp;
    const expectedLen = (stride + 1) * height;
    if (inflated.length >= expectedLen) {
      let prevRow = Buffer.alloc(stride);
      let darkObsidianCount = 0;
      let clinicalBlueTealCount = 0;
      let lightSurfaceCount = 0;
      let transparentPixelCount = 0;
      let sampled = 0;
      const stepY = Math.max(1, Math.floor(height / 32));
      const stepX = Math.max(1, Math.floor(width / 32));

      for (let y = 0; y < height; y++) {
        const rowStart = y * (stride + 1);
        const filterType = inflated[rowStart];
        const row = Buffer.alloc(stride);

        for (let i = 0; i < stride; i++) {
          const raw = inflated[rowStart + 1 + i];
          const a = i >= bpp ? row[i - bpp] : 0;
          const b = prevRow[i];
          const c = i >= bpp ? prevRow[i - bpp] : 0;
          if (filterType === 0) row[i] = raw;
          else if (filterType === 1) row[i] = (raw + a) & 0xff;
          else if (filterType === 2) row[i] = (raw + b) & 0xff;
          else if (filterType === 3) row[i] = (raw + ((a + b) >> 1)) & 0xff;
          else if (filterType === 4) row[i] = (raw + paethPredictor(a, b, c)) & 0xff;
          else row[i] = raw;
        }

        if (y % stepY === 0) {
          for (let x = 0; x < width; x += stepX) {
            const px = x * bpp;
            const r = row[px];
            const g = row[px + 1];
            const bl = row[px + 2];
            const alpha = bpp === 4 ? row[px + 3] : 255;
            sampled++;
            if (alpha < 255) transparentPixelCount++;
            if (r <= 18 && g <= 24 && bl <= 38) darkObsidianCount++;
            if (bl >= 110 && (r <= 90 || (g >= 110 && r < 140 && bl > r + 20))) clinicalBlueTealCount++;
            if (r >= 220 && g >= 225 && bl >= 230) lightSurfaceCount++;
          }
        }
        prevRow = row;
      }

      meta.paletteSample = {
        sampled,
        darkObsidianRatio: sampled ? darkObsidianCount / sampled : 0,
        clinicalBlueTealRatio: sampled ? clinicalBlueTealCount / sampled : 0,
        lightSurfaceRatio: sampled ? lightSurfaceCount / sampled : 0,
        transparentPixelCount,
      };
    }
  }

  return meta;
}

export function parseSvgInfo(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const trimmed = raw.trim();
  const isValidSvg = /<svg\b[^>]*>[\s\S]*<\/svg>\s*$/i.test(trimmed);
  const viewBoxMatch = raw.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  const hexColors = Array.from(new Set((raw.match(/#[0-9A-Fa-f]{3,8}\b/g) || []).map((c) => c.toUpperCase())));
  const opalMarkers = ['obsidianBg', 'platinumRing', 'refractionRim', 'sparkCore', '#06080E', '#0D1220']
    .filter((m) => raw.toLowerCase().includes(m.toLowerCase()));

  const darkObsidianBgHexes = ['#05070C', '#06080E', '#0A0F1A', '#0D1220'];
  const cyanMotifHexes = ['#22D3EE', '#38BDF8'];
  const hasDarkObsidianBg = darkObsidianBgHexes.some((h) => hexColors.includes(h));
  const hasCyanMotif =
    cyanMotifHexes.some((h) => hexColors.includes(h)) ||
    /platinumRing|obsidianBg|refractionRim|sparkCore|\bopal/i.test(raw);
  if (hasDarkObsidianBg && hasCyanMotif && !opalMarkers.includes('dark-obsidian-cyan-opal-motif')) {
    opalMarkers.push('dark-obsidian-cyan-opal-motif');
  }
  if (/\bopal/i.test(raw) && !opalMarkers.includes('opal-identifier')) {
    opalMarkers.push('opal-identifier');
  }

  return {
    filePath,
    raw,
    isValidSvg,
    viewBox: viewBoxMatch ? viewBoxMatch[1] : null,
    hexColors,
    opalMarkers,
  };
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parsePlistNode(xml, pos = 0) {
  const skipWs = () => {
    while (pos < xml.length) {
      if (/\s/.test(xml[pos])) {
        pos++;
        continue;
      }
      if (xml.startsWith('<!--', pos)) {
        const end = xml.indexOf('-->', pos + 4);
        pos = end === -1 ? xml.length : end + 3;
        continue;
      }
      break;
    }
  };

  skipWs();
  if (xml.startsWith('<dict/>', pos)) {
    return { value: {}, nextPos: pos + 7 };
  }
  if (xml.startsWith('<dict>', pos)) {
    pos += 6;
    const obj = {};
    while (pos < xml.length) {
      skipWs();
      if (xml.startsWith('</dict>', pos)) {
        return { value: obj, nextPos: pos + 7 };
      }
      const keyMatch = xml.slice(pos).match(/^<key>([\s\S]*?)<\/key>/);
      if (!keyMatch) {
        throw new Error(`Unexpected plist content near: ${xml.slice(pos, pos + 80)}`);
      }
      const key = decodeXmlEntities(keyMatch[1].trim());
      pos += keyMatch[0].length;
      const parsedVal = parsePlistNode(xml, pos);
      obj[key] = parsedVal.value;
      pos = parsedVal.nextPos;
    }
    throw new Error('Unclosed <dict> in plist');
  }
  if (xml.startsWith('<array/>', pos)) {
    return { value: [], nextPos: pos + 8 };
  }
  if (xml.startsWith('<array>', pos)) {
    pos += 7;
    const arr = [];
    while (pos < xml.length) {
      skipWs();
      if (xml.startsWith('</array>', pos)) {
        return { value: arr, nextPos: pos + 8 };
      }
      const item = parsePlistNode(xml, pos);
      arr.push(item.value);
      pos = item.nextPos;
    }
    throw new Error('Unclosed <array> in plist');
  }
  if (xml.startsWith('<true/>', pos)) return { value: true, nextPos: pos + 7 };
  if (xml.startsWith('<false/>', pos)) return { value: false, nextPos: pos + 8 };
  const strMatch = xml.slice(pos).match(/^<(string|integer|real|date)>([\s\S]*?)<\/\1>/);
  if (strMatch) {
    const rawVal = decodeXmlEntities(strMatch[2]);
    const val =
      strMatch[1] === 'integer'
        ? Number.parseInt(rawVal, 10)
        : strMatch[1] === 'real'
          ? Number.parseFloat(rawVal)
          : rawVal;
    return { value: val, nextPos: pos + strMatch[0].length };
  }
  const emptyStr = xml.slice(pos).match(/^<string\s*\/>/);
  if (emptyStr) return { value: '', nextPos: pos + emptyStr[0].length };

  throw new Error(`Unsupported plist tag near: ${xml.slice(pos, pos + 80)}`);
}

export function parseXmlPlist(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const plistStart = raw.indexOf('<plist');
  if (plistStart === -1) throw new Error(`Not a valid XML plist: ${filePath}`);
  const openEnd = raw.indexOf('>', plistStart);
  if (openEnd === -1) throw new Error(`Malformed <plist> tag: ${filePath}`);
  const { value } = parsePlistNode(raw, openEnd + 1);
  return value;
}

function parseXmlAttributes(attrStr) {
  const attrs = {};
  const rx = /([\w:.-]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = rx.exec(attrStr)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

export function parseAndroidManifest(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const clean = raw.replace(/<!--[\s\S]*?-->/g, '');
  const permissions = [];
  const permRx = /<uses-permission\b([^>]*)\/?>/g;
  let m;
  while ((m = permRx.exec(clean)) !== null) {
    const attrs = parseXmlAttributes(m[1]);
    if (attrs['android:name']) permissions.push(attrs['android:name']);
  }

  const extractBlocks = (tag) => {
    const results = [];
    const blockRx = new RegExp(
      `<${tag}\\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:/>|>([\\s\\S]*?)</${tag}>)`,
      'g'
    );
    let bm;
    while ((bm = blockRx.exec(clean)) !== null) {
      const attrs = parseXmlAttributes(bm[1]);
      const body = bm[2] || '';
      const actions = [];
      const actRx = /<action\b([^>]*)\/?>/g;
      let am;
      while ((am = actRx.exec(body)) !== null) {
        const aAttrs = parseXmlAttributes(am[1]);
        if (aAttrs['android:name']) actions.push(aAttrs['android:name']);
      }
      results.push({ attrs, actions, body });
    }
    return results;
  };

  const queriesMatch = clean.match(/<queries>[\s\S]*?<\/queries>/);
  const manifestAttrs = parseXmlAttributes((clean.match(/<manifest\b([^>]*)>/) || ['', ''])[1]);

  return {
    filePath,
    raw: clean,
    manifestAttrs,
    permissions,
    hasQueries: Boolean(queriesMatch),
    queriesBlock: queriesMatch ? queriesMatch[0] : '',
    services: extractBlocks('service'),
    activities: extractBlocks('activity'),
    receivers: extractBlocks('receiver'),
  };
}

export function parsePbxproj(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');

  const extractSection = (sectionName) => {
    const startMarker = `/* Begin ${sectionName} section */`;
    const endMarker = `/* End ${sectionName} section */`;
    const start = raw.indexOf(startMarker);
    const end = raw.indexOf(endMarker);
    if (start === -1 || end === -1) return '';
    return raw.slice(start + startMarker.length, end);
  };

  const configsSection = extractSection('XCBuildConfiguration');
  const buildConfigs = new Map();
  const cfgRx = /([A-F0-9]{24})\s*\/\*\s*([^*]+?)\s*\*\/\s*=\s*\{[\s\S]*?buildSettings\s*=\s*\{([\s\S]*?)\};[\s\S]*?\};/g;
  let cm;
  while ((cm = cfgRx.exec(configsSection)) !== null) {
    const settingsBlock = cm[3];
    const settings = {};
    const kvRx = /^\s*([A-Z0-9_]+(?:\[[^\]]+\])?)\s*=\s*([^;]+);/gm;
    let kvm;
    while ((kvm = kvRx.exec(settingsBlock)) !== null) {
      settings[kvm[1]] = kvm[2].trim().replace(/^"(.*)"$/, '$1');
    }
    buildConfigs.set(cm[1], { id: cm[1], name: cm[2].trim(), settings });
  }

  const configListsSection = extractSection('XCConfigurationList');
  const configLists = new Map();
  const clRx = /([A-F0-9]{24})\s*\/\*[^*]*\*\/\s*=\s*\{[\s\S]*?buildConfigurations\s*=\s*\(([\s\S]*?)\);[\s\S]*?\};/g;
  let clm;
  while ((clm = clRx.exec(configListsSection)) !== null) {
    const ids = Array.from(clm[2].matchAll(/([A-F0-9]{24})/g)).map((x) => x[1]);
    configLists.set(clm[1], ids);
  }

  const targetsSection = extractSection('PBXNativeTarget');
  const targets = [];
  const tgtRx = /([A-F0-9]{24})\s*\/\*\s*([^*]+?)\s*\*\/\s*=\s*\{([\s\S]*?)\n\t\t\};/g;
  let tm;
  while ((tm = tgtRx.exec(targetsSection)) !== null) {
    const body = tm[3];
    const nameMatch = body.match(/name\s*=\s*"?([^";\n]+)"?;/);
    const productTypeMatch = body.match(/productType\s*=\s*"([^"]+)";/);
    const cfgListMatch = body.match(/buildConfigurationList\s*=\s*([A-F0-9]{24})/);
    const cfgIds = cfgListMatch ? configLists.get(cfgListMatch[1]) || [] : [];
    const configs = cfgIds.map((id) => buildConfigs.get(id)).filter(Boolean);
    targets.push({
      id: tm[1],
      name: nameMatch ? nameMatch[1].trim() : tm[2].trim(),
      productType: productTypeMatch ? productTypeMatch[1] : null,
      configs,
      body,
    });
  }

  const copyPhases = extractSection('PBXCopyFilesBuildPhase');
  const sourcesPhase = extractSection('PBXSourcesBuildPhase');
  const frameworksPhase = extractSection('PBXFrameworksBuildPhase');
  const fileRefs = extractSection('PBXFileReference');

  return {
    filePath,
    raw,
    targets,
    copyPhases,
    sourcesPhase,
    frameworksPhase,
    fileRefs,
  };
}

function stripYamlComments(raw) {
  return raw
    .split(/\r?\n/)
    .map((line) => {
      let inSingle = false;
      let inDouble = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inDouble) {
          if (inSingle && line[i + 1] === "'") {
            i++;
            continue;
          }
          inSingle = !inSingle;
        } else if (ch === '"' && !inSingle) {
          if (inDouble && line[i - 1] === '\\') {
            continue;
          }
          inDouble = !inDouble;
        } else if (ch === '#' && !inSingle && !inDouble) {
          if (i === 0 || /\s/.test(line[i - 1])) {
            return line.slice(0, i).replace(/\s+$/, '');
          }
        }
      }
      return line;
    })
    .join('\n');
}

function extractIndentedSubBlock(lines, headerIdx, headerIndentLen) {
  const sub = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') {
      sub.push(line);
      continue;
    }
    const indentLen = (line.match(/^[ \t]*/) || [''])[0].length;
    if (indentLen <= headerIndentLen) break;
    sub.push(line);
  }
  return sub;
}

export function inspectGithubWorkflow(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const cleaned = stripYamlComments(raw);
  const lines = cleaned.split('\n');

  let onBlock = '';
  let triggersPushToMain = false;
  let triggersPullRequest = false;

  const onHeaderIdx = lines.findIndex((l) => /^on\s*:/i.test(l));
  if (onHeaderIdx !== -1) {
    const onHeader = lines[onHeaderIdx];
    const inlineVal = onHeader.replace(/^on\s*:\s*/i, '').trim();
    if (inlineVal) {
      onBlock = onHeader;
      if (/\bpush\b/i.test(inlineVal)) triggersPushToMain = true;
      if (/\bpull_request(?:_target)?\b/i.test(inlineVal)) triggersPullRequest = true;
    } else {
      const onSubLines = extractIndentedSubBlock(lines, onHeaderIdx, 0);
      onBlock = onSubLines.join('\n');

      if (/^[ \t]+pull_request(?:_target)?\s*:/m.test(onBlock)) {
        triggersPullRequest = true;
      }

      const pushIdx = onSubLines.findIndex((l) => /^[ \t]+push\s*:/.test(l));
      if (pushIdx !== -1) {
        const pushLine = onSubLines[pushIdx];
        const pushIndent = (pushLine.match(/^[ \t]*/) || [''])[0].length;
        const pushSubLines = extractIndentedSubBlock(onSubLines, pushIdx, pushIndent);
        const pushSubText = pushSubLines.join('\n');

        const branchesIdx = pushSubLines.findIndex((l) => /^[ \t]+branches\s*:/.test(l));
        if (branchesIdx !== -1) {
          const branchesLine = pushSubLines[branchesIdx];
          const bIndent = (branchesLine.match(/^[ \t]*/) || [''])[0].length;
          const bInline = branchesLine.replace(/^[ \t]+branches\s*:\s*/, '').trim();
          const listItems = [];
          if (bInline) {
            const cleanedInline = bInline.replace(/^\[|\]$/g, '');
            for (const part of cleanedInline.split(',')) {
              const item = part.trim().replace(/^['"]|['"]$/g, '');
              if (item) listItems.push(item);
            }
          } else {
            const bSub = extractIndentedSubBlock(pushSubLines, branchesIdx, bIndent);
            for (const bl of bSub) {
              const m = bl.match(/^[ \t]*-\s*(.+)$/);
              if (m) {
                const item = m[1].trim().replace(/^['"]|['"]$/g, '');
                if (item) listItems.push(item);
              }
            }
          }
          if (listItems.some((b) => b === 'main' || b === '*' || b === '**' || b === 'master')) {
            triggersPushToMain = true;
          }
        } else {
          // `push:` with no `branches:` filter triggers on all branches including main
          if (!/branches-ignore\s*:\s*\[?[^\]]*\bmain\b/i.test(pushSubText)) {
            triggersPushToMain = true;
          }
        }
      }
    }
  }

  const hasAltoolUpload =
    /\baltool\b[^\n;]*(?:\\\n[^\n;]*)*--upload-app\b/i.test(cleaned) ||
    /\biTMSTransporter\b/i.test(cleaned) ||
    /fastlane\s+(?:deliver|pilot|upload_to_app_store)\b/i.test(cleaned) ||
    /apple-actions\/upload-testflight-build|upload-to-app-store/i.test(cleaned);

  const ifExprs = Array.from(cleaned.matchAll(/^[ \t]*if\s*:\s*(.+)$/gm)).map((m) => m[1].trim());
  const inputIfExprs = ifExprs.filter((expr) => /\binputs\.[a-zA-Z0-9_]+/i.test(expr));
  const hasBypassOr = inputIfExprs.some((expr) => /\|\|/.test(expr));
  const matchedGateExpr = inputIfExprs.find((expr) =>
    !/\|\|/.test(expr) &&
    /inputs\.[a-zA-Z0-9_]+\s*==\s*(?:true|'true'|'YES_UPLOAD_NEW_BUILD'|"YES_UPLOAD_NEW_BUILD")/i.test(expr)
  );
  const hasUploadGate = Boolean(matchedGateExpr) && !hasBypassOr;

  let gateInputName = 'confirm_asc_upload';
  if (matchedGateExpr) {
    const inpMatch = matchedGateExpr.match(/inputs\.([a-zA-Z0-9_]+)/i);
    if (inpMatch) gateInputName = inpMatch[1];
  }

  const findInputDefault = (inputName) => {
    const rx = new RegExp(`^([ \\t]+)${inputName}\\s*:`);
    const idx = lines.findIndex((l) => rx.test(l));
    if (idx === -1) return null;
    const indentLen = (lines[idx].match(/^[ \t]*/) || [''])[0].length;
    const sub = extractIndentedSubBlock(lines, idx, indentLen).join('\n');
    const dm = sub.match(/^[ \t]+default\s*:\s*([^\r\n]+)/m);
    return dm ? dm[1].trim().replace(/^['"]|['"]$/g, '') : null;
  };

  const uploadDefaultVal = findInputDefault('confirm_asc_upload') ?? findInputDefault(gateInputName);
  const uploadDefaultSafe =
    uploadDefaultVal === 'false' ||
    uploadDefaultVal === 'NO_DRY_RUN_ONLY' ||
    uploadDefaultVal === 'no';

  const hasNonUploadCheck =
    /CODE_SIGNING_ALLOWED\s*=\s*NO|iphonesimulator|generic\/platform=iOS Simulator|build-for-testing/i.test(cleaned);

  return {
    filePath,
    raw,
    onBlock,
    triggersPushToMain,
    triggersPullRequest,
    hasAltoolUpload,
    hasUploadGate,
    uploadDefaultSafe,
    hasNonUploadCheck,
  };
}

export function scanRepoForSecrets(rootDir) {
  const forbiddenFilePatterns = [
    /\.p8$/i,
    /\.p12$/i,
    /\.mobileprovision$/i,
    /\.keystore$/i,
    /\.jks$/i,
    /(^|[\\/])\.env$/i,
    /(^|[\\/])apple_certs([\\/]|$)/i,
  ];

  let files = [];
  const gitRes = spawnSync('git', ['ls-files'], {
    cwd: rootDir,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (gitRes.status === 0 && gitRes.stdout) {
    files = gitRes.stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // Also scan untracked non-ignored working tree top-level / subdirs (excluding heavy caches)
  const walkFiles = (dir, relBase = '') => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      if (['node_modules', '.git', 'dist', '.gradle', 'build', 'DerivedData'].includes(ent.name)) {
        continue;
      }
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walkFiles(full, rel);
      } else {
        files.push(rel);
      }
    }
  };
  walkFiles(rootDir);
  files = Array.from(new Set(files));

  const forbiddenFiles = [];
  const secretHits = [];
  const textExts = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.yml', '.yaml', '.swift', '.kt', '.java', '.xml', '.plist', '.md', '.txt', '.gradle', '.properties']);

  for (const rel of files) {
    if (forbiddenFilePatterns.some((rx) => rx.test(rel))) {
      forbiddenFiles.push(rel);
      continue;
    }
    // Skip E2E test suite itself when scanning for pattern strings
    if (rel.startsWith('e2e/') || rel.startsWith('e2e\\')) continue;

    const ext = path.extname(rel).toLowerCase();
    if (!textExts.has(ext) && !rel.endsWith('.env.example')) continue;
    const full = path.join(rootDir, rel);
    if (!fs.existsSync(full)) continue;
    let content;
    try {
      content = fs.readFileSync(full, 'utf8');
    } catch {
      continue;
    }

    if (/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----(?:\r?\n)[A-Za-z0-9+/=]{24,}/.test(content)) {
      secretHits.push({ file: rel, reason: 'Embedded PEM private key material' });
    }
    if (/AuthKey_[A-Z0-9]{8,}\.p8/.test(content) && !rel.includes('.github/workflows/') && !rel.endsWith('.md')) {
      secretHits.push({ file: rel, reason: 'AuthKey_*.p8 reference outside CI/docs' });
    }
    if (/P12_PASSWORD\s*[:=]\s*["'][^$"'\s]{4,}/.test(content)) {
      secretHits.push({ file: rel, reason: 'Hardcoded P12_PASSWORD literal' });
    }
    if (/service_role["']?\s*[:=]\s*["']eyJ[A-Za-z0-9_-]+\./.test(content)) {
      secretHits.push({ file: rel, reason: 'Hardcoded Supabase service_role JWT' });
    }
  }

  return {
    scannedCount: files.length,
    forbiddenFiles,
    secretHits,
  };
}

export function runCliCommand(cmd, args = [], { cwd, timeoutMs = 120_000, env = undefined } = {}) {
  const start = Date.now();
  const isWin = process.platform === 'win32';
  const useShell = isWin && /\.(cmd|bat)$/i.test(cmd) || (isWin && ['npm', 'npx'].includes(cmd));
  const res = useShell
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', [cmd, ...args].join(' ')], {
        cwd,
        encoding: 'utf8',
        windowsHide: true,
        timeout: timeoutMs,
        env: env ? { ...process.env, ...env } : process.env,
        maxBuffer: 20 * 1024 * 1024,
      })
    : spawnSync(cmd, args, {
        cwd,
        encoding: 'utf8',
        windowsHide: true,
        timeout: timeoutMs,
        env: env ? { ...process.env, ...env } : process.env,
        maxBuffer: 20 * 1024 * 1024,
      });

  return {
    exitCode: res.status ?? -1,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error ? res.error.message : null,
    durationMs: Date.now() - start,
  };
}

export function collectFilesRecursive(dir, filterFn = () => true) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (curr) => {
    for (const ent of fs.readdirSync(curr, { withFileTypes: true })) {
      const full = path.join(curr, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (filterFn(full, ent.name)) out.push(full);
    }
  };
  walk(dir);
  return out;
}
