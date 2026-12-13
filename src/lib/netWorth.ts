// Pure Net Worth calculation helpers.

export interface NetWorthRow {
  id?: string;
  kind: 'asset' | 'liability';
  source: 'app' | 'manual';
  item_key?: string | null;
  label: string;
  amount: number;
  included: boolean;
  overridden?: boolean;
}

export interface NetWorthAppSource {
  key: string;
  label: string;
  kind: 'asset' | 'liability';
  value: number;
}

export interface NetWorthItemRecord {
  id: string;
  kind: 'asset' | 'liability';
  source: 'app' | 'manual';
  item_key: string | null;
  label: string;
  amount: number;
  included: boolean;
  amount_override?: boolean | null;
}

export interface NetWorthSavingsEntry {
  type: string;
  amount_invested: number | string;
  month: number;
  year: number;
}

export function computeNetWorth(items: NetWorthRow[]) {
  const assets = items
    .filter(i => i.kind === 'asset' && i.included)
    .reduce((s, i) => s + i.amount, 0);
  const liabilities = items
    .filter(i => i.kind === 'liability' && i.included)
    .reduce((s, i) => s + i.amount, 0);
  return { assets, liabilities, net: assets - liabilities };
}

export function splitByKind(items: NetWorthRow[]) {
  return {
    assetItems: items.filter(i => i.kind === 'asset'),
    liabilityItems: items.filter(i => i.kind === 'liability'),
  };
}

// Group all savings entries by type at their (possibly projected) value.
export function savingsByType(
  allSavings: NetWorthSavingsEntry[] | undefined,
  project: (amount: number, month: number, year: number, type: string) => number,
): Record<string, number> {
  const m: Record<string, number> = {};
  (allSavings || []).forEach(s => {
    if (s.type === 'Other') return;
    m[s.type] = (m[s.type] || 0) + project(Number(s.amount_invested), s.month, s.year, s.type);
  });
  return m;
}

// Auto-tracked sources: savings types + unsettled ledger balances.
export function buildAppSources(
  byType: Record<string, number>,
  ledgerSums: { lended: number; borrowed: number },
): NetWorthAppSource[] {
  const rows: NetWorthAppSource[] = Object.entries(byType)
    .sort((a, b) => b[1] - a[1])
    .map(([type, v]) => ({ key: `savings:${type}`, label: type, kind: 'asset', value: v }));
  rows.push({ key: 'ledger:lended', label: 'Money people owe you', kind: 'asset', value: ledgerSums.lended });
  rows.push({ key: 'ledger:borrowed', label: 'Money you owe', kind: 'liability', value: ledgerSums.borrowed });
  return rows;
}

// Merge app-tracked sources with the user's stored overrides/inclusions,
// then append manual items. Every row is user-editable via the stored item.
export function buildNetWorthRows(
  appSources: NetWorthAppSource[],
  items: NetWorthItemRecord[] | undefined,
): NetWorthRow[] {
  const appRows: NetWorthRow[] = appSources.map(s => {
    const item = (items || []).find(i => i.source === 'app' && i.item_key === s.key);
    const overridden = !!item?.amount_override;
    return {
      kind: (item?.kind as 'asset' | 'liability') || s.kind,
      source: 'app',
      item_key: s.key,
      label: item?.label || s.label,
      amount: overridden && item ? Number(item.amount) : s.value,
      included: item ? item.included : true,
      overridden,
    };
  });
  const manualRows: NetWorthRow[] = (items || [])
    .filter(i => i.source === 'manual')
    .map(i => ({ id: i.id, kind: i.kind, source: 'manual', label: i.label, amount: Number(i.amount), included: i.included }));
  return [...appRows, ...manualRows];
}
