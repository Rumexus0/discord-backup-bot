import {
  BACKUP_CATEGORIES,
  FULL_CATEGORIES,
  STRUCTURE_CATEGORIES,
  type BackupCategory,
  type BackupType,
} from '../config/constants.js';
import { AppError, ErrorCategory } from '../utils/errors.js';

export class ValidationService {
  private static readonly validCategorySet = new Set<string>(BACKUP_CATEGORIES);

  public static resolveCategories(
    type: BackupType,
    rawCategories?: string | readonly BackupCategory[] | null,
  ): { categories: BackupCategory[]; invalid: string[] } {
    if (type === 'full') {
      return { categories: [...FULL_CATEGORIES], invalid: [] };
    }
    if (type === 'structure') {
      return { categories: [...STRUCTURE_CATEGORIES], invalid: [] };
    }

    if (!rawCategories) {
      return { categories: [...STRUCTURE_CATEGORIES], invalid: [] };
    }

    const list =
      typeof rawCategories === 'string'
        ? rawCategories
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter((s) => s.length > 0)
        : rawCategories.map((s) => s.trim().toLowerCase());

    const invalid: string[] = [];
    const unique = new Set<BackupCategory>();

    for (const item of list) {
      if (ValidationService.validCategorySet.has(item)) {
        unique.add(item as BackupCategory);
      } else {
        invalid.push(item);
      }
    }

    return {
      categories: [...unique],
      invalid,
    };
  }

  public static parseBackupCategories(raw: string): BackupCategory[] {
    const { categories, invalid } = ValidationService.resolveCategories('custom', raw);
    if (invalid.length > 0 || categories.length === 0) {
      throw new AppError(
        ErrorCategory.VALIDATION,
        'INVALID_CATEGORIES',
        `Invalid categories: ${invalid.join(', ')}`,
        { details: { invalid } },
      );
    }
    return categories;
  }

  public static clampMessageLimit(limit: number | undefined, fallback = 100): number {
    if (limit === undefined || !Number.isFinite(limit)) {
      return fallback;
    }
    return Math.min(5000, Math.max(1, Math.floor(limit)));
  }

  public static isSafeHttpUrl(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
}
