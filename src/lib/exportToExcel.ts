import XLSXStyled from 'xlsx-js-style';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SalaryBudget, IncomingRow, OutgoingRow, Transaction } from '@/hooks/useBudgetData';

export interface LedgerExport {
  ledger: string;          // actual ledger name as shown in app (e.g. "Bank Accounts", "EMIs", "Friends")
  side: 'in' | 'out';
  entries: any[];
  isEmi?: boolean;
}

export interface ExportTotals {
  totalIncoming: number;
  totalOutgoing: number;
  totalPlanned: number;
  totalActual: number;
}

const fmt = (n: number) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3, minimumFractionDigits: 0 });

// ---------- Styling helpers ----------
const border = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

const TITLE = (text: string) => ({
  v: text, t: 's',
  s: { font: { bold: true, sz: 18, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '3B82F6' } }, alignment: { horizontal: 'left', vertical: 'center' } },
});

const SECTION = (text: string, color = '6366F1') => ({
  v: text, t: 's',
  s: { font: { bold: true, sz: 13, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: color } }, alignment: { horizontal: 'left', vertical: 'center' }, border },
});

const HEAD = (text: string, color = '1E40AF') => ({
  v: text, t: 's',
  s: { font: { bold: true, sz: 11, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: color } }, alignment: { horizontal: 'center', vertical: 'center' }, border },
});

const ROW = (v: any, opts: { bold?: boolean; align?: string; bg?: string; num?: boolean } = {}) => {
  const cell: any = {
    v: v ?? '',
    t: opts.num ? 'n' : 's',
    s: {
      font: { sz: 11, bold: !!opts.bold, color: { rgb: '0F172A' } },
      alignment: { horizontal: opts.align || (opts.num ? 'right' : 'left'), vertical: 'center', wrapText: true },
      border,
    },
  };
  if (opts.bg) cell.s.fill = { fgColor: { rgb: opts.bg } };
  if (opts.num) cell.z = '#,##0.000;[Red](#,##0.000);-';
  return cell;
};

const TOTAL = (v: any, opts: { num?: boolean; bg?: string } = {}) => ROW(v, { bold: true, num: opts.num, bg: opts.bg || 'DBEAFE', align: opts.num ? 'right' : 'left' });

// ---------- Excel ----------
export function exportAllToExcel(
  budget: SalaryBudget[],
  incoming: IncomingRow[],
  outgoing: OutgoingRow[],
  transactions: Transaction[],
  actualMap: Record<string, number>,
  ledgers: LedgerExport[] = [],
  totals?: ExportTotals,
) {
  const wb = XLSXStyled.utils.book_new();

  const totalPlanned = totals?.totalPlanned ?? budget.reduce((s, r) => s + Number(r.planned), 0);
  const totalActual = totals?.totalActual ?? Object.values(actualMap).reduce((s, v) => s + v, 0);
  const totalIncoming = totals?.totalIncoming ?? incoming.reduce((s, r) => s + Number(r.amount), 0);
  const totalOutgoing = totals?.totalOutgoing ?? outgoing.reduce((s, r) => s + Number(r.amount), 0);

  const rows: any[][] = [];
  const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
  const rowHeights: Record<number, number> = {};

  const pushTitle = (title: string) => {
    const r = rows.length;
    rows.push([TITLE(title), {}, {}, {}, {}, {}, {}]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 6 } });
    rowHeights[r] = 32;
  };
  const pushSection = (title: string, color?: string) => {
    rows.push([]); // spacer
    const r = rows.length;
    rows.push([SECTION(title, color), {}, {}, {}, {}, {}, {}]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 6 } });
    rowHeights[r] = 24;
  };

  // ---- Title ----
  pushTitle('Buddy with Money — Financial Report');
  rows.push([ROW(`Generated: ${new Date().toLocaleString()}`, { align: 'left', bg: 'F1F5F9' })]);
  merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: 6 } });

  // ---- Summary ----
  pushSection('SUMMARY', '6366F1');
  rows.push([HEAD('Metric'), HEAD('Value'), {}, HEAD('Metric'), HEAD('Value'), {}, {}]);
  rows.push([ROW('Total Income'), ROW(totalIncoming, { num: true, bg: 'DCFCE7' }), {}, ROW('Total Budget'), ROW(totalPlanned, { num: true, bg: 'EDE9FE' }), {}, {}]);
  rows.push([ROW('Total Outgoing'), ROW(totalOutgoing, { num: true, bg: 'FEE2E2' }), {}, ROW('Total Spent'), ROW(totalActual, { num: true, bg: 'FED7AA' }), {}, {}]);
  rows.push([ROW('Remaining'), ROW(totalIncoming - totalOutgoing, { num: true, bg: 'DBEAFE' }), {}, ROW('Budget Left'), ROW(totalPlanned - totalActual, { num: true, bg: 'CCFBF1' }), {}, {}]);

  // ---- Budget ----
  pushSection('BUDGET', '8B5CF6');
  rows.push([HEAD('Source', '8B5CF6'), HEAD('Planned', '8B5CF6'), HEAD('Actual', '8B5CF6'), HEAD('Variance', '8B5CF6'), {}, {}, {}]);
  budget.forEach(r => {
    const actual = actualMap[r.source] || 0;
    const variance = Number(r.planned) - actual;
    rows.push([ROW(r.source), ROW(Number(r.planned), { num: true }), ROW(actual, { num: true }), ROW(variance, { num: true, bg: variance < 0 ? 'FEE2E2' : 'DCFCE7' })]);
  });
  rows.push([TOTAL('TOTAL'), TOTAL(totalPlanned, { num: true }), TOTAL(totalActual, { num: true }), TOTAL(totalPlanned - totalActual, { num: true })]);

  // ---- Incoming ----
  pushSection('INCOMING', '10B981');
  rows.push([HEAD('Source', '10B981'), HEAD('Amount', '10B981'), {}, {}, {}, {}, {}]);
  incoming.forEach(r => rows.push([ROW(r.source), ROW(Number(r.amount), { num: true })]));
  rows.push([TOTAL('TOTAL INCOMING (matches dashboard)', { bg: 'A7F3D0' }), TOTAL(totalIncoming, { num: true, bg: 'A7F3D0' })]);

  // ---- Outgoing ----
  pushSection('OUTGOING', 'F43F5E');
  rows.push([HEAD('Category', 'F43F5E'), HEAD('Amount', 'F43F5E'), {}, {}, {}, {}, {}]);
  outgoing.forEach(r => rows.push([ROW(r.category), ROW(Number(r.amount), { num: true })]));
  rows.push([TOTAL('TOTAL OUTGOING (matches dashboard)', { bg: 'FECACA' }), TOTAL(totalOutgoing, { num: true, bg: 'FECACA' })]);

  // ---- Transactions ----
  pushSection('TRANSACTIONS', 'F59E0B');
  rows.push([HEAD('Date', 'F59E0B'), HEAD('Category', 'F59E0B'), HEAD('Amount', 'F59E0B'), HEAD('Method', 'F59E0B'), HEAD('Deduct From', 'F59E0B'), HEAD('To Be Paid', 'F59E0B'), HEAD('Notes', 'F59E0B')]);
  transactions.forEach(t => rows.push([
    ROW(t.date), ROW(t.category_name), ROW(Number(t.amount), { num: true }),
    ROW(t.payment_method), ROW(t.deduct_from_name || ''), ROW(t.to_be_paid_name || ''), ROW(t.notes || ''),
  ]));

  // ---- Ledgers ----
  ledgers.filter(l => l.entries.length).forEach(l => {
    const color = l.side === 'in' ? '14B8A6' : 'EC4899';
    pushSection(`${l.side === 'in' ? 'INCOMING' : 'OUTGOING'} LEDGER — ${l.ledger}${l.isEmi ? ' (Recurring)' : ''}`, color);
    rows.push([HEAD('Date', color), HEAD('Person / Item', color), HEAD('Amount', color), HEAD('Notes', color), HEAD('Settled', color), {}, {}]);
    l.entries.forEach(e => rows.push([
      ROW(e.date), ROW(e.person_name), ROW(Number(e.amount), { num: true }),
      ROW(e.notes || ''), ROW(e.is_settled ? 'Yes' : 'No'),
    ]));
    const open = l.entries.reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);
    rows.push([TOTAL(`TOTAL — ${l.ledger}`), {}, TOTAL(open, { num: true }), {}, {}]);
  });

  // Build sheet
  const sheet = XLSXStyled.utils.aoa_to_sheet(rows);
  sheet['!merges'] = merges;
  sheet['!cols'] = [{ wch: 30 }, { wch: 22 }, { wch: 16 }, { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 28 }];
  sheet['!rows'] = Object.entries(rowHeights).map(([r, hpt]) => ({ hpt })) as any;
  // Apply !rows by index
  const rowsArr: any[] = [];
  Object.entries(rowHeights).forEach(([r, hpt]) => { rowsArr[Number(r)] = { hpt }; });
  sheet['!rows'] = rowsArr;

  XLSXStyled.utils.book_append_sheet(wb, sheet, 'Report');
  XLSXStyled.writeFile(wb, `BWM_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
}

// ---------- PDF ----------
export function exportAllToPDF(
  budget: SalaryBudget[],
  incoming: IncomingRow[],
  outgoing: OutgoingRow[],
  transactions: Transaction[],
  actualMap: Record<string, number>,
  ledgers: LedgerExport[] = [],
  totals?: ExportTotals,
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const totalPlanned = totals?.totalPlanned ?? budget.reduce((s, r) => s + Number(r.planned), 0);
  const totalActual = totals?.totalActual ?? Object.values(actualMap).reduce((s, v) => s + v, 0);
  const totalIncoming = totals?.totalIncoming ?? incoming.reduce((s, r) => s + Number(r.amount), 0);
  const totalOutgoing = totals?.totalOutgoing ?? outgoing.reduce((s, r) => s + Number(r.amount), 0);

  doc.setFillColor(59, 130, 246);
  doc.rect(0, 0, pageWidth, 60, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold').setFontSize(20);
  doc.text('Buddy with Money', 32, 32);
  doc.setFontSize(11).setFont('helvetica', 'normal');
  doc.text('Financial Report', 32, 50);
  doc.setFontSize(9);
  doc.text(`Generated ${new Date().toLocaleString()}`, pageWidth - 32, 50, { align: 'right' });

  const cardY = 80;
  const cardW = (pageWidth - 64 - 16) / 3;
  const cards = [
    { label: 'Total Income', value: totalIncoming, color: [16, 185, 129] },
    { label: 'Total Outgoing', value: totalOutgoing, color: [244, 63, 94] },
    { label: 'Remaining', value: totalIncoming - totalOutgoing, color: [99, 102, 241] },
    { label: 'Total Budget', value: totalPlanned, color: [139, 92, 246] },
    { label: 'Total Spent', value: totalActual, color: [251, 146, 60] },
    { label: 'Budget Left', value: totalPlanned - totalActual, color: [14, 165, 233] },
  ];
  cards.forEach((c, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 32 + col * (cardW + 8);
    const y = cardY + row * 60;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, 52, 6, 6, 'FD');
    doc.setFillColor(c.color[0], c.color[1], c.color[2]);
    doc.roundedRect(x, y, 4, 52, 2, 2, 'F');
    doc.setTextColor(100, 116, 139).setFont('helvetica', 'normal').setFontSize(8);
    doc.text(c.label.toUpperCase(), x + 12, y + 18);
    doc.setTextColor(15, 23, 42).setFont('helvetica', 'bold').setFontSize(13);
    doc.text(fmt(c.value), x + 12, y + 38);
  });

  let cursorY = cardY + 60 * 2 + 16;

  const table = (title: string, head: string[], body: any[][], totalRow?: any[], headColor: [number, number, number] = [59, 130, 246]) => {
    if (cursorY > 720) { doc.addPage(); cursorY = 40; }
    doc.setTextColor(headColor[0], headColor[1], headColor[2]).setFont('helvetica', 'bold').setFontSize(13);
    doc.text(title, 32, cursorY);
    cursorY += 6;
    autoTable(doc, {
      head: [head],
      body: totalRow ? [...body, totalRow] : body,
      startY: cursorY,
      margin: { left: 32, right: 32 },
      styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240], lineWidth: 0.5 },
      headStyles: { fillColor: headColor, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: (data) => {
        if (totalRow && data.row.index === body.length && data.section === 'body') {
          data.cell.styles.fillColor = [239, 246, 255];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [30, 64, 175];
        }
      },
    });
    cursorY = (doc as any).lastAutoTable.finalY + 18;
  };

  table('Budget', ['Source', 'Planned', 'Actual', 'Variance'],
    budget.map(r => [r.source, fmt(Number(r.planned)), fmt(actualMap[r.source] || 0), fmt(Number(r.planned) - (actualMap[r.source] || 0))]),
    ['TOTAL', fmt(totalPlanned), fmt(totalActual), fmt(totalPlanned - totalActual)],
    [139, 92, 246]);

  table('Incoming', ['Source', 'Amount'],
    incoming.map(r => [r.source, fmt(Number(r.amount))]),
    ['TOTAL INCOMING (dashboard)', fmt(totalIncoming)],
    [16, 185, 129]);

  table('Outgoing', ['Category', 'Amount'],
    outgoing.map(r => [r.category, fmt(Number(r.amount))]),
    ['TOTAL OUTGOING (dashboard)', fmt(totalOutgoing)],
    [244, 63, 94]);

  table('Transactions', ['Date', 'Category', 'Amount', 'Method', 'Deduct From', 'To Be Paid', 'Notes'],
    transactions.map(t => [t.date, t.category_name, fmt(Number(t.amount)), t.payment_method, t.deduct_from_name || '-', t.to_be_paid_name || '-', t.notes || '']),
    undefined,
    [245, 158, 11]);

  ledgers.filter(l => l.entries.length).forEach(l => {
    const open = l.entries.reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);
    const heading = `${l.side === 'in' ? 'Incoming' : 'Outgoing'} Ledger — ${l.ledger}${l.isEmi ? ' (Recurring)' : ''}`;
    const color: [number, number, number] = l.side === 'in' ? [20, 184, 166] : [236, 72, 153];
    table(heading,
      ['Date', 'Person / Item', 'Amount', 'Notes', 'Settled'],
      l.entries.map(e => [e.date, e.person_name, fmt(Number(e.amount)), e.notes || '', e.is_settled ? 'Yes' : 'No']),
      [`TOTAL — ${l.ledger}`, '', fmt(open), '', ''],
      color);
  });

  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setTextColor(148, 163, 184).setFontSize(8).setFont('helvetica', 'normal');
    doc.text('Made by Abhishek Dhatarwal for Buddies', pageWidth / 2, doc.internal.pageSize.getHeight() - 16, { align: 'center' });
    doc.text(`Page ${i} / ${pageCount}`, pageWidth - 32, doc.internal.pageSize.getHeight() - 16, { align: 'right' });
  }

  doc.save(`BWM_Report_${new Date().toISOString().split('T')[0]}.pdf`);
}
