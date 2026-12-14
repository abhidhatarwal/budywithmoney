// Rich, colorful Portfolio PDF report: gradient cover band, KPI cards,
// detailed donut/bar/trend canvas charts, and full multi-page colorful tables
// covering every category, holding, monthly record, entry, and Emergency Fund.

import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';

const PALETTE = [
  '#6366f1',
  '#a855f7',
  '#ec4899',
  '#f97316',
  '#f59e0b',
  '#10b981',
  '#14b8a6',
  '#3b82f6',
  '#8b5cf6',
  '#ef4444',
];

export interface PortfolioHoldingRow {
  name: string;
  type: string;
  count: number;
  original: number;
  current: number;
}

export interface PortfolioTypeRow {
  type: string;
  count: number;
  original: number;
  current: number;
}

export interface PortfolioEntryRow {
  name: string;
  type: string;
  period: string;
  original: number;
  current: number;
  notes?: string | null;
}

export interface PortfolioMonthRow {
  label: string;
  total: number;
  orig: number;
  count?: number;
}

export interface PortfolioReportData {
  periodLabel: string;
  cvOn: boolean;
  total: number;
  originalTotal: number;
  topTypeName: string;
  holdingsCount: number;
  pieByType: { name: string; value: number }[];
  pieByName: { name: string; value: number }[];
  lineData: { label: string; Invested: number; Original?: number }[];
  byMonth: PortfolioMonthRow[];
  formatAmount: (n: number) => string;
  symbol: string;
  entries?: PortfolioEntryRow[];
  allHoldings?: PortfolioHoldingRow[];
  byTypeRows?: PortfolioTypeRow[];
  emergencyFund?: {
    total: number;
    originalTotal: number;
    entries: PortfolioEntryRow[];
  };
}

// ---------- text & color helpers ---------------------------------------------

const WINANSI_MAP: Record<string, string> = {
  '\u00a0': ' ',
  '\u202f': ' ',
  '\u2009': ' ',
  '\u20b9': 'Rs. ', // ₹ -> avoid jsPDF WinAnsi truncation to '¹'
  '\u2212': '-', // minus sign
  '\u2192': '->',
  '\u20a8': 'Rs. ',
  '\u20a9': 'KRW ',
  '\u20ba': 'TRY ',
  '\u20b4': 'UAH ',
  '\u062f.\u0625': 'AED ',
};

const WINANSI_SPECIAL_CODES = new Set([
  0x20ac, // €
  0x201a, // ‚
  0x0192, // ƒ
  0x201e, // „
  0x2026, // …
  0x2020, // †
  0x2021, // ‡
  0x02c6, // ˆ
  0x2030, // ‰
  0x0160, // Š
  0x2039, // ‹
  0x0152, // Œ
  0x017d, // Ž
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2022, // •
  0x2013, // –
  0x2014, // —
  0x02dc, // ˜
  0x2122, // ™
  0x0161, // š
  0x203a, // ›
  0x0153, // œ
  0x017e, // ž
  0x0178, // Ÿ
]);

/**
 * Normalizes formatted numbers/strings for jsPDF built-in fonts (WinAnsi),
 * preventing non-Latin currency symbols like `₹` (U+20B9) from rendering as `¹`.
 */
export function pdfSafeText(input: string): string {
  const out = input
    .replace(/\u062f\.\u0625/g, 'AED ')
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/\u20b9/g, 'Rs. ')
    .replace(/\u20a8/g, 'Rs. ')
    .replace(/\u2212/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u20a9/g, 'KRW ')
    .replace(/\u20ba/g, 'TRY ')
    .replace(/\u20b4/g, 'UAH ')
    .replace(/Rs\.\s+/g, 'Rs. ');

  let sanitized = '';
  for (const ch of out) {
    const code = ch.charCodeAt(0);
    if (code <= 0xff || WINANSI_SPECIAL_CODES.has(code)) {
      sanitized += ch;
    } else if (WINANSI_MAP[ch]) {
      sanitized += WINANSI_MAP[ch];
    }
  }
  return sanitized.replace(/\s{2,}/g, ' ').trim();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function fmtSignedAmount(n: number, fmt: (v: number) => string): string {
  if (Math.abs(n) < 0.005) return pdfSafeText(fmt(0));
  const prefix = n > 0 ? '+' : '-';
  return `${prefix}${pdfSafeText(fmt(Math.abs(n)))}`;
}

function fmtPctChange(original: number, current: number): string {
  if (original <= 0) return current > 0 ? '+100.0%' : '0.0%';
  const pct = ((current - original) / original) * 100;
  const sign = pct > 0.05 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

// ---------- canvas helpers ---------------------------------------------------

function mkCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Unable to draw report');
  ctx.scale(2, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  return { c, ctx };
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function hgrad(ctx: CanvasRenderingContext2D, stops: Array<[number, string]>, x = 0, y = 0, w = 1, h = 0) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}

function compact(n: number, symbol: string) {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const safeSym = pdfSafeText(symbol);
  const sym = safeSym.endsWith('.') ? `${safeSym} ` : safeSym;
  if (abs >= 1e7) return `${sign}${sym}${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return `${sign}${sym}${Math.round(abs)}`;
}

function fmtDate(d: Date) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- chart pieces -----------------------------------------------------

function headerBand(periodLabel: string, generated: string) {
  const W = 760;
  const H = 96;
  const { c, ctx } = mkCanvas(W, H);
  ctx.fillStyle = hgrad(ctx, [[0, '#4338ca'], [0.5, '#7c3aed'], [1, '#db2777']], 0, 0, W, H);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.arc(W - 44, 18, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W - 110, H - 10, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 12px "DM Sans", sans-serif';
  ctx.fillText('BUDDY WITH MONEY', 32, 26);
  ctx.font = '700 28px "DM Sans", sans-serif';
  ctx.fillText('Portfolio & Investment Report', 32, 57);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '400 12.5px "DM Sans", sans-serif';
  ctx.fillText(`${pdfSafeText(periodLabel)}  |  Generated ${generated}`, 32, 80);
  return { c, mmW: 210, mmH: (H / W) * 210 };
}

function totalCard(
  total: number,
  originalTotal: number,
  cvOn: boolean,
  label: string,
  fmt: (n: number) => string,
  efTotal?: number,
) {
  const W = 760;
  const H = 96;
  const { c, ctx } = mkCanvas(W, H);
  rr(ctx, 4, 4, W - 8, H - 8, 18);
  ctx.fillStyle = hgrad(ctx, [[0, '#eef2ff'], [0.55, '#f5f3ff'], [1, '#fdf2f8']], 4, 4, W - 8, H - 8);
  ctx.fill();
  ctx.strokeStyle = '#c7d2fe';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '700 11.5px "DM Sans", sans-serif';
  ctx.fillText(pdfSafeText(label).toUpperCase(), 26, 29);

  const g = ctx.createLinearGradient(26, 0, 520, 0);
  g.addColorStop(0, '#4338ca');
  g.addColorStop(1, '#db2777');
  ctx.fillStyle = g;
  ctx.font = '800 34px "DM Sans", sans-serif';
  ctx.fillText(pdfSafeText(fmt(total)), 26, 68);

  if (cvOn) {
    const gain = total - originalTotal;
    const isPos = gain >= 0;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = '500 12px "DM Sans", sans-serif';
    ctx.fillText(`Original invested: ${pdfSafeText(fmt(originalTotal))}`, W - 26, 32);

    const badgeText = `Net ${isPos ? 'Gain' : 'Loss'}: ${fmtSignedAmount(gain, fmt)} (${fmtPctChange(originalTotal, total)})`;
    ctx.font = '700 12.5px "DM Sans", sans-serif';
    const bw = Math.min(ctx.measureText(badgeText).width + 24, 340);
    const bx = W - 26 - bw;
    rr(ctx, bx, 45, bw, 28, 14);
    ctx.fillStyle = isPos ? '#dcfce7' : '#ffe4e6';
    ctx.fill();
    ctx.fillStyle = isPos ? '#15803d' : '#be123c';
    ctx.fillText(badgeText, W - 38, 63);
    ctx.textAlign = 'left';
  } else if (efTotal && efTotal > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#047857';
    ctx.font = '600 12.5px "DM Sans", sans-serif';
    ctx.fillText(`Emergency Fund: ${pdfSafeText(fmt(efTotal))}`, W - 26, 46);
    ctx.fillStyle = '#475569';
    ctx.font = '500 11.5px "DM Sans", sans-serif';
    ctx.fillText(`Total Wealth: ${pdfSafeText(fmt(total + efTotal))}`, W - 26, 66);
    ctx.textAlign = 'left';
  }

  return { c, mmW: 178, mmH: (H / W) * 178 };
}

function statCard(value: string, label: string, sub: string, tint: [string, string], accent: string) {
  const W = 230;
  const H = 94;
  const { c, ctx } = mkCanvas(W, H);
  rr(ctx, 3, 3, W - 6, H - 6, 14);
  ctx.fillStyle = hgrad(ctx, [[0, tint[0]], [1, tint[1]]], 3, 3, W - 6, H - 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '700 10.5px "DM Sans", sans-serif';
  const lab = pdfSafeText(label).toUpperCase();
  ctx.fillText(lab.length > 22 ? lab.slice(0, 21) + '...' : lab, 15, 24);

  ctx.fillStyle = accent;
  ctx.font = '800 20px "DM Sans", sans-serif';
  const valStr = pdfSafeText(value);
  ctx.fillText(valStr.length > 16 ? valStr.slice(0, 15) + '..' : valStr, 15, 53);

  ctx.fillStyle = '#475569';
  ctx.font = '500 10.5px "DM Sans", sans-serif';
  const subStr = pdfSafeText(sub);
  ctx.fillText(subStr.length > 26 ? subStr.slice(0, 25) + '...' : subStr, 15, 76);

  return { c, mmW: 42.5, mmH: (H / W) * 42.5 };
}

function pieChart(data: { name: string; value: number }[], size: number, mmSize: number, centerLabel?: string, colorShift = 0) {
  const { c, ctx } = mkCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const outer = size / 2 - 4;
  const inner = outer * 0.54;
  const sum = data.reduce((s, d) => s + Math.max(d.value, 0), 0);
  let start = -Math.PI / 2;
  data.forEach((d, i) => {
    const v = Math.max(d.value, 0);
    const angle = sum > 0 ? (v / sum) * Math.PI * 2 : (Math.PI * 2) / Math.max(data.length, 1);
    const end = start + angle;
    ctx.beginPath();
    ctx.fillStyle = PALETTE[(i + colorShift) % PALETTE.length];
    ctx.moveTo(cx + Math.cos(start) * inner, cy + Math.sin(start) * inner);
    ctx.arc(cx, cy, outer, start, end);
    ctx.lineTo(cx + Math.cos(end) * inner, cy + Math.sin(end) * inner);
    ctx.arc(cx, cy, inner, end, start, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    start = end;
  });
  if (centerLabel) {
    ctx.fillStyle = '#1e293b';
    ctx.font = `700 ${Math.round(size * 0.085)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(pdfSafeText(centerLabel), cx, cy + size * 0.01);
    ctx.fillStyle = '#64748b';
    ctx.font = `500 ${Math.round(size * 0.05)}px "DM Sans", sans-serif`;
    ctx.fillText('portfolio', cx, cy + size * 0.09);
    ctx.textAlign = 'left';
  }
  return { c, mmW: mmSize, mmH: mmSize };
}

function categoryComparisonBarChart(
  rows: PortfolioTypeRow[],
  cvOn: boolean,
  symbol: string,
) {
  const W = 740;
  const H = 200;
  const { c, ctx } = mkCanvas(W, H);
  const pad = { l: 64, r: 16, t: cvOn ? 28 : 20, b: 34 };
  const maxVal = Math.max(
    ...rows.flatMap(r => (cvOn ? [r.original, r.current] : [r.current])),
    1,
  );
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  if (cvOn) {
    ctx.font = '600 10.5px "DM Sans", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(W - 210, 7, 10, 10);
    ctx.fillStyle = '#475569';
    ctx.fillText('Original', W - 195, 16);
    ctx.fillStyle = '#6366f1';
    ctx.fillRect(W - 125, 7, 10, 10);
    ctx.fillStyle = '#475569';
    ctx.fillText('Current Value', W - 110, 16);
  }

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748b';
  ctx.font = '400 10px "DM Sans", sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = (maxVal / 4) * i;
    const y = pad.t + plotH - (v / maxVal) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(W - pad.r, y);
    ctx.stroke();
    ctx.fillText(compact(v, symbol), pad.l - 7, y + 3);
  }

  ctx.textAlign = 'center';
  const n = Math.max(rows.length, 1);
  const slot = plotW / n;

  rows.forEach((r, i) => {
    const col = PALETTE[i % PALETTE.length];
    const centerX = pad.l + slot * i + slot / 2;
    if (cvOn) {
      const bw = Math.min(slot * 0.34, 30);
      const gap = 4;
      const x1 = centerX - bw - gap / 2;
      const x2 = centerX + gap / 2;
      const h1 = (Math.max(r.original, 0) / maxVal) * plotH;
      const h2 = (Math.max(r.current, 0) / maxVal) * plotH;
      const y1 = pad.t + plotH - h1;
      const y2 = pad.t + plotH - h2;

      rr(ctx, x1, y1, bw, Math.max(h1, 2), 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();

      const g = ctx.createLinearGradient(0, y2, 0, pad.t + plotH);
      g.addColorStop(0, col);
      g.addColorStop(1, col + '88');
      rr(ctx, x2, y2, bw, Math.max(h2, 2), 4);
      ctx.fillStyle = g;
      ctx.fill();

      if (h2 > 14) {
        ctx.fillStyle = '#1e293b';
        ctx.font = '600 9px "DM Sans", sans-serif';
        ctx.fillText(compact(r.current, symbol), x2 + bw / 2, y2 - 4);
      }
    } else {
      const bw = Math.min(slot * 0.56, 52);
      const x = centerX - bw / 2;
      const bh = (Math.max(r.current, 0) / maxVal) * plotH;
      const y = pad.t + plotH - bh;
      const g = ctx.createLinearGradient(0, y, 0, pad.t + plotH);
      g.addColorStop(0, col);
      g.addColorStop(1, col + '66');
      rr(ctx, x, y, bw, Math.max(bh, 2), 5);
      ctx.fillStyle = g;
      ctx.fill();
      if (bh > 14) {
        ctx.fillStyle = '#1e293b';
        ctx.font = '600 9.5px "DM Sans", sans-serif';
        ctx.fillText(compact(r.current, symbol), centerX, y - 5);
      }
    }

    ctx.fillStyle = '#334155';
    ctx.font = '500 10px "DM Sans", sans-serif';
    const nm = r.type.length > 11 ? r.type.slice(0, 10) + '...' : r.type;
    ctx.fillText(pdfSafeText(nm), centerX, H - 11);
  });

  ctx.textAlign = 'left';
  return { c, mmW: 178, mmH: (H / W) * 178 };
}

function lineChart(
  data: { label: string; Invested: number; Original?: number }[],
  cvOn: boolean,
  symbol: string,
) {
  const W = 740;
  const H = 190;
  const { c, ctx } = mkCanvas(W, H);
  const hasDual = cvOn && data.some(d => d.Original !== undefined);
  const pad = { l: 64, r: 18, t: hasDual ? 26 : 16, b: 32 };
  const allVals = data.flatMap(d => (hasDual && d.Original !== undefined ? [d.Invested, d.Original] : [d.Invested]));
  const max = Math.max(...allVals, 1);
  const min = Math.min(...allVals, 0);
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const px = (i: number) => pad.l + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const py = (v: number) => pad.t + plotH - ((v - min) / (max - min || 1)) * plotH;

  if (hasDual) {
    ctx.font = '600 10.5px "DM Sans", sans-serif';
    ctx.fillStyle = '#6366f1';
    ctx.fillRect(W - 220, 7, 12, 3);
    ctx.fillStyle = '#475569';
    ctx.fillText('Current Value', W - 203, 12);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(W - 110, 7, 12, 3);
    ctx.fillStyle = '#475569';
    ctx.fillText('Original', W - 93, 12);
  }

  ctx.strokeStyle = '#e2e8f0';
  ctx.fillStyle = '#64748b';
  ctx.font = '400 10px "DM Sans", sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) / 4) * i;
    const y = py(v);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(W - pad.r, y);
    ctx.stroke();
    ctx.fillText(compact(v, symbol), pad.l - 7, y + 3);
  }

  const vals = data.map(d => d.Invested);
  if (vals.length > 0) {
    const g = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
    g.addColorStop(0, 'rgba(99,102,241,0.32)');
    g.addColorStop(1, 'rgba(99,102,241,0.02)');
    ctx.beginPath();
    ctx.moveTo(px(0), py(vals[0]));
    vals.forEach((v, i) => ctx.lineTo(px(i), py(v)));
    ctx.lineTo(px(vals.length - 1), pad.t + plotH);
    ctx.lineTo(px(0), pad.t + plotH);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    if (hasDual) {
      const origVals = data.map(d => d.Original ?? d.Invested);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px(0), py(origVals[0]));
      origVals.forEach((v, i) => ctx.lineTo(px(i), py(v)));
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(px(0), py(vals[0]));
    vals.forEach((v, i) => ctx.lineTo(px(i), py(v)));
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.textAlign = 'center';
    const step = Math.max(1, Math.ceil(data.length / 9));
    data.forEach((d, i) => {
      ctx.beginPath();
      ctx.arc(px(i), py(vals[i]), 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#6366f1';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (i % step === 0 || i === data.length - 1) {
        ctx.fillStyle = '#475569';
        ctx.font = '500 9px "DM Sans", sans-serif';
        ctx.fillText(pdfSafeText(d.label), px(i), H - 10);
      }
    });
  }

  ctx.textAlign = 'left';
  return { c, mmW: 178, mmH: (H / W) * 178 };
}

// ---------- doc composition --------------------------------------------------

function sectionTitle(doc: jsPDF, text: string, y: number, accentRgb: [number, number, number] = [67, 56, 202]): number {
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.roundedRect(16, y - 3.6, 2.5, 4.4, 0.8, 0.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(pdfSafeText(text), 20.5, y);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(16, y + 2.4, 194, y + 2.4);
  return y + 7.5;
}

function pieWithLegend(
  doc: jsPDF,
  data: { name: string; value: number }[],
  y: number,
  opts: {
    mmSize: number;
    centerLabel?: string;
    legendOffset: number;
    colorShift?: number;
    fmt: (n: number) => string;
  },
) {
  const { mmSize, centerLabel, legendOffset, colorShift = 0, fmt } = opts;
  const chartData =
    data.length > 9
      ? [
          ...data.slice(0, 8),
          { name: `Others (${data.length - 8})`, value: data.slice(8).reduce((s, d) => s + d.value, 0) },
        ]
      : data;

  const pie = pieChart(chartData, 280, mmSize, centerLabel, colorShift);
  doc.addImage(pie.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, pie.mmW, pie.mmH);

  const sum = chartData.reduce((s, x) => s + Math.max(x.value, 0), 0);
  const rowStep = Math.min(6.2, Math.max(4.6, (mmSize - 2) / Math.max(chartData.length, 1)));
  let ly = y + 4.5;

  chartData.forEach((row, i) => {
    const colHex = PALETTE[(i + colorShift) % PALETTE.length];
    const [r, g, b] = hexToRgb(colHex);
    doc.setFillColor(r, g, b);
    doc.roundedRect(16 + legendOffset, ly - 2.6, 3.2, 3.2, 0.8, 0.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    const pct = sum > 0 ? ((row.value / sum) * 100).toFixed(1) : '0.0';
    const rawName = pdfSafeText(row.name);
    const nm = rawName.length > 22 ? rawName.slice(0, 21) + '...' : rawName;
    doc.text(nm, 16 + legendOffset + 5.2, ly);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${pdfSafeText(fmt(row.value))} (${pct}%)`, 194, ly, { align: 'right' });
    ly += rowStep;
  });

  return Math.max(y + mmSize, ly + 1);
}

function getLastTableY(doc: jsPDF): number {
  const withFinal = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withFinal.lastAutoTable?.finalY ?? 30;
}

function ensureSpace(doc: jsPDF, currentY: number, neededMm: number): number {
  if (currentY + neededMm > 274) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

function renderStyledTable(
  doc: jsPDF,
  title: string,
  startY: number,
  head: string[],
  body: RowInput[],
  options: {
    headColor: [number, number, number];
    stripeColor?: [number, number, number];
    totalRowIndex?: number;
    swatchColors?: string[];
    numericCols?: number[];
    gainCol?: number;
    columnWidths?: Record<number, number>;
  },
): number {
  let y = ensureSpace(doc, startY, 32);
  y = sectionTitle(doc, title, y, options.headColor);

  const safeHead = [head.map(h => pdfSafeText(h))];
  const safeBody = body.map(row =>
    Array.isArray(row) ? row.map(cell => (typeof cell === 'string' ? pdfSafeText(cell) : cell)) : row,
  );

  const colStyles: Record<number, Record<string, unknown>> = {};
  (options.numericCols ?? []).forEach(idx => {
    colStyles[idx] = { ...(colStyles[idx] ?? {}), halign: 'right' };
  });
  if (options.columnWidths) {
    Object.entries(options.columnWidths).forEach(([idx, w]) => {
      const k = Number(idx);
      colStyles[k] = { ...(colStyles[k] ?? {}), cellWidth: w };
    });
  }

  autoTable(doc, {
    startY: y,
    head: safeHead,
    body: safeBody,
    tableWidth: 178,
    theme: 'grid',
    margin: { left: 16, right: 16, top: 18, bottom: 18 },
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: { top: 2.5, right: 2.6, bottom: 2.5, left: 2.6 },
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: options.headColor,
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.3,
      cellPadding: { top: 3, right: 2.6, bottom: 3, left: 2.6 },
    },
    alternateRowStyles: {
      fillColor: options.stripeColor ?? [248, 250, 252],
    },
    columnStyles: colStyles as never,
    didParseCell(hook) {
      if (hook.section !== 'body') return;
      if (options.totalRowIndex !== undefined && hook.row.index === options.totalRowIndex) {
        hook.cell.styles.fillColor = [238, 242, 255];
        hook.cell.styles.fontStyle = 'bold';
        hook.cell.styles.textColor = [30, 27, 75];
      }
      if (options.swatchColors && hook.column.index === 0 && hook.row.index < options.swatchColors.length) {
        hook.cell.styles.cellPadding = { top: 2.5, right: 2.6, bottom: 2.5, left: 7.2 };
      }
      if (options.gainCol !== undefined && hook.column.index === options.gainCol) {
        const txt = String(hook.cell.raw ?? '');
        if (txt.startsWith('+')) {
          hook.cell.styles.textColor = [21, 128, 61];
          hook.cell.styles.fontStyle = 'bold';
        } else if (txt.startsWith('-')) {
          hook.cell.styles.textColor = [190, 18, 60];
          hook.cell.styles.fontStyle = 'bold';
        }
      }
    },
    didDrawCell(hook) {
      if (
        hook.section === 'body' &&
        options.swatchColors &&
        hook.column.index === 0 &&
        hook.row.index < options.swatchColors.length
      ) {
        const [r, g, b] = hexToRgb(options.swatchColors[hook.row.index]);
        doc.setFillColor(r, g, b);
        doc.roundedRect(hook.cell.x + 2.2, hook.cell.y + hook.cell.height / 2 - 1.4, 2.8, 2.8, 0.7, 0.7, 'F');
      }
    },
  });

  return getLastTableY(doc) + 8;
}

function addFooters(doc: jsPDF, generated: string) {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(16, 286, 194, 286);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(`Buddy with Money | Portfolio Report | ${generated}`), 16, 290.5);
    doc.text(`Page ${p} of ${totalPages}`, 194, 290.5, { align: 'right' });
  }
}

function deriveTypeRows(d: PortfolioReportData): PortfolioTypeRow[] {
  if (d.byTypeRows && d.byTypeRows.length > 0) {
    return [...d.byTypeRows].sort((a, b) => b.current - a.current);
  }
  if (d.entries && d.entries.length > 0) {
    const map = new Map<string, PortfolioTypeRow>();
    d.entries.forEach(e => {
      const cur = map.get(e.type) ?? { type: e.type, count: 0, original: 0, current: 0 };
      cur.count += 1;
      cur.original += e.original;
      cur.current += e.current;
      map.set(e.type, cur);
    });
    return [...map.values()].sort((a, b) => b.current - a.current);
  }
  return [...d.pieByType]
    .sort((a, b) => b.value - a.value)
    .map(p => ({ type: p.name, count: 1, original: p.value, current: p.value }));
}

function deriveHoldingRows(d: PortfolioReportData): PortfolioHoldingRow[] {
  if (d.allHoldings && d.allHoldings.length > 0) {
    return [...d.allHoldings].sort((a, b) => b.current - a.current);
  }
  if (d.entries && d.entries.length > 0) {
    const map = new Map<string, PortfolioHoldingRow>();
    d.entries.forEach(e => {
      const key = `${e.name}__${e.type}`;
      const cur = map.get(key) ?? { name: e.name, type: e.type, count: 0, original: 0, current: 0 };
      cur.count += 1;
      cur.original += e.original;
      cur.current += e.current;
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.current - a.current);
  }
  return [...d.pieByName]
    .sort((a, b) => b.value - a.value)
    .map(p => ({ name: p.name, type: 'Investment', count: 1, original: p.value, current: p.value }));
}

// ---------- public export ----------------------------------------------------

export async function exportPortfolioReport(d: PortfolioReportData) {
  const generated = fmtDate(new Date());
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const fmt = d.formatAmount;
  const label = d.cvOn ? 'Total Invested - Current Value' : 'Total Invested';

  const typeRows = deriveTypeRows(d);
  const holdingRows = deriveHoldingRows(d);
  const totalGain = d.total - d.originalTotal;
  const topTypeVal = typeRows[0]?.current ?? 0;
  const topTypeShare = d.total > 0 ? ((topTypeVal / d.total) * 100).toFixed(1) : '0.0';

  // ---------------- Page 1: Cover, KPIs & Category Visuals ----------------
  const hdr = headerBand(d.periodLabel, generated);
  doc.addImage(hdr.c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, hdr.mmW, hdr.mmH);

  let y = hdr.mmH + 5;
  const tc = totalCard(d.total, d.originalTotal, d.cvOn, label, fmt, d.emergencyFund?.total);
  doc.addImage(tc.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, tc.mmW, tc.mmH);
  y += tc.mmH + 4.5;

  const entryCount = d.entries?.length ?? holdingRows.reduce((s, r) => s + r.count, 0);
  const cards = [
    statCard(
      String(d.holdingsCount),
      'Categories',
      `${holdingRows.length} unique holdings`,
      ['#eef2ff', '#e0e7ff'],
      '#4338ca',
    ),
    statCard(
      String(entryCount),
      'Total Entries',
      `${d.byMonth.length} active months`,
      ['#f5f3ff', '#ede9fe'],
      '#7c3aed',
    ),
    statCard(
      d.topTypeName || '-',
      'Top Category',
      `${topTypeShare}% of portfolio`,
      ['#fdf2f8', '#fce7f3'],
      '#db2777',
    ),
    d.cvOn
      ? statCard(
          fmtSignedAmount(totalGain, fmt),
          'Est. Return',
          `${fmtPctChange(d.originalTotal, d.total)} overall`,
          totalGain >= 0 ? ['#ecfdf5', '#d1fae5'] : ['#fff1f2', '#ffe4e6'],
          totalGain >= 0 ? '#047857' : '#be123c',
        )
      : statCard(
          compact(d.byMonth.length > 0 ? d.total / d.byMonth.length : d.total, d.symbol),
          'Monthly Avg',
          `${d.periodLabel}`,
          ['#ecfdf5', '#d1fae5'],
          '#047857',
        ),
  ];

  cards.forEach((sc, i) => {
    doc.addImage(sc.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16 + i * 45.16, y, sc.mmW, sc.mmH);
  });
  y += cards[0].mmH + 7;

  if (typeRows.length > 0) {
    y = sectionTitle(doc, 'Portfolio Allocation by Category', y, [67, 56, 202]);
    y = pieWithLegend(
      doc,
      typeRows.map(t => ({ name: t.type, value: t.current })),
      y,
      {
        mmSize: 54,
        centerLabel: compact(d.total, d.symbol),
        legendOffset: 61,
        fmt,
      },
    );
    y += 5;

    y = ensureSpace(doc, y, 56);
    y = sectionTitle(
      doc,
      d.cvOn ? 'Category Comparison (Original vs Current)' : 'Category Breakdown Chart',
      y,
      [124, 58, 237],
    );
    const bc = categoryComparisonBarChart(typeRows, d.cvOn, d.symbol);
    doc.addImage(bc.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, bc.mmW, bc.mmH);
    y += bc.mmH + 6;
  }

  // ---------------- Page 2: Holdings Chart, Trend Chart & Category Table ----
  doc.addPage();
  y = 18;

  if (holdingRows.length > 0) {
    y = sectionTitle(doc, 'Allocation by Holding', y, [219, 39, 119]);
    y = pieWithLegend(
      doc,
      holdingRows.map(h => ({ name: h.name, value: h.current })),
      y,
      {
        mmSize: 54,
        centerLabel: `${holdingRows.length} items`,
        legendOffset: 61,
        colorShift: 3,
        fmt,
      },
    );
    y += 6;
  }

  if (d.lineData.length > 0) {
    y = ensureSpace(doc, y, 58);
    y = sectionTitle(
      doc,
      d.cvOn ? 'Monthly Investment & Value Trend' : 'Monthly Investment Trend',
      y,
      [37, 99, 235],
    );
    const lc = lineChart(d.lineData, d.cvOn, d.symbol);
    doc.addImage(lc.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, lc.mmW, lc.mmH);
    y += lc.mmH + 8;
  }

  // Category Breakdown Table
  if (typeRows.length > 0) {
    const typeSumOrig = typeRows.reduce((s, r) => s + r.original, 0);
    const typeSumCurr = typeRows.reduce((s, r) => s + r.current, 0);
    const typeEntrySum = typeRows.reduce((s, r) => s + r.count, 0);
    const typeBody: RowInput[] = typeRows.map(r => {
      const share = typeSumCurr > 0 ? `${((r.current / typeSumCurr) * 100).toFixed(1)}%` : '0.0%';
      const gain = r.current - r.original;
      return d.cvOn
        ? [r.type, String(r.count), share, fmt(r.original), fmt(r.current), fmtSignedAmount(gain, fmt), fmtPctChange(r.original, r.current)]
        : [r.type, String(r.count), share, fmt(r.current)];
    });
    typeBody.push(
      d.cvOn
        ? ['Total Portfolio', String(typeEntrySum), '100.0%', fmt(typeSumOrig), fmt(typeSumCurr), fmtSignedAmount(typeSumCurr - typeSumOrig, fmt), fmtPctChange(typeSumOrig, typeSumCurr)]
        : ['Total Portfolio', String(typeEntrySum), '100.0%', fmt(typeSumCurr)],
    );

    y = renderStyledTable(
      doc,
      'Category Summary Table',
      y,
      d.cvOn
        ? ['Category', 'Entries', 'Share', 'Original', 'Current', 'Gain / Loss', 'Return']
        : ['Category', 'Entries', 'Share', 'Invested'],
      typeBody,
      {
        headColor: [67, 56, 202],
        stripeColor: [248, 250, 252],
        totalRowIndex: typeBody.length - 1,
        swatchColors: typeRows.map((_, i) => PALETTE[i % PALETTE.length]),
        numericCols: d.cvOn ? [1, 2, 3, 4, 5, 6] : [1, 2, 3],
        gainCol: d.cvOn ? 5 : undefined,
      },
    );
  }

  // ---------------- All Holdings Summary Table ------------------------------
  if (holdingRows.length > 0) {
    const hSumOrig = holdingRows.reduce((s, r) => s + r.original, 0);
    const hSumCurr = holdingRows.reduce((s, r) => s + r.current, 0);
    const hCountSum = holdingRows.reduce((s, r) => s + r.count, 0);
    const holdingBody: RowInput[] = holdingRows.map((h, i) => {
      const share = hSumCurr > 0 ? `${((h.current / hSumCurr) * 100).toFixed(1)}%` : '0.0%';
      const gain = h.current - h.original;
      return d.cvOn
        ? [String(i + 1), h.name, h.type, String(h.count), share, fmt(h.original), fmt(h.current), fmtSignedAmount(gain, fmt), fmtPctChange(h.original, h.current)]
        : [String(i + 1), h.name, h.type, String(h.count), share, fmt(h.current)];
    });
    holdingBody.push(
      d.cvOn
        ? ['', 'All Holdings Total', '-', String(hCountSum), '100.0%', fmt(hSumOrig), fmt(hSumCurr), fmtSignedAmount(hSumCurr - hSumOrig, fmt), fmtPctChange(hSumOrig, hSumCurr)]
        : ['', 'All Holdings Total', '-', String(hCountSum), '100.0%', fmt(hSumCurr)],
    );

    y = renderStyledTable(
      doc,
      `All Holdings Breakdown (${holdingRows.length})`,
      y,
      d.cvOn
        ? ['#', 'Holding', 'Category', 'Entries', 'Share', 'Original', 'Current', 'Gain / Loss', 'Return']
        : ['#', 'Holding', 'Category', 'Entries', 'Share', 'Invested'],
      holdingBody,
      {
        headColor: [124, 58, 237],
        stripeColor: [250, 245, 255],
        totalRowIndex: holdingBody.length - 1,
        numericCols: d.cvOn ? [0, 3, 4, 5, 6, 7, 8] : [0, 3, 4, 5],
        gainCol: d.cvOn ? 7 : undefined,
        columnWidths: { 0: 9 },
      },
    );
  }

  // ---------------- Monthly History Table -----------------------------------
  if (d.byMonth.length > 0) {
    const grandCurr = d.byMonth.reduce((s, m) => s + m.total, 0);
    const grandOrig = d.byMonth.reduce((s, m) => s + m.orig, 0);
    const grandCount = d.byMonth.reduce((s, m) => s + (m.count ?? 0), 0);
    const hasMonthCount = d.byMonth.some(m => m.count !== undefined);
    const monthRows: RowInput[] = [...d.byMonth].reverse().map(m => {
      const share = grandCurr > 0 ? `${((m.total / grandCurr) * 100).toFixed(1)}%` : '0.0%';
      const gain = m.total - m.orig;
      if (d.cvOn) {
        return hasMonthCount
          ? [m.label, String(m.count ?? 0), share, fmt(m.orig), fmt(m.total), fmtSignedAmount(gain, fmt)]
          : [m.label, share, fmt(m.orig), fmt(m.total), fmtSignedAmount(gain, fmt)];
      }
      return hasMonthCount ? [m.label, String(m.count ?? 0), share, fmt(m.total)] : [m.label, share, fmt(m.total)];
    });
    monthRows.push(
      d.cvOn
        ? hasMonthCount
          ? ['Grand Total', String(grandCount), '100.0%', fmt(grandOrig), fmt(grandCurr), fmtSignedAmount(grandCurr - grandOrig, fmt)]
          : ['Grand Total', '100.0%', fmt(grandOrig), fmt(grandCurr), fmtSignedAmount(grandCurr - grandOrig, fmt)]
        : hasMonthCount
          ? ['Grand Total', String(grandCount), '100.0%', fmt(grandCurr)]
          : ['Grand Total', '100.0%', fmt(grandCurr)],
    );

    const head = d.cvOn
      ? hasMonthCount
        ? ['Period', 'Entries', 'Share', 'Original', 'Current', 'Gain / Loss']
        : ['Period', 'Share', 'Original', 'Current', 'Gain / Loss']
      : hasMonthCount
        ? ['Period', 'Entries', 'Share', 'Invested']
        : ['Period', 'Share', 'Invested'];

    y = renderStyledTable(doc, `Monthly Investment History (${d.byMonth.length} months)`, y, head, monthRows, {
      headColor: [15, 118, 110],
      stripeColor: [240, 253, 250],
      totalRowIndex: monthRows.length - 1,
      numericCols: d.cvOn
        ? hasMonthCount
          ? [1, 2, 3, 4, 5]
          : [1, 2, 3, 4]
        : hasMonthCount
          ? [1, 2, 3]
          : [1, 2],
      gainCol: d.cvOn ? (hasMonthCount ? 5 : 4) : undefined,
    });
  }

  // ---------------- All Individual Investment Entries -----------------------
  if ((d.entries?.length ?? 0) > 0) {
    const entries = d.entries!;
    const eSumOrig = entries.reduce((s, e) => s + e.original, 0);
    const eSumCurr = entries.reduce((s, e) => s + e.current, 0);
    const hasNotes = entries.some(e => Boolean(e.notes && e.notes.trim()));

    const entryRows: RowInput[] = entries.map((e, i) => {
      const gain = e.current - e.original;
      const note = e.notes?.trim() ? e.notes.trim() : '-';
      if (d.cvOn) {
        return hasNotes
          ? [String(i + 1), e.name, e.type, e.period, note, fmt(e.original), fmt(e.current), fmtSignedAmount(gain, fmt)]
          : [String(i + 1), e.name, e.type, e.period, fmt(e.original), fmt(e.current), fmtSignedAmount(gain, fmt)];
      }
      return hasNotes
        ? [String(i + 1), e.name, e.type, e.period, note, fmt(e.current)]
        : [String(i + 1), e.name, e.type, e.period, fmt(e.current)];
    });

    entryRows.push(
      d.cvOn
        ? hasNotes
          ? ['', 'All Entries Total', '-', `${entries.length} records`, '-', fmt(eSumOrig), fmt(eSumCurr), fmtSignedAmount(eSumCurr - eSumOrig, fmt)]
          : ['', 'All Entries Total', '-', `${entries.length} records`, fmt(eSumOrig), fmt(eSumCurr), fmtSignedAmount(eSumCurr - eSumOrig, fmt)]
        : hasNotes
          ? ['', 'All Entries Total', '-', `${entries.length} records`, '-', fmt(eSumCurr)]
          : ['', 'All Entries Total', '-', `${entries.length} records`, fmt(eSumCurr)],
    );

    const head = d.cvOn
      ? hasNotes
        ? ['#', 'Investment', 'Category', 'Period', 'Notes', 'Original', 'Current', 'Gain / Loss']
        : ['#', 'Investment', 'Category', 'Period', 'Original', 'Current', 'Gain / Loss']
      : hasNotes
        ? ['#', 'Investment', 'Category', 'Period', 'Notes', 'Invested']
        : ['#', 'Investment', 'Category', 'Period', 'Invested'];

    y = renderStyledTable(doc, `Complete Investment Ledger (${entries.length} entries)`, y, head, entryRows, {
      headColor: [190, 24, 93],
      stripeColor: [253, 242, 248],
      totalRowIndex: entryRows.length - 1,
      numericCols: d.cvOn ? (hasNotes ? [0, 5, 6, 7] : [0, 4, 5, 6]) : hasNotes ? [0, 5] : [0, 4],
      gainCol: d.cvOn ? (hasNotes ? 7 : 6) : undefined,
      columnWidths: { 0: 9 },
    });
  }

  // ---------------- Emergency Fund Section (if present) ---------------------
  if (d.emergencyFund && d.emergencyFund.entries.length > 0) {
    const ef = d.emergencyFund;
    const hasNotes = ef.entries.some(e => Boolean(e.notes && e.notes.trim()));
    const efRows: RowInput[] = ef.entries.map((e, i) => {
      const gain = e.current - e.original;
      const note = e.notes?.trim() ? e.notes.trim() : '-';
      if (d.cvOn) {
        return hasNotes
          ? [String(i + 1), e.name, e.period, note, fmt(e.original), fmt(e.current), fmtSignedAmount(gain, fmt)]
          : [String(i + 1), e.name, e.period, fmt(e.original), fmt(e.current), fmtSignedAmount(gain, fmt)];
      }
      return hasNotes ? [String(i + 1), e.name, e.period, note, fmt(e.current)] : [String(i + 1), e.name, e.period, fmt(e.current)];
    });
    efRows.push(
      d.cvOn
        ? hasNotes
          ? ['', 'Emergency Fund Total', `${ef.entries.length} records`, '-', fmt(ef.originalTotal), fmt(ef.total), fmtSignedAmount(ef.total - ef.originalTotal, fmt)]
          : ['', 'Emergency Fund Total', `${ef.entries.length} records`, fmt(ef.originalTotal), fmt(ef.total), fmtSignedAmount(ef.total - ef.originalTotal, fmt)]
        : hasNotes
          ? ['', 'Emergency Fund Total', `${ef.entries.length} records`, '-', fmt(ef.total)]
          : ['', 'Emergency Fund Total', `${ef.entries.length} records`, fmt(ef.total)],
    );
    efRows.push(
      d.cvOn
        ? hasNotes
          ? ['', 'Combined Total (Investments + EF)', '-', '-', fmt(d.originalTotal + ef.originalTotal), fmt(d.total + ef.total), fmtSignedAmount((d.total + ef.total) - (d.originalTotal + ef.originalTotal), fmt)]
          : ['', 'Combined Total (Investments + EF)', '-', fmt(d.originalTotal + ef.originalTotal), fmt(d.total + ef.total), fmtSignedAmount((d.total + ef.total) - (d.originalTotal + ef.originalTotal), fmt)]
        : hasNotes
          ? ['', 'Combined Total (Investments + EF)', '-', '-', fmt(d.total + ef.total)]
          : ['', 'Combined Total (Investments + EF)', '-', fmt(d.total + ef.total)],
    );

    const head = d.cvOn
      ? hasNotes
        ? ['#', 'Entry', 'Period', 'Notes', 'Original', 'Current', 'Gain / Loss']
        : ['#', 'Entry', 'Period', 'Original', 'Current', 'Gain / Loss']
      : hasNotes
        ? ['#', 'Entry', 'Period', 'Notes', 'Saved']
        : ['#', 'Entry', 'Period', 'Saved'];

    renderStyledTable(doc, `Emergency Fund (${ef.entries.length} entries)`, y, head, efRows, {
      headColor: [5, 150, 105],
      stripeColor: [236, 253, 245],
      totalRowIndex: efRows.length - 1,
      numericCols: d.cvOn ? (hasNotes ? [0, 4, 5, 6] : [0, 3, 4, 5]) : hasNotes ? [0, 4] : [0, 3],
      gainCol: d.cvOn ? (hasNotes ? 6 : 5) : undefined,
      columnWidths: { 0: 9 },
    });
  }

  addFooters(doc, generated);
  doc.save(`portfolio-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
