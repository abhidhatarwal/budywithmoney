export type TripExpense = {
  id: string;
  payer: string;
  amount: number;
  date: string;
  note: string;
  category?: string;
  mode: 'equal' | 'custom';
  /** participants included in an equal split; defaults to all */
  involved?: string[];
  shares?: Record<string, number>;
};

export type Trip = {
  id: string;
  name: string;
  participants: string[];
  expenses: TripExpense[];
  settledPairs?: string[];
  startDate?: string;
  endDate?: string;
  budget?: number;
  notes?: string;
  archived?: boolean;
  createdAt: string;
};

export const TRIP_CATEGORIES = ['Travel', 'Stay', 'Food', 'Activities', 'Shopping', 'Transport', 'Other'];

const KEY = (uid: string) => `bwm_trips_${uid}`;

export function loadTrips(uid: string): Trip[] {
  try { return JSON.parse(localStorage.getItem(KEY(uid)) || '[]'); } catch { return []; }
}
export function saveTrips(uid: string, t: Trip[]) {
  try { localStorage.setItem(KEY(uid), JSON.stringify(t)); } catch {}
}

export function tripBalances(trip: Trip): Record<string, number> {
  const bal: Record<string, number> = {};
  trip.participants.forEach(p => (bal[p] = 0));
  for (const e of trip.expenses) {
    bal[e.payer] = (bal[e.payer] || 0) + e.amount;
    if (e.mode === 'custom' && e.shares) {
      for (const [k, v] of Object.entries(e.shares)) bal[k] = (bal[k] || 0) - v;
    } else {
      const people = (e.involved && e.involved.length ? e.involved : trip.participants);
      const each = e.amount / Math.max(1, people.length);
      people.forEach(p => (bal[p] = (bal[p] || 0) - each));
    }
  }
  return bal;
}

export function computeNet(trip: Trip): { from: string; to: string; amount: number }[] {
  const bal = tripBalances(trip);
  const creditors = Object.entries(bal).filter(([, v]) => v > 0.0001).map(([k, v]) => ({ k, v }));
  const debtors = Object.entries(bal).filter(([, v]) => v < -0.0001).map(([k, v]) => ({ k, v: -v }));
  const settle: { from: string; to: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].v, creditors[j].v);
    settle.push({ from: debtors[i].k, to: creditors[j].k, amount: Number(pay.toFixed(3)) });
    debtors[i].v -= pay; creditors[j].v -= pay;
    if (debtors[i].v < 0.0001) i++;
    if (creditors[j].v < 0.0001) j++;
  }
  const settled = new Set(trip.settledPairs || []);
  return settle.filter(s => !settled.has(`${s.from}>${s.to}`));
}
