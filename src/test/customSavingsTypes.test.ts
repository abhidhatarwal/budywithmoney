import { describe, it, expect, beforeEach } from 'vitest';
import { addCustomSavingsType, getCustomSavingsTypes, collectSavingsTypes } from '@/hooks/useSavings';

describe('custom savings categories', () => {
  beforeEach(() => localStorage.clear());

  it('saving under Other with a name creates a new category that shows everywhere', () => {
    addCustomSavingsType('Gold');
    expect(getCustomSavingsTypes()).toContain('Gold');
    // the custom name appears in the type options (never only under "Other")
    expect(collectSavingsTypes()).toContain('Gold');
  });

  it('rejects empty names and duplicates', () => {
    addCustomSavingsType('  ');
    addCustomSavingsType('Gold');
    addCustomSavingsType('Gold');
    expect(getCustomSavingsTypes()).toEqual(['Gold']);
  });

  it('never collides with a built-in type name', () => {
    addCustomSavingsType('SIP');
    expect(getCustomSavingsTypes()).not.toContain('SIP');
  });
});
