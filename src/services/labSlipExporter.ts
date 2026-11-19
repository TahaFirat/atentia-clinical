import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { CompositeReport } from '../types/scoring';
import type { TranslationSchema } from '../i18n/schema';

/**
 * Renders a 1080x1920px (9:16 Retina) Swiss Clinical Psychophysics Telemetry Slip
 * onto an offscreen HTML5 Canvas and exports/shares it via Capacitor Share or Web Share/Download.
 */
export function renderLabSlipPngDataUrl(
  report: CompositeReport,
  t: TranslationSchema
): string {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_2D_UNAVAILABLE');
  }

  const bgPaper = '#F7F7F5';
  const bgBox = '#EFECE6';
  const ink = '#111111';
  const muted = '#6E6E6A';
  const hairline = '#E4E4E0';
  const deviation = '#C93B2B';

  // Background paper fill
  ctx.fillStyle = bgPaper;
  ctx.fillRect(0, 0, width, height);

  // Subtle archival ruler grid ticks along left & right edges
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  for (let y = 120; y < height - 100; y += 60) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(62, y);
    ctx.moveTo(width - 62, y);
    ctx.lineTo(width - 48, y);
    ctx.stroke();
  }

  const pad = 96;
  const contentW = width - pad * 2;
  let y = 132;

  const drawRule = (yPos: number, strong = false) => {
    ctx.strokeStyle = strong ? ink : hairline;
    ctx.lineWidth = strong ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(pad, yPos);
    ctx.lineTo(width - pad, yPos);
    ctx.stroke();
  };

  // Header Seal + Title
  ctx.fillStyle = ink;
  ctx.fillRect(width - pad - 36, y - 30, 36, 36);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(width - pad - 46, y - 40, 56, 56);

  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.fillText(t.report.labSlipTitle, pad, y);

  y += 38;
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillStyle = muted;
  const dateShort = report.createdAtIso.slice(0, 16).replace('T', ' ');
  ctx.fillText(
    `${report.referenceCode}  ·  ${dateShort}  ·  ${report.displayRefreshHz}Hz ${t.report.calibratedSuffix}`,
    pad,
    y
  );

  y += 36;
  drawRule(y, true);

  // Primary CII Score Block
  y += 62;
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillStyle = muted;
  ctx.textAlign = 'left';
  ctx.fillText(t.report.ciiLabel, pad, y);

  ctx.textAlign = 'right';
  ctx.fillText(t.report.agePercentileLabel, width - pad, y);

  y += 128;
  const isOverallDeviated = report.compositeCii < 55;
  ctx.font = '600 132px "JetBrains Mono", monospace';
  ctx.fillStyle = isOverallDeviated ? deviation : ink;
  ctx.textAlign = 'left';
  ctx.fillText(`${String(report.compositeCii).padStart(2, '0')}`, pad, y);

  ctx.font = '500 44px "JetBrains Mono", monospace';
  ctx.fillStyle = muted;
  ctx.fillText('/100', pad + 185, y);

  ctx.font = '600 64px "JetBrains Mono", monospace';
  ctx.fillStyle = ink;
  ctx.textAlign = 'right';
  ctx.fillText(`P${report.agePercentile}`, width - pad, y - 24);

  ctx.font = '500 24px "Inter", sans-serif';
  ctx.fillStyle = muted;
  ctx.fillText(`${report.ageBracket} ${t.report.ageSuffix}`, width - pad, y + 18);

  y += 58;
  ctx.fillStyle = bgBox;
  ctx.fillRect(pad, y - 34, contentW, 54);
  ctx.strokeStyle = isOverallDeviated ? deviation : hairline;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, y - 34, contentW, 54);

  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.fillStyle = isOverallDeviated ? deviation : ink;
  ctx.textAlign = 'left';
  ctx.fillText(
    `${t.report.statusPrefix} ${t.report.bands[report.clinicalBand]}`,
    pad + 20,
    y,
    contentW - 40
  );

  y += 54;
  drawRule(y);

  // 4 Axes Breakdown
  y += 52;
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.fillText(t.report.axesSectionTitle, pad, y);

  const axisRows = [
    report.axes.inhib,
    report.axes.vigil,
    report.axes.switchAxis,
    report.axes.memory,
  ];

  y += 20;
  for (const ax of axisRows) {
    y += 66;
    const label = t.report.axisNames[ax.key];
    ctx.font = '500 25px "Inter", sans-serif';
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.fillText(label, pad, y);

    const scoreStr = `${String(ax.finalScore).padStart(2, '0')}/100${ax.isDeviated ? ' [!]' : ''}`;
    ctx.font = '600 25px "JetBrains Mono", monospace';
    ctx.fillStyle = ax.isDeviated ? deviation : ink;
    ctx.textAlign = 'right';
    ctx.fillText(scoreStr, width - pad, y);

    // Bar
    y += 18;
    const barH = 14;
    ctx.fillStyle = bgBox;
    ctx.fillRect(pad, y, contentW, barH);
    ctx.fillStyle = ax.isDeviated ? deviation : ink;
    ctx.fillRect(pad, y, Math.max(8, (contentW * ax.finalScore) / 100), barH);
  }

  y += 58;
  drawRule(y);

  // Hardware-Independent Psychophysical Parameters Table
  y += 54;
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.fillText(t.report.paramsSectionTitle, pad, y);

  const pesFormatted =
    report.sart.pesStatus === 'OPTIMAL_NO_ERROR'
      ? t.report.paramPesOptimal
      : `${report.sart.postErrorSlowingMs >= 0 ? '+' : ''}${report.sart.postErrorSlowingMs} ms`;

  const paramRows: Array<[string, string]> = [
    [t.report.paramTau, `${report.exGaussian.tauEffectiveMs.toFixed(1)} ms`],
    [t.report.paramWpr, `${report.exGaussian.ips85_15Ms.toFixed(1)} ms`],
    [t.report.paramDriftV, report.ezDiffusion.driftRateV.toFixed(3)],
    [t.report.paramBoundaryA, report.ezDiffusion.boundarySeparationA.toFixed(3)],
    [t.report.paramSwitchCost, `+${report.taskSwitch.netSwitchCostMs} ms`],
    [t.report.paramPes, pesFormatted],
  ];

  if (report.telemetry) {
    paramRows.push([
      t.report.paramUcw,
      `${report.telemetry.ucwMinutes.toFixed(1)} ${t.common.minUnit}`,
    ]);
  }

  y += 16;
  for (const [pLabel, pVal] of paramRows) {
    y += 56;
    ctx.font = '400 24px "Inter", sans-serif';
    ctx.fillStyle = muted;
    ctx.textAlign = 'left';
    ctx.fillText(pLabel, pad, y);

    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillStyle = ink;
    ctx.textAlign = 'right';
    ctx.fillText(pVal, width - pad, y);

    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y + 16);
    ctx.lineTo(width - pad, y + 16);
    ctx.stroke();
  }

  // Footer Stamp & Disclaimer
  const footerY = height - 135;
  drawRule(footerY - 36, true);

  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.fillText('ATENTIA · CH.ATENTIA.CLINICAL', pad, footerY);

  if (report.rci) {
    ctx.textAlign = 'right';
    ctx.fillText(
      `RCI: ${report.rci.rciScore >= 0 ? '+' : ''}${report.rci.rciScore.toFixed(2)}`,
      width - pad,
      footerY
    );
  }

  ctx.font = '400 19px "Inter", sans-serif';
  ctx.fillStyle = muted;
  ctx.textAlign = 'left';
  ctx.fillText(t.report.labSlipDisclaimer, pad, footerY + 40, contentW);

  return canvas.toDataURL('image/png');
}

export async function exportAndShareLabSlip(
  report: CompositeReport,
  t: TranslationSchema
): Promise<void> {
  const dataUrl = renderLabSlipPngDataUrl(report, t);
  const commaIdx = dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const fileName = `atentia-slip-${report.referenceCode.toLowerCase()}.png`;

  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Cache,
    });

    await Share.share({
      title: `ATENTIA · ${report.referenceCode}`,
      url: written.uri,
      dialogTitle: t.report.shareLabSlipBtn,
    });
    return;
  }

  // Web Share API with File support or direct PNG download fallback
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], fileName, { type: 'image/png' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `ATENTIA · ${report.referenceCode}`,
        files: [file],
      });
      return;
    }
  } catch {
    // Fallback to browser download below
  }

  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
