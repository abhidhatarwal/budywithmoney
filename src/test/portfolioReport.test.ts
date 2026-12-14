import { describe, it, expect, vi, beforeEach } from 'vitest';

const textCalls: string[] = [];
const autoTableCalls: Array<{ title?: string; head: unknown[]; body: unknown[] }> = [];
const saveCalls: string[] = [];

vi.mock('jspdf', () => {
  return {
    default: class MockJsPDF {
      private pages = 1;
      addPage() {
        this.pages += 1;
      }
      getNumberOfPages() {
        return this.pages;
      }
      setPage() {}
      setFont() {}
      setFontSize() {}
      setTextColor() {}
      setDrawColor() {}
      setFillColor() {}
      setLineWidth() {}
      line() {}
      roundedRect() {}
      addImage() {}
      text(txt: string | string[]) {
        if (Array.isArray(txt)) textCalls.push(...txt);
        else textCalls.push(String(txt));
      }
      save(filename: string) {
        saveCalls.push(filename);
      }
    },
  };
});

vi.mock('jspdf-autotable', () => {
  return {
    default: (doc: { lastAutoTable?: { finalY: number } }, opts: { head: unknown[]; body: unknown[] }) => {
      autoTableCalls.push({ head: opts.head, body: opts.body });
      doc.lastAutoTable = { finalY: 120 };
    },
  };
});

import { pdfSafeText, exportPortfolioReport } from '@/lib/portfolioReport';

function mockCanvasEnvironment() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = {
    scale: noop,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    arcTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    save: noop,
    restore: noop,
    setLineDash: noop,
    measureText: (s: string) => ({ width: s.length * 7 }),
    createLinearGradient: () => grad,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    lineJoin: 'round',
  };

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AA==');
}

describe('portfolioReport', () => {
  beforeEach(() => {
    textCalls.length = 0;
    autoTableCalls.length = 0;
    saveCalls.length = 0;
    mockCanvasEnvironment();
  });

  it('sanitizes non-WinAnsi currency symbols so ₹ never renders as ¹', () => {
    expect(pdfSafeText('₹5,000')).toBe('Rs. 5,000');
    expect(pdfSafeText('₹1,25,000\u202f')).toBe('Rs. 1,25,000');
    expect(pdfSafeText('د.إ 4,200')).toBe('AED 4,200');
    expect(pdfSafeText('A → B')).toBe('A -> B');
    expect(pdfSafeText('$1,200 · €900 · £500')).toBe('$1,200 · €900 · £500');
  });

  it('includes all categories, holdings (>8), months, entries, and emergency fund without ₹/¹ artifacts', async () => {
    const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
    const allHoldings = Array.from({ length: 10 }, (_, i) => ({
      name: `Holding ${i + 1}`,
      type: i % 2 === 0 ? 'SIP' : 'Stocks',
      count: 2,
      original: 10000 + i * 1000,
      current: 12000 + i * 1200,
    }));

    await exportPortfolioReport({
      periodLabel: 'All Time',
      cvOn: true,
      total: 174000,
      originalTotal: 145000,
      topTypeName: 'SIP',
      holdingsCount: 2,
      pieByType: [
        { name: 'SIP', value: 90000 },
        { name: 'Stocks', value: 84000 },
      ],
      pieByName: allHoldings.slice(0, 8).map(h => ({ name: h.name, value: h.current })),
      allHoldings,
      byTypeRows: [
        { type: 'SIP', count: 10, original: 75000, current: 90000 },
        { type: 'Stocks', count: 10, original: 70000, current: 84000 },
      ],
      lineData: [
        { label: 'Jan 26', Invested: 80000, Original: 70000 },
        { label: 'Feb 26', Invested: 174000, Original: 145000 },
      ],
      byMonth: [
        { label: 'Jan 26', total: 80000, orig: 70000, count: 10 },
        { label: 'Feb 26', total: 94000, orig: 75000, count: 10 },
      ],
      formatAmount: fmt,
      symbol: '₹',
      entries: [
        { name: 'Holding 10', type: 'Stocks', period: 'Feb 2026', original: 19000, current: 22800, notes: 'Long-term core' },
      ],
      emergencyFund: {
        total: 50000,
        originalTotal: 50000,
        entries: [
          { name: 'Liquid Reserve', type: 'Emergency Fund', period: 'Feb 2026', original: 50000, current: 50000, notes: '6mo buffer' },
        ],
      },
    });

    // Cover, Category table, All Holdings table, Monthly History, Entries Ledger, Emergency Fund = 5 tables
    expect(autoTableCalls).toHaveLength(5);

    const flatText = [
      ...textCalls,
      ...autoTableCalls.flatMap(t => [...t.head.flat(), ...t.body.flat()]).map(String),
    ].join('\n');

    expect(flatText).not.toContain('₹');
    expect(flatText).not.toContain('¹');
    expect(flatText).toContain('Rs. 90,000');
    expect(flatText).toContain('Holding 10');
    expect(flatText).toContain('Long-term core');
    expect(flatText).toContain('Liquid Reserve');
    expect(flatText).toContain('Combined Total (Investments + EF)');
    expect(saveCalls[0]).toMatch(/^portfolio-report-\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});
