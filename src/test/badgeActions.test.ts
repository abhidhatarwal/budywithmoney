import { it, expect } from 'vitest';
import { parseBadgeActions } from '@/lib/badgeActions';
it('allows multiple new milestone badges for small wins', () => {
  const result = parseBadgeActions('[BADGE: first_saving|First Saving|💰|Saved my first amount]\n[BADGE: debt_step|Debt Step|🎯|Paid down debt]');
  expect(result.awards.map(b => b.code)).toEqual(['first_saving', 'debt_step']);
  expect(result.awards[0].awarded_by).toBe('ai');
});
it('allows AI to remove multiple badges based on chat', () => {
  expect(parseBadgeActions('[BADGE_REMOVE: first_saving]\n[BADGE_REMOVE: debt_step]').removals).toEqual(['first_saving', 'debt_step']);
});