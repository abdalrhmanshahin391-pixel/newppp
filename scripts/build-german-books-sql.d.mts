export const DATA_FILE: string;
export const MIGRATION_FILE: string;
export function coverPathOf(slug: string): string;
export function filePathOf(slug: string): string;
export function buildGermanBooksSql(data: {
  categories: { key: string; name_ar: string; name_en: string; color: string; icon: string }[];
  books: {
    slug: string;
    title: string;
    alt_title: string;
    author: string;
    year: number | null;
    pages: number;
    level: string;
    category: string;
    description: string;
  }[];
}): string;
