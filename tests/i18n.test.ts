import { describe, expect, it } from 'vitest';
import { I18nService } from '../src/services/I18nService.js';

describe('I18nService', () => {
  const i18n = new I18nService('tr');

  it('has 100% key parity between tr.json and en.json', () => {
    const { missingInTr, missingInEn } = i18n.findMissingKeys();
    expect(missingInTr).toEqual([]);
    expect(missingInEn).toEqual([]);
  });

  it('interpolates variables correctly in both languages', () => {
    expect(i18n.t('tr', 'common.backupNotFound', { backupId: 'bkp_123' })).toContain('bkp_123');
    expect(i18n.t('en', 'common.backupNotFound', { backupId: 'bkp_123' })).toContain('bkp_123');
  });

  it('falls back to key name when key does not exist', () => {
    expect(i18n.t('en', 'nonexistent.key')).toBe('nonexistent.key');
  });
});
