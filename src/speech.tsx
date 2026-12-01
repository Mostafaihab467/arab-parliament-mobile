import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import TranslateText, { TranslateLanguage } from '@react-native-ml-kit/translate-text';
import * as Print from 'expo-print';
import { colors } from './theme';
import { T } from './ui';

const logo = require('../assets/icon.png');

export function remainingSeconds(startedAt: string, allottedSeconds: number, now = Date.now()) {
  const elapsed = Math.floor((now - new Date(startedAt).getTime()) / 1000);
  return Math.max(0, allottedSeconds - Math.max(0, elapsed));
}

export function SpeechClock({
  startedAt,
  allottedSeconds,
  caption,
  compact,
  ring,
}: {
  startedAt: string;
  allottedSeconds: number;
  caption: string;
  /** Small mono badge for the current-speaker header (prototype-style). */
  compact?: boolean;
  /** Circular clock, as on the live speaker card. */
  ring?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [startedAt, allottedSeconds]);

  const total = Math.max(1, allottedSeconds);
  const left = remainingSeconds(startedAt, allottedSeconds, now);
  const minutes = Math.floor(left / 60);
  const seconds = left % 60;
  const clock = `${minutes}:${String(seconds).padStart(2, '0')}`;

  if (compact && ring) {
    return (
      <View
        style={{
          width: 74,
          height: 74,
          borderRadius: 37,
          borderWidth: 3,
          borderColor: '#E3E8EF',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.card,
        }}
      >
        <T weight="bold" size={16} color={colors.ink}>{clock}</T>
      </View>
    );
  }

  if (compact) {
    return (
      <View
        style={{
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.gold,
          backgroundColor: 'rgba(0,0,0,0.25)',
        }}
      >
        <T weight="bold" size={14} color={colors.goldSoft}>{clock}</T>
      </View>
    );
  }

  const size = 228;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = left / total;

  return (
    <View style={{ alignItems: 'center', marginTop: 12 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.line} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={left <= 15 ? colors.danger : colors.green}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - progress)}
            originX={size / 2}
            originY={size / 2}
            rotation={-90}
          />
        </Svg>
        <Image source={logo} style={{ width: 54, height: 54, borderRadius: 27, marginBottom: 6 }} />
        <T weight="bold" size={32} color={colors.greenDeep}>{clock}</T>
        <T size={12} color={colors.muted}>{caption}</T>
      </View>
    </View>
  );
}

export type SpeechLanguage = 'ar' | 'en' | 'fr';
export type CapturedSpeech = { turnId: string; text: string; language: string; audioUris: string[] };

export function languageOf(hinted: string | null, text: string): SpeechLanguage {
  const hint = hinted?.toLowerCase() ?? '';
  if (hint.startsWith('ar')) return 'ar';
  if (hint.startsWith('fr')) return 'fr';
  if (hint.startsWith('en')) return 'en';
  const arabic = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-zÀ-ÿ]/g) ?? []).length;
  if (arabic > latin) return 'ar';
  if (/[àâçéèêëîïôùûüœ]/i.test(text)) return 'fr';
  return latin > 0 ? 'en' : 'ar';
}

export async function toArabic(text: string, language: string): Promise<string | null> {
  const code = language.toLowerCase().split('-')[0];
  if (code === 'ar' || !text.trim()) return text;
  if (Platform.OS === 'web') return null;
  const source = (Object.values(TranslateLanguage) as string[]).find((item) => item === code);
  if (!source) return null;
  try {
    const translated = await TranslateText.translate({
      text,
      sourceLanguage: source as TranslateLanguage,
      targetLanguage: TranslateLanguage.ARABIC,
      downloadModelIfNeeded: true,
    }) as unknown;
    return typeof translated === 'string' && translated.trim() ? translated.trim() : null;
  } catch (caught) {
    if (__DEV__) console.error('[speech-translate]', caught);
    return null;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch));
}

export async function writePrivatePdf(speech: { arabic: string | null; original: string; language: string }, speaker: string) {
  const original = speech.language === 'ar' || !speech.arabic ? '' :
    `<h2>النص الأصلي · ${speech.language.toUpperCase()}</h2><p dir="ltr" lang="${speech.language}">${escapeHtml(speech.original)}</p>`;
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8" />
    <style>body{font-family:sans-serif;color:#191d34;padding:32px} h1{color:#002d5b} h2{color:#5c6b7a;font-size:15px;margin-top:28px} .muted{color:#5c6b7a;font-size:13px} p{font-size:18px;line-height:1.7;white-space:pre-wrap}</style>
    </head><body><h1>البرلمان العربي</h1><p class="muted">${escapeHtml(speaker)} · سري للغاية</p>
    <p>${escapeHtml(speech.arabic ?? speech.original)}</p>${original}</body></html>`;
  const file = await Print.printToFileAsync({ html });
  return file.uri;
}

export { useSpeechCapture } from './speechCapture';
