import {jpegToPdf} from '@/lib/export/jpegPdf';
import {barRects, EMPTY_COLOR, pieSlices, type ChartData, type ChartKind} from './chart';

export interface ExportLabels {
  /** e.g. "12 résztvevő · 20 szavazat" */
  summary: string;
  /** Shown for anonymous polls instead of voter names. */
  anonymous: string | null;
  noVotes: string;
  /** Shown when the percentages are of the participants rather than of the votes (multiple choice). */
  percentNote: string | null;
  legendVotes: (count: number) => string;
}

export type Measure = (text: string, fontSize: number, bold?: boolean) => number;

const FONT = "'Segoe UI', Roboto, Arial, Helvetica, sans-serif";
const WIDTH = 900;
const PAD = 32;
const INK = '#111827';
const MUTED = '#4b5563';

const estimate: Measure = (text, fontSize, bold) => text.length * fontSize * (bold ? 0.58 : 0.52);

export const escapeXml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char] as string));

/** Greedy word wrap that also breaks words longer than a line — nothing is ever cut off. */
export function wrapText(text: string, maxWidth: number, fontSize: number, measure: Measure, bold = false): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let line = '';
  const fits = (value: string) => measure(value, fontSize, bold) <= maxWidth;

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (fits(candidate)) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    let rest = word;
    while (!fits(rest) && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && !fits(rest.slice(0, cut))) cut -= 1;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

const textLines = (lines: string[], x: number, y: number, lineHeight: number, attrs: string) =>
  lines.map((line, i) => `<text x="${x}" y="${y + i * lineHeight}" ${attrs}>${escapeXml(line)}</text>`).join('');

/** A self-contained SVG (white background) of the question, the chart and the legend. */
export function buildExportSvg(
  data: ChartData,
  kind: ChartKind,
  labels: ExportLabels,
  measure: Measure = estimate
): {svg: string; width: number; height: number} {
  const innerW = WIDTH - 2 * PAD;
  let y = PAD;
  let body = '';

  const titleLines = wrapText(data.question, innerW, 24, measure, true);
  body += textLines(titleLines, PAD, y + 24, 30, `font-size="24" font-weight="700" fill="${INK}"`);
  y += titleLines.length * 30 + 8;

  body += textLines([labels.summary], PAD, y + 14, 18, `font-size="14" fill="${MUTED}"`);
  y += 22;
  if (labels.anonymous) {
    body += textLines([labels.anonymous], PAD, y + 14, 18, `font-size="13" font-style="italic" fill="${MUTED}"`);
    y += 22;
  }
  y += 16;

  const chartH = 300;
  if (kind === 'pie') {
    const r = 130;
    const cx = WIDTH / 2;
    const cy = y + chartH / 2;
    if (data.empty) {
      body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f1f5f9" stroke="${EMPTY_COLOR}" stroke-width="2"/>`;
      body += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="16" fill="${MUTED}">${escapeXml(labels.noVotes)}</text>`;
    } else {
      for (const slice of pieSlices(data.rows, cx, cy, r)) {
        body += slice.full
          ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${slice.color}" stroke="#fff" stroke-width="2"/>`
          : `<path d="${slice.d}" fill="${slice.color}" stroke="#fff" stroke-width="2"/>`;
      }
    }
  } else {
    const plotX = PAD + 40;
    const plotW = innerW - 40;
    const plotTop = y + 20;
    const plotH = chartH - 60;
    const {bars, max} = barRects(data.rows, plotW, plotH);
    const step = max <= 5 ? 1 : Math.ceil(max / 5);
    for (let tick = 0; tick <= max; tick += step) {
      const ty = plotTop + plotH - (tick / max) * plotH;
      body += `<line x1="${plotX}" y1="${ty}" x2="${plotX + plotW}" y2="${ty}" stroke="#e5e7eb"/>`;
      body += `<text x="${plotX - 8}" y="${ty + 4}" text-anchor="end" font-size="12" fill="${MUTED}">${tick}</text>`;
    }
    for (const bar of bars) {
      const bx = plotX + bar.x;
      const by = plotTop + bar.y;
      body += `<rect x="${bx}" y="${by}" width="${bar.width}" height="${bar.height}" fill="${bar.color}"/>`;
      body += `<text x="${bx + bar.width / 2}" y="${by - 6}" text-anchor="middle" font-size="13" font-weight="600" fill="${INK}">${bar.count}</text>`;
      body += `<text x="${bx + bar.width / 2}" y="${plotTop + plotH + 20}" text-anchor="middle" font-size="13" fill="${MUTED}">${bar.index + 1}</text>`;
    }
    body += `<line x1="${plotX}" y1="${plotTop + plotH}" x2="${plotX + plotW}" y2="${plotTop + plotH}" stroke="#9ca3af"/>`;
    if (data.empty) {
      body += `<text x="${plotX + plotW / 2}" y="${plotTop + plotH / 2}" text-anchor="middle" font-size="16" fill="${MUTED}">${escapeXml(labels.noVotes)}</text>`;
    }
  }
  y += chartH + 12;

  // Legend: marker, numbered option text (wrapped), votes + percent.
  const valueW = 170;
  const textX = PAD + 30;
  const textW = innerW - 30 - valueW - 12;
  data.rows.forEach((row, index) => {
    const lines = wrapText(`${index + 1}. ${row.label}`, textW, 14, measure);
    const rowH = Math.max(1, lines.length) * 18 + 8;
    body += `<rect x="${PAD}" y="${y + 2}" width="16" height="16" rx="3" fill="${row.color}"/>`;
    body += textLines(lines, textX, y + 15, 18, `font-size="14" fill="${INK}"`);
    body += `<text x="${WIDTH - PAD}" y="${y + 15}" text-anchor="end" font-size="14" font-weight="600" fill="${INK}">${escapeXml(
      `${labels.legendVotes(row.count)} · ${row.percent}%`
    )}</text>`;
    y += rowH;
  });

  if (labels.percentNote) {
    y += 8;
    const noteLines = wrapText(labels.percentNote, innerW, 12, measure);
    body += textLines(noteLines, PAD, y + 12, 16, `font-size="12" fill="${MUTED}"`);
    y += noteLines.length * 16;
  }

  const height = Math.ceil(y + PAD);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" font-family="${FONT}">` +
    `<rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`;
  return {svg, width: WIDTH, height};
}

/** Text measurement through a canvas, so the wrapping matches what the browser really draws. */
export function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return estimate;
  return (text, fontSize, bold) => {
    ctx.font = `${bold ? '700' : '400'} ${fontSize}px ${FONT}`;
    return ctx.measureText(text).width;
  };
}

async function rasterize(svg: string, width: number, height: number, scale: number): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.decoding = 'async';
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('svg_render_failed'));
  });
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await loaded;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode_failed'))), type, quality);
  });

export function safeFileName(question: string): string {
  const cleaned = question.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return cleaned || 'poll';
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportChartPng(data: ChartData, kind: ChartKind, labels: ExportLabels): Promise<void> {
  const {svg, width, height} = buildExportSvg(data, kind, labels, canvasMeasure());
  const canvas = await rasterize(svg, width, height, 2);
  download(await toBlob(canvas, 'image/png'), `${safeFileName(data.question)}.png`);
}

export async function exportChartPdf(data: ChartData, kind: ChartKind, labels: ExportLabels): Promise<void> {
  const {svg, width, height} = buildExportSvg(data, kind, labels, canvasMeasure());
  const canvas = await rasterize(svg, width, height, 2);
  const jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.95)).arrayBuffer());
  const pdf = jpegToPdf(jpeg, canvas.width, canvas.height, 'portrait');
  download(new Blob([pdf as BlobPart], {type: 'application/pdf'}), `${safeFileName(data.question)}.pdf`);
}
