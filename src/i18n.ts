import type { Locale } from './types';
import { ar } from './copy/ar';
import { en } from './copy/en';
import { fr } from './copy/fr';

export type CopyKey = keyof typeof ar;

export function t(locale: Locale, key: CopyKey): string {
  const table = locale === 'en' ? en : locale === 'fr' ? fr : ar;
  return table[key];
}

export function speakingKindKey(kind: string): CopyKey {
  if (kind === 'point_of_order') return 'typeOrder';
  if (kind === 'reply') return 'typeReply';
  if (kind === 'intervention') return 'typeIntervention';
  return 'typeWord';
}

