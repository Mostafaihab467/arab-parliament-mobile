import type { I18nText, Locale } from './types';

const INDIC = '٠١٢٣٤٥٦٧٨٩';

export function pick(value: I18nText | undefined, locale: Locale): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return value[locale] || value.ar || value.en || value.fr || '';
}

export function numerals(value: string | number | null | undefined, indic: boolean): string {
  const text = value == null ? '' : String(value);
  if (!indic) return text;
  return text.replace(/\d/g, (digit) => INDIC[Number(digit)] ?? digit);
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

export function formatWhen(value: string | null | undefined, locale: Locale, indic: boolean): string {
  if (!value) return '';
  const tag = locale === 'ar' ? 'ar-EG-u-nu-latn' : locale === 'fr' ? 'fr-FR' : 'en-GB';
  const base: Intl.DateTimeFormatOptions = locale === 'ar' ? { numberingSystem: 'latn' } : {};
  let formatted: string;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    formatted = new Intl.DateTimeFormat(tag, { ...base, dateStyle: 'medium' }).format(new Date(year, month - 1, day));
  } else {
    const date = new Date(value);
    formatted = Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(tag, { ...base, dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(date);
  }
  return numerals(formatted, indic);
}

export function blocksText(blocks: unknown, locale: Locale): string {
  if (blocks == null) return '';
  if (typeof blocks === 'string') return blocks;
  if (Array.isArray(blocks)) return blocks.map((item) => blocksText(item, locale)).filter(Boolean).join('\n\n');
  if (typeof blocks === 'object') {
    const record = blocks as Record<string, unknown>;
    if ('ar' in record || 'en' in record || 'fr' in record) return pick(record as I18nText, locale);
    if (record.text) return blocksText(record.text, locale);
    if (record.body) return blocksText(record.body, locale);
  }
  return '';
}

export function uuid(): string {
  const cryptoRef = globalThis.crypto;
  if (cryptoRef?.randomUUID) return cryptoRef.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (symbol) => {
    const random = Math.floor(Math.random() * 16);
    const value = symbol === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
