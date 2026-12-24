import XLSXStyled from 'xlsx-js-style';
import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { SalaryBudget, IncomingRow, OutgoingRow, Transaction } from '@/hooks/useBudgetData';
import { pdfSafeText } from '@/lib/portfolioReport';

export interface LedgerEntryExport {
  date: string;
  person_name: string;
  amount: number | string;
  notes?: string | null;
  is_settled?: boolean;
}

export interface LedgerExport {
  ledger: string;
  side: 'in' | 'out';
  entries: LedgerEntryExport[];
  isEmi?: boolean;
}

export interface InvestmentCategoryExport {
  type: string;
  total: number;
  original: number;
}

export interface NetWorthExportSummary {
  assets: number;
  liabilities: number;
  net: number;
}

export interface ExportTotals {
  totalIncoming: number;
  totalOutgoing: number;
  totalPlanned: number;
  totalActual: number;
  totalInvestments?: number;
  netWorth?: NetWorthExportSummary;
  investmentCategories?: InvestmentCategoryExport[];
  formatAmount?: (n: number) => string;
}

const defaultFmt = (n: number) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 3, minimumFractionDigits: 0 });

// ---------- Styling helpers ----------
const border = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

const TITLE = (text: string) => ({
  v: text,
  t: 's',
  s: {
    font: { bold: true, sz: 18, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '065F46' } },
    alignment: { horizontal: 'left', vertical: 'center' },
  },
});

const SECTION = (text: string, color = '065F46') => ({
  v: text,
  t: 's',
  s: {
    font: { bold: true, sz: 13, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: color } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border,
  },
});

const HEAD = (text: string, color = '065F46') => ({
  v: text,
  t: 's',
  s: {
    font: { bold: true, sz: 11, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: color } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border,
  },
});

type ExcelCellValue = string | number | boolean | Date;
type ExcelCell = Record<string, unknown>;

const ROW = (v: ExcelCellValue, opts: { bold?: boolean; align?: string; bg?: string; num?: boolean } = {}): ExcelCell => {
  const style: Record<string, unknown> = {
    font: { sz: 11, bold: !!opts.bold, color: { rgb: '0F172A' } },
    alignment: { horizontal: opts.align || (opts.num ? 'right' : 'left'), vertical: 'center', wrapText: true },
    border,
  };
  if (opts.bg) style.fill = { fgColor: { rgb: opts.bg } };
  const cell: ExcelCell = { v: v ?? '', t: opts.num ? 'n' : 's', s: style };
  if (opts.num) cell.z = '#,##0.000;[Red](#,##0.000);-';
  return cell;
};

const TOTAL = (v: ExcelCellValue, opts: { num?: boolean; bg?: string } = {}) =>
  ROW(v, { bold: true, num: opts.num, bg: opts.bg || 'D1FAE5', align: opts.num ? 'right' : 'left' });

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

  const rows: ExcelCell[][] = [];
  const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
  const rowHeights: Record<number, number> = {};

  const pushTitle = (title: string) => {
    const r = rows.length;
    rows.push([TITLE(title), {}, {}, {}, {}, {}, {}]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 6 } });
    rowHeights[r] = 32;
  };
  const pushSection = (title: string, color?: string) => {
    rows.push([]);
    const r = rows.length;
    rows.push([SECTION(title, color), {}, {}, {}, {}, {}, {}]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 6 } });
    rowHeights[r] = 24;
  };

  pushTitle('Ledgrly — Financial Report');
  rows.push([ROW(`Generated: ${new Date().toLocaleString()}`, { align: 'left', bg: 'F8FAFC' })]);
  merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: 6 } });

  pushSection('SUMMARY', '065F46');
  rows.push([HEAD('Metric', '065F46'), HEAD('Value', '065F46'), {}, HEAD('Metric', '065F46'), HEAD('Value', '065F46'), {}, {}]);
  rows.push([ROW('Total Income'), ROW(totalIncoming, { num: true, bg: 'D1FAE5' }), {}, ROW('Total Budget'), ROW(totalPlanned, { num: true, bg: 'ECFDF5' }), {}, {}]);
  rows.push([ROW('Total Outgoing'), ROW(totalOutgoing, { num: true, bg: 'F8FAFC' }), {}, ROW('Total Spent'), ROW(totalActual, { num: true, bg: 'F8FAFC' }), {}, {}]);
  rows.push([ROW('Remaining'), ROW(totalIncoming - totalOutgoing, { num: true, bg: 'D1FAE5' }), {}, ROW('Budget Left'), ROW(totalPlanned - totalActual, { num: true, bg: 'ECFDF5' }), {}, {}]);
  if (typeof totals?.totalInvestments === 'number' || totals?.netWorth) {
    rows.push([
      ROW('Total Investments'),
      ROW(totals?.totalInvestments ?? 0, { num: true, bg: 'D1FAE5' }),
      {},
      ROW('Net Worth'),
      ROW(totals?.netWorth?.net ?? 0, { num: true, bg: 'ECFDF5' }),
      {},
      {},
    ]);
  }

  pushSection('BUDGET', '10B981');
  rows.push([HEAD('Source', '10B981'), HEAD('Planned', '10B981'), HEAD('Actual', '10B981'), HEAD('Variance', '10B981'), {}, {}, {}]);
  budget.forEach(r => {
    const actual = actualMap[r.source] || 0;
    const variance = Number(r.planned) - actual;
    rows.push([ROW(r.source), ROW(Number(r.planned), { num: true }), ROW(actual, { num: true }), ROW(variance, { num: true, bg: variance < 0 ? 'FEE2E2' : 'D1FAE5' })]);
  });
  rows.push([TOTAL('TOTAL'), TOTAL(totalPlanned, { num: true }), TOTAL(totalActual, { num: true }), TOTAL(totalPlanned - totalActual, { num: true })]);

  pushSection('INCOMING', '065F46');
  rows.push([HEAD('Source', '065F46'), HEAD('Amount', '065F46'), {}, {}, {}, {}, {}]);
  incoming.forEach(r => rows.push([ROW(r.source), ROW(Number(r.amount), { num: true })]));
  rows.push([TOTAL('TOTAL INCOMING (matches dashboard)', { bg: 'A7F3D0' }), TOTAL(totalIncoming, { num: true, bg: 'A7F3D0' })]);

  pushSection('OUTGOING', '047857');
  rows.push([HEAD('Category', '047857'), HEAD('Amount', '047857'), {}, {}, {}, {}, {}]);
  outgoing.forEach(r => rows.push([ROW(r.category), ROW(Number(r.amount), { num: true })]));
  rows.push([TOTAL('TOTAL OUTGOING (matches dashboard)', { bg: 'D1FAE5' }), TOTAL(totalOutgoing, { num: true, bg: 'D1FAE5' })]);

  if (totals?.investmentCategories && totals.investmentCategories.length > 0) {
    pushSection('INVESTMENTS', '065F46');
    rows.push([HEAD('Category', '065F46'), HEAD('Original', '065F46'), HEAD('Current', '065F46'), {}, {}, {}, {}]);
    totals.investmentCategories.forEach(c =>
      rows.push([ROW(c.type), ROW(c.original, { num: true }), ROW(c.total, { num: true })]),
    );
    const invOrigSum = totals.investmentCategories.reduce((s, c) => s + c.original, 0);
    const invCurrSum = totals.investmentCategories.reduce((s, c) => s + c.total, 0);
    rows.push([TOTAL('TOTAL INVESTMENTS'), TOTAL(invOrigSum, { num: true }), TOTAL(invCurrSum, { num: true })]);
  }

  if (totals?.netWorth) {
    pushSection('NET WORTH', '10B981');
    rows.push([HEAD('Assets', '10B981'), HEAD('Liabilities', '10B981'), HEAD('Net Worth', '10B981'), {}, {}, {}, {}]);
    rows.push([
      ROW(totals.netWorth.assets, { num: true, bg: 'D1FAE5' }),
      ROW(totals.netWorth.liabilities, { num: true, bg: 'FEE2E2' }),
      TOTAL(totals.netWorth.net, { num: true, bg: 'D1FAE5' }),
    ]);
  }

  pushSection('TRANSACTIONS', '10B981');
  rows.push([HEAD('Date', '10B981'), HEAD('Category', '10B981'), HEAD('Amount', '10B981'), HEAD('Method', '10B981'), HEAD('Deduct From', '10B981'), HEAD('To Be Paid', '10B981'), HEAD('Notes', '10B981')]);
  transactions.forEach(t => rows.push([
    ROW(t.date), ROW(t.category_name), ROW(Number(t.amount), { num: true }),
    ROW(t.payment_method), ROW(t.deduct_from_name || ''), ROW(t.to_be_paid_name || ''), ROW(t.notes || ''),
  ]));

  ledgers.filter(l => l.entries.length).forEach(l => {
    const color = l.side === 'in' ? '065F46' : '10B981';
    pushSection(`${l.side === 'in' ? 'INCOMING' : 'OUTGOING'} LEDGER — ${l.ledger}${l.isEmi ? ' (Recurring)' : ''}`, color);
    rows.push([HEAD('Date', color), HEAD('Person / Item', color), HEAD('Amount', color), HEAD('Notes', color), HEAD('Settled', color), {}, {}]);
    l.entries.forEach(e => rows.push([
      ROW(e.date), ROW(e.person_name), ROW(Number(e.amount), { num: true }),
      ROW(e.notes || ''), ROW(e.is_settled ? 'Yes' : 'No'),
    ]));
    const open = l.entries.reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);
    rows.push([TOTAL(`TOTAL — ${l.ledger}`), {}, TOTAL(open, { num: true }), {}, {}]);
  });

  const sheet = XLSXStyled.utils.aoa_to_sheet(rows);
  sheet['!merges'] = merges;
  sheet['!cols'] = [{ wch: 30 }, { wch: 22 }, { wch: 16 }, { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 28 }];
  const rowsArr: Array<{ hpt: number }> = [];
  Object.entries(rowHeights).forEach(([r, hpt]) => { rowsArr[Number(r)] = { hpt }; });
  sheet['!rows'] = rowsArr;

  XLSXStyled.utils.book_append_sheet(wb, sheet, 'Report');
  XLSXStyled.writeFile(wb, `Ledgrly_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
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
  const fmtRaw = totals?.formatAmount ?? defaultFmt;
  const fmt = (n: number) => pdfSafeText(fmtRaw(n));

  const totalPlanned = totals?.totalPlanned ?? budget.reduce((s, r) => s + Number(r.planned), 0);
  const totalActual = totals?.totalActual ?? Object.values(actualMap).reduce((s, v) => s + v, 0);
  const totalIncoming = totals?.totalIncoming ?? incoming.reduce((s, r) => s + Number(r.amount), 0);
  const totalOutgoing = totals?.totalOutgoing ?? outgoing.reduce((s, r) => s + Number(r.amount), 0);

  doc.setFillColor(6, 95, 70);
  doc.rect(0, 0, pageWidth, 60, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold').setFontSize(20);
  doc.text('Ledgrly', 32, 32);
  doc.setFontSize(11).setFont('helvetica', 'normal');
  doc.text('Financial Report', 32, 50);
  doc.setFontSize(9);
  doc.text(pdfSafeText(`Generated ${new Date().toLocaleString()}`), pageWidth - 32, 50, { align: 'right' });

  const cardY = 80;
  const cardW = (pageWidth - 64 - 16) / 3;
  const cards = [
    { label: 'Total Income', value: totalIncoming, color: [16, 185, 129] },
    { label: 'Total Outgoing', value: totalOutgoing, color: [6, 95, 70] },
    { label: 'Remaining', value: totalIncoming - totalOutgoing, color: [52, 211, 153] },
    { label: 'Total Budget', value: totalPlanned, color: [6, 95, 70] },
    { label: 'Total Spent', value: totalActual, color: [16, 185, 129] },
    { label: 'Budget Left', value: totalPlanned - totalActual, color: [52, 211, 153] },
    ...(typeof totals?.totalInvestments === 'number'
      ? [{ label: 'Investments', value: totals.totalInvestments, color: [6, 95, 70] }]
      : []),
    ...(totals?.netWorth
      ? [{ label: 'Net Worth', value: totals.netWorth.net, color: [16, 185, 129] }]
      : []),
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
    doc.text(pdfSafeText(c.label.toUpperCase()), x + 12, y + 18);
    doc.setTextColor(15, 23, 42).setFont('helvetica', 'bold').setFontSize(13);
    doc.text(fmt(c.value), x + 12, y + 38);
  });

  const numCardRows = Math.ceil(cards.length / 3);
  let cursorY = cardY + 60 * numCardRows + 16;

  const table = (
    title: string,
    head: string[],
    body: RowInput[],
    totalRow?: RowInput,
    headColor: [number, number, number] = [6, 95, 70],
  ) => {
    if (cursorY > 720) { doc.addPage(); cursorY = 40; }
    doc.setTextColor(headColor[0], headColor[1], headColor[2]).setFont('helvetica', 'bold').setFontSize(13);
    doc.text(pdfSafeText(title), 32, cursorY);
    cursorY += 6;
    const allRows = totalRow ? [...body, totalRow] : body;
    autoTable(doc, {
      head: [head.map(pdfSafeText)],
      body: allRows.map(r => (Array.isArray(r) ? r.map(c => (typeof c === 'string' ? pdfSafeText(c) : c)) : r)),
      startY: cursorY,
      margin: { left: 32, right: 32 },
      styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240], lineWidth: 0.5 },
      headStyles: { fillColor: headColor, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: (data) => {
        if (totalRow && data.row.index === body.length && data.section === 'body') {
          data.cell.styles.fillColor = [209, 250, 229];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [6, 95, 70];
        }
      },
    });
    const lastY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 40;
    cursorY = lastY + 18;
  };

  table('Budget', ['Source', 'Planned', 'Actual', 'Variance'],
    budget.map(r => [r.source, fmt(Number(r.planned)), fmt(actualMap[r.source] || 0), fmt(Number(r.planned) - (actualMap[r.source] || 0))]),
    ['TOTAL', fmt(totalPlanned), fmt(totalActual), fmt(totalPlanned - totalActual)],
    [6, 95, 70]);

  table('Incoming', ['Source', 'Amount'],
    incoming.map(r => [r.source, fmt(Number(r.amount))]),
    ['TOTAL INCOMING (dashboard)', fmt(totalIncoming)],
    [16, 185, 129]);

  table('Outgoing', ['Category', 'Amount'],
    outgoing.map(r => [r.category, fmt(Number(r.amount))]),
    ['TOTAL OUTGOING (dashboard)', fmt(totalOutgoing)],
    [6, 95, 70]);

  if (totals?.investmentCategories && totals.investmentCategories.length > 0) {
    const invOrig = totals.investmentCategories.reduce((s, c) => s + c.original, 0);
    const invCurr = totals.investmentCategories.reduce((s, c) => s + c.total, 0);
    table(
      'Investments',
      ['Category', 'Original', 'Current'],
      totals.investmentCategories.map(c => [c.type, fmt(c.original), fmt(c.total)]),
      ['TOTAL INVESTMENTS', fmt(invOrig), fmt(invCurr)],
      [6, 95, 70],
    );
  }

  if (totals?.netWorth) {
    table(
      'Net Worth Summary',
      ['Assets', 'Liabilities', 'Net Worth'],
      [[fmt(totals.netWorth.assets), fmt(totals.netWorth.liabilities), fmt(totals.netWorth.net)]],
      undefined,
      [16, 185, 129],
    );
  }

  table('Transactions', ['Date', 'Category', 'Amount', 'Method', 'Deduct From', 'To Be Paid', 'Notes'],
    transactions.map(t => [t.date, t.category_name, fmt(Number(t.amount)), t.payment_method, t.deduct_from_name || '-', t.to_be_paid_name || '-', t.notes || '']),
    undefined,
    [16, 185, 129]);

  ledgers.filter(l => l.entries.length).forEach(l => {
    const open = l.entries.reduce((s, e) => s + (e.is_settled ? 0 : Number(e.amount)), 0);
    const heading = `${l.side === 'in' ? 'Incoming' : 'Outgoing'} Ledger — ${l.ledger}${l.isEmi ? ' (Recurring)' : ''}`;
    const color: [number, number, number] = l.side === 'in' ? [6, 95, 70] : [16, 185, 129];
    table(heading,
      ['Date', 'Person / Item', 'Amount', 'Notes', 'Settled'],
      l.entries.map(e => [e.date, e.person_name, fmt(Number(e.amount)), e.notes || '', e.is_settled ? 'Yes' : 'No']),
      [`TOTAL — ${l.ledger}`, '', fmt(open), '', ''],
      color);
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setTextColor(148, 163, 184).setFontSize(8).setFont('helvetica', 'normal');
    doc.text('Ledgrly Financial Report', pageWidth / 2, doc.internal.pageSize.getHeight() - 16, { align: 'center' });
    doc.text(`Page ${i} / ${pageCount}`, pageWidth - 32, doc.internal.pageSize.getHeight() - 16, { align: 'right' });
  }

  doc.save(`Ledgrly_Report_${new Date().toISOString().split('T')[0]}.pdf`);
}
