// Rich, colorful Portfolio PDF report: gradient cover band, stat cards,
// donut charts, bar & trend charts and a styled past-months table.
// Charts are drawn to canvases (2x scale) and placed into a jsPDF A4 doc.
// Layout is compact: 1–2 pages max, small charts, JPEG compression.

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const PALETTE = ['#6366f1', '#a855f7', '#ec4899', '#f97316', '#f59e0b', '#10b981', '#14b8a6', '#3b82f6', '#8b5cf6', '#ef4444'];

export interface PortfolioReportData {
  periodLabel: string;
  cvOn: boolean;
  total: number;
  originalTotal: number;
  topTypeName: string;
  holdingsCount: number;
  pieByType: { name: string; value: number }[];
  pieByName: { name: string; value: number }[];
  lineData: { label: string; Invested: number }[];
  byMonth: { label: string; total: number; orig: number }[];
  formatAmount: (n: number) => string;
  symbol: string;
  entries?: { name: string; type: string; period: string; original: number; current: number }[];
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
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hgrad(stops: Array<[number, string]>, x = 0, y = 0, w = 1, h = 0) {
  const g = mkCanvas(1, 1).ctx.createLinearGradient(x, y, x + w, y + h);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}

function compact(n: number, symbol: string) {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e6) return `${sign}${symbol}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}${symbol}${(abs / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return `${sign}${symbol}${Math.round(abs)}`;
}

function fmtDate(d: Date) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- chart pieces -----------------------------------------------------

function headerBand(periodLabel: string, generated: string) {
  const W = 760, H = 100;
  const { c, ctx } = mkCanvas(W, H);
  ctx.fillStyle = hgrad([[0, '#4f46e5'], [0.5, '#9333ea'], [1, '#db2777']], 0, 0, W, H);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath(); ctx.arc(W - 50, 20, 50, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 13px "DM Sans", sans-serif';
  ctx.fillText('BUDDY WITH MONEY', 32, 26);
  ctx.font = '700 30px "DM Sans", sans-serif';
  ctx.fillText('Portfolio Report', 32, 58);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '400 13px "DM Sans", sans-serif';
  ctx.fillText(`${periodLabel}  ·  Generated ${generated}`, 32, 82);
  return { c, mmW: 210, mmH: (H / W) * 210 };
}

function totalCard(total: number, originalTotal: number, cvOn: boolean, label: string, fmt: (n: number) => string) {
  const W = 760, H = 92;
  const { c, ctx } = mkCanvas(W, H);
  rr(ctx, 6, 6, W - 12, H - 12, 20);
  ctx.fillStyle = hgrad([[0, '#eef2ff'], [1, '#fdf4ff']], 6, 6, W - 12, H - 12);
  ctx.fill();
  ctx.strokeStyle = '#e0e7ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px "DM Sans", sans-serif';
  ctx.fillText(label.toUpperCase(), 28, 32);
  const g = ctx.createLinearGradient(28, 0, 560, 0);
  g.addColorStop(0, '#4f46e5');
  g.addColorStop(1, '#db2777');
  ctx.fillStyle = g;
  ctx.font = '800 36px "DM Sans", sans-serif';
  ctx.fillText(fmt(total), 28, 70);
  if (cvOn) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 13px "DM Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Original invested  ${fmt(originalTotal)}`, W - 28, 70);
    ctx.textAlign = 'left';
  }
  return { c, mmW: 178, mmH: (H / W) * 178 };
}

function statCard(value: string, label: string, tint: [string, string], accent: string) {
  const W = 240, H = 84;
  const { c, ctx } = mkCanvas(W, H);
  rr(ctx, 4, 4, W - 8, H - 8, 16);
  ctx.fillStyle = hgrad([[0, tint[0]], [1, tint[1]]], 4, 4, W - 8, H - 8);
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.font = '600 11px "DM Sans", sans-serif';
  const lab = label.length > 22 ? label.slice(0, 21) + '…' : label;
  ctx.fillText(lab.toUpperCase(), 16, 25);
  ctx.fillStyle = accent;
  ctx.font = '800 22px "DM Sans", sans-serif';
  ctx.fillText(value, 16, 58);
  return { c, mmW: 55, mmH: (H / W) * 55 };
}

function pieChart(data: { name: string; value: number }[], size: number, mmSize: number, centerLabel?: string) {
  const { c, ctx } = mkCanvas(size, size);
  const cx = size / 2, cy = size / 2;
  const outer = size / 2 - 4, inner = outer * 0.55;
  const sum = data.reduce((s, d) => s + d.value, 0);
  let start = -Math.PI / 2;
  data.forEach((d, i) => {
    const angle = sum > 0 ? (d.value / sum) * Math.PI * 2 : (Math.PI * 2) / Math.max(data.length, 1);
    const end = start + angle;
    ctx.beginPath();
    ctx.fillStyle = PALETTE[i % PALETTE.length];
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
    ctx.fillStyle = '#334155';
    ctx.font = `700 ${Math.round(size * 0.09)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(centerLabel, cx, cy + size * 0.01);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 ${Math.round(size * 0.05)}px "DM Sans", sans-serif`;
    ctx.fillText('total', cx, cy + size * 0.09);
    ctx.textAlign = 'left';
  }
  return { c, mmW: mmSize, mmH: mmSize };
}

function barChart(data: { name: string; value: number }[], symbol: string) {
  const W = 740, H = 190;
  const { c, ctx } = mkCanvas(W, H);
  const pad = { l: 58, r: 14, t: 18, b: 30 };
  const max = Math.max(...data.map(d => d.value), 1);
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 10px "DM Sans", sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 3; i++) {
    const v = (max / 3) * i;
    const y = pad.t + plotH - (v / max) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(W - pad.r, y);
    ctx.stroke();
    ctx.fillText(compact(v, symbol), pad.l - 6, y + 3);
  }
  ctx.textAlign = 'center';
  const n = data.length;
  const slot = plotW / n;
  const barW = Math.min(slot * 0.6, 56);
  data.forEach((d, i) => {
    const x = pad.l + slot * i + (slot - barW) / 2;
    const bh = (d.value / max) * plotH;
    const y = pad.t + plotH - bh;
    const g = ctx.createLinearGradient(0, y, 0, pad.t + plotH);
    const col = PALETTE[i % PALETTE.length];
    g.addColorStop(0, col);
    g.addColorStop(1, col + '55');
    rr(ctx, x, y, barW, bh, 5);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.font = '400 10px "DM Sans", sans-serif';
    const nm = d.name.length > 9 ? d.name.slice(0, 8) + '…' : d.name;
    ctx.fillText(nm, x + barW / 2, H - 10);
    if (bh > 16) {
      ctx.fillStyle = '#334155';
      ctx.fillText(compact(d.value, symbol), x + barW / 2, y - 5);
    }
  });
  ctx.textAlign = 'left';
  return { c, mmW: 178, mmH: (H / W) * 178 };
}

function lineChart(data: { label: string; Invested: number }[], symbol: string) {
  const W = 740, H = 180;
  const { c, ctx } = mkCanvas(W, H);
  const pad = { l: 58, r: 16, t: 16, b: 30 };
  const vals = data.map(d => d.Invested);
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals, 0);
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const px = (i: number) => pad.l + (i / Math.max(data.length - 1, 1)) * plotW;
  const py = (v: number) => pad.t + plotH - ((v - min) / (max - min || 1)) * plotH;
  ctx.strokeStyle = '#e2e8f0';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 10px "DM Sans", sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 3; i++) {
    const v = min + ((max - min) / 3) * i;
    const y = py(v);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(W - pad.r, y);
    ctx.stroke();
    ctx.fillText(compact(v, symbol), pad.l - 6, y + 3);
  }
  const g = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
  g.addColorStop(0, 'rgba(99,102,241,0.35)');
  g.addColorStop(1, 'rgba(99,102,241,0)');
  ctx.beginPath();
  ctx.moveTo(px(0), py(vals[0]));
  vals.forEach((v, i) => ctx.lineTo(px(i), py(v)));
  ctx.lineTo(px(vals.length - 1), pad.t + plotH);
  ctx.lineTo(px(0), pad.t + plotH);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px(0), py(vals[0]));
  vals.forEach((v, i) => ctx.lineTo(px(i), py(v)));
  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.textAlign = 'center';
  const step = Math.ceil(data.length / 8);
  data.forEach((d, i) => {
    ctx.beginPath();
    ctx.arc(px(i), py(vals[i]), 3, 0, Math.PI * 2);
    ctx.fillStyle = '#6366f1';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (i % step === 0 || i === data.length - 1) {
      ctx.fillStyle = '#64748b';
      ctx.font = '400 9px "DM Sans", sans-serif';
      ctx.fillText(d.label, px(i), H - 10);
    }
  });
  ctx.textAlign = 'left';
  return { c, mmW: 178, mmH: (H / W) * 178 };
}

// ---------- doc composition --------------------------------------------------

function sectionTitle(doc: jsPDF, text: string, y: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(49, 46, 129);
  doc.text(text, 16, y);
  doc.setDrawColor(224, 231, 255);
  doc.setLineWidth(0.8);
  doc.line(16, y + 2, 194, y + 2);
  return y + 7;
}

function footer(doc: jsPDF, page: number, generated: string) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Buddy with Money · Portfolio Report · ${generated}`, 16, 291);
  doc.text(`Page ${page}`, 194, 291, { align: 'right' });
}

function pieWithLegend(
  doc: jsPDF, data: { name: string; value: number }[], y: number,
  opts: { mmSize: number; centerLabel?: string; legendOffset: number; showValue: boolean; colorShift?: number; fmt?: (n: number) => string },
) {
  const { mmSize, centerLabel, legendOffset, showValue, colorShift = 0, fmt } = opts;
  const pie = pieChart(data, 280, mmSize, centerLabel);
  doc.addImage(pie.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, pie.mmW, pie.mmH);
  let ly = y + 4;
  const sum = data.reduce((s, x) => s + x.value, 0);
  const maxRows = Math.floor((mmSize - 2) / 5);
  data.slice(0, maxRows).forEach((row, i) => {
    doc.setFillColor(PALETTE[(i + colorShift) % PALETTE.length]);
    doc.roundedRect(16 + legendOffset, ly - 2.5, 3.2, 3.2, 1, 1, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const pct = sum > 0 ? ((row.value / sum) * 100).toFixed(1) : '0';
    const nm = row.name.length > 16 ? row.name.slice(0, 15) + '…' : row.name;
    doc.text(showValue ? `${nm} — ${fmt ? fmt(row.value) : row.value}` : `${nm} (${pct}%)`, 16 + legendOffset + 5.5, ly);
    ly += 5;
  });
  return y + mmSize;
}

export async function exportPortfolioReport(d: PortfolioReportData) {
  const generated = fmtDate(new Date());
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const fmt = d.formatAmount;
  const label = d.cvOn ? 'Total Invested · Current Value' : 'Total Invested';

  // ---- Page 1: cover band, total, stats, allocation, bar chart ----
  const band = headerBand(d.periodLabel, generated);
  doc.addImage(band.c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, band.mmW, band.mmH);

  let y = band.mmH + 5;
  const card = totalCard(d.total, d.originalTotal, d.cvOn, label, fmt);
  doc.addImage(card.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, card.mmW, card.mmH);
  y += card.mmH + 4;

  const top = d.pieByType[0];
  const statW = 55, gap = (178 - 3 * statW) / 2;
  const s1 = statCard(fmt(d.originalTotal), 'Original invested', ['#ecfdf5', '#d1fae5'], '#059669');
  const s2 = statCard(top ? compact(top.value, d.symbol) : '—', `Top · ${top ? top.name : 'None'}`, ['#fffbeb', '#fef3c7'], '#d97706');
  const s3 = statCard(String(d.holdingsCount), 'Holdings', ['#eef2ff', '#e0e7ff'], '#4f46e5');
  [s1, s2, s3].forEach((s, i) => {
    doc.addImage(s.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16 + i * (statW + gap), y, s.mmW, s.mmH);
  });
  y += s1.mmH + 6;

  if (d.pieByType.length > 0) {
    y = sectionTitle(doc, 'Allocation by Type', y);
    y = pieWithLegend(doc, d.pieByType, y, {
      mmSize: 44, centerLabel: compact(d.total, d.symbol), legendOffset: 50,
      showValue: true, fmt,
    });
    y += 6;
  }

  if (d.pieByType.length > 0) {
    y = sectionTitle(doc, 'Invested by Type', y);
    const bars = barChart(d.pieByType, d.symbol);
    doc.addImage(bars.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, bars.mmW, bars.mmH);
    y += bars.mmH;
  }
  footer(doc, 1, generated);

  // Use the rest of the first page for holdings and trend, not a half-empty page.
  y += 7;
  if (d.pieByName.length) {
    y = sectionTitle(doc, 'Holdings Allocation', y);
    y = pieWithLegend(doc, d.pieByName, y, { mmSize: 32, legendOffset: 42, showValue: true, fmt });
    y += 5;
  }
  if (d.lineData.length > 1) {
    y = sectionTitle(doc, 'Monthly Invested Trend', y);
    const line = lineChart(d.lineData, d.symbol);
    doc.addImage(line.c.toDataURL('image/jpeg', 0.92), 'JPEG', 16, y, line.mmW, 34);
  }
  if ((d.entries?.length ?? 0) > 0 || d.byMonth.length > 0) {
    doc.addPage();
    sectionTitle(doc, 'Investment Details & Monthly History', 18);
    const detailRows = d.entries?.map(e => [e.name, e.type, e.period, fmt(e.original), ...(d.cvOn ? [fmt(e.current)] : [])])
      ?? d.pieByName.map(e => [e.name, fmt(e.value)]);
    const monthRows = [...d.byMonth].reverse().map(m => [m.label, fmt(m.total), ...(d.cvOn ? [fmt(m.orig)] : [])]);
    const fittedTable = (head: string[], body: string[][], left: number, width: number) => {
      // Fit every row into the available page height rather than silently dropping history.
      const rowHeight = 238 / Math.max(body.length + 1, 1);
      const fontSize = Math.min(9, rowHeight / 0.65);
      const padding = Math.max(0, (rowHeight - fontSize * 0.405) / 2);
      autoTable(doc, {
        startY: 30, head: [head], body, tableWidth: width,
        theme: 'grid',
        styles: { font: 'helvetica', fontSize, cellPadding: padding, minCellHeight: rowHeight, overflow: 'ellipsize', textColor: [51,65,85], lineWidth: 0.1 },
        headStyles: { fillColor: [79,70,229], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248,250,252] },
        margin: { left, right: 210 - left - width, bottom: 20 },
        rowPageBreak: 'avoid',
      });
    };
    fittedTable(d.entries ? ['Investment', 'Type', 'Period', 'Original', ...(d.cvOn ? ['Current'] : [])] : ['Holding', 'Value'], detailRows, 12, 113);
    const grand = d.byMonth.reduce((sum, m) => sum + m.total, 0);
    const grandOrig = d.byMonth.reduce((sum, m) => sum + m.orig, 0);
    fittedTable(['Period', d.cvOn ? 'Current' : 'Invested', ...(d.cvOn ? ['Original'] : [])],
      [...monthRows, ['Total', fmt(grand), ...(d.cvOn ? [fmt(grandOrig)] : [])]], 129, 69);
    footer(doc, 2, generated);
  }
  doc.save(`portfolio-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
