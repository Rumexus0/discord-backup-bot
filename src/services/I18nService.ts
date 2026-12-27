import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupportedLanguage } from '../config/constants.js';

type LocaleDictionary = { [key: string]: string | LocaleDictionary };

function flattenKeys(obj: LocaleDictionary, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.push(fullKey);
    } else if (v && typeof v === 'object') {
      keys.push(...flattenKeys(v, fullKey));
    }
  }
  return keys.sort();
}

function resolveKey(obj: LocaleDictionary, key: string): string | undefined {
  const parts = key.split('.');
  let current: string | LocaleDictionary | undefined = obj;
  for (const part of parts) {
    if (!current || typeof current !== 'object') {
      return undefined;
    }
    current = current[part];
  }
  return typeof current === 'string' ? current : undefined;
}

export class I18nService {
  private readonly dictionaries: Record<SupportedLanguage, LocaleDictionary>;
  private readonly defaultLanguage: SupportedLanguage;

  constructor(defaultLanguage: SupportedLanguage = 'tr', localesDir?: string) {
    this.defaultLanguage = defaultLanguage;
    const baseDir =
      localesDir ??
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'locales');

    this.dictionaries = {
      tr: JSON.parse(fs.readFileSync(path.join(baseDir, 'tr.json'), 'utf-8')) as LocaleDictionary,
      en: JSON.parse(fs.readFileSync(path.join(baseDir, 'en.json'), 'utf-8')) as LocaleDictionary,
    };
  }

  public t(
    lang: SupportedLanguage | undefined,
    key: string,
    vars?: Record<string, string | number>,
  ): string {
    const targetLang = lang ?? this.defaultLanguage;
    const template =
      resolveKey(this.dictionaries[targetLang], key) ??
      resolveKey(this.dictionaries[this.defaultLanguage], key) ??
      resolveKey(this.dictionaries.en, key) ??
      key;

    if (!vars) {
      return template;
    }

    return template.replace(/\{\{(\w+)\}\}/g, (_, token: string) => {
      const value = vars[token];
      return value !== undefined ? String(value) : `{{${token}}}`;
    });
  }

  public getKeys(lang: SupportedLanguage): string[] {
    return flattenKeys(this.dictionaries[lang]);
  }

  public findMissingKeys(): { missingInTr: string[]; missingInEn: string[] } {
    const trKeys = new Set(this.getKeys('tr'));
    const enKeys = new Set(this.getKeys('en'));

    const missingInTr = [...enKeys].filter((k) => !trKeys.has(k));
    const missingInEn = [...trKeys].filter((k) => !enKeys.has(k));
    return { missingInTr, missingInEn };
  }
}
