import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import TranslateText, { TranslateLanguage } from '@react-native-ml-kit/translate-text';
import { prepareInterpreter } from './whisper';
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
}: {
  startedAt: string;
  allottedSeconds: number;
  caption: string;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [startedAt, allottedSeconds]);

  const total = Math.max(1, allottedSeconds);
  const left = remainingSeconds(startedAt, allottedSeconds, now);
  const size = 228;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = left / total;
  const minutes = Math.floor(left / 60);
  const seconds = left % 60;
  const clock = `${minutes}:${String(seconds).padStart(2, '0')}`;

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

type Run = {
  turnId: string;
  stopped: boolean;
  finals: string;
  latest: string;
  detected: string | null;
  audioUris: string[];
  onEnd: (() => void) | null;
  subscriptions: { remove: () => void }[];
};

const spoken = ['ar-SA', 'en-US', 'fr-FR'];

// Arabic is the recognizer language. The old default was en-US, so Arabic speech was written in English.
const recognitionOptions = {
  lang: 'ar-SA',
  interimResults: true,
  continuous: true,
  addsPunctuation: true,
  maxAlternatives: 1,
  androidIntentOptions: {
    EXTRA_ENABLE_LANGUAGE_DETECTION: true,
    EXTRA_ENABLE_LANGUAGE_SWITCH: 'balanced' as const,
    EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES: spoken,
    EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES: spoken,
  },
  recordingOptions: { persist: true },
};

async function ensureSpeechLanguages() {
  if (Platform.OS !== 'android') return;
  try {
    const supported = await ExpoSpeechRecognitionModule.getSupportedLocales({});
    const installed = new Set(supported.installedLocales ?? []);
    for (const locale of spoken) {
      if (!installed.has(locale)) await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({ locale });
    }
  } catch (caught) {
    if (__DEV__) console.error('[speech-locales]', caught);
  }
}

/** Records the member's own turn; it outlives the floor card so the text can be saved after the turn ends. */
export function useSpeechCapture() {
  const [preview, setPreview] = useState('');
  const [original, setOriginal] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listeningTurn, setListeningTurn] = useState<string | null>(null);
  const run = useRef<Run | null>(null);

  const start = useCallback((turnId: string) => {
    if (Platform.OS === 'web' || run.current?.turnId === turnId) return;
    const current: Run = { turnId, stopped: false, finals: '', latest: '', detected: null, audioUris: [], onEnd: null, subscriptions: [] };
    run.current = current;
    setPreview('');
    setOriginal('');
    setError(null);
    setListeningTurn(turnId);
    setPreparing(true);
    void prepareInterpreter()
      .catch((caught) => { if (__DEV__) console.error('[whisper-model]', caught); })
      .finally(() => { if (run.current === current) setPreparing(false); });
    void ensureSpeechLanguages();
    let queued = false;
    const translateFinals = () => {
      if (queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        const text = current.finals.trim();
        if (!text || current.stopped) return;
        void toArabic(text, languageOf(current.detected, text)).then((arabic) => {
          if (run.current !== current || !arabic) return;
          setPreview(arabic);
          if (arabic !== text) setOriginal(text);
        });
      }, 600);
    };
    current.subscriptions = [
      ExpoSpeechRecognitionModule.addListener('result', (event) => {
        const text = event.results.map((item) => item.transcript).filter(Boolean).join(' ').trim();
        if (!text) return;
        if (event.isFinal) current.finals = `${current.finals} ${text}`.trim();
        current.latest = event.isFinal ? current.finals : `${current.finals} ${text}`.trim();
        if (run.current === current) {
          setPreview((shown) => shown && event.isFinal ? shown : current.latest);
          if (event.isFinal) translateFinals();
        }
      }),
      ExpoSpeechRecognitionModule.addListener('audioend', (event) => {
        if (event.uri && !current.audioUris.includes(event.uri)) current.audioUris.push(event.uri);
      }),
      ExpoSpeechRecognitionModule.addListener('languagedetection', (event) => {
        current.detected = event.detectedLanguage;
      }),
      ExpoSpeechRecognitionModule.addListener('error', (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted' || event.error === 'speech-timeout') return;
        setError(event.message);
        if (__DEV__) console.error('[speech]', event.error, event.message);
      }),
      ExpoSpeechRecognitionModule.addListener('end', () => {
        if (current.stopped) {
          current.onEnd?.();
          return;
        }
        try {
          ExpoSpeechRecognitionModule.start(recognitionOptions);
        } catch (caught) {
          if (__DEV__) console.error('[speech-restart]', caught);
        }
      }),
    ];
    void (async () => {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (current.stopped) return;
      if (!permission.granted) {
        setError(permission.status);
        return;
      }
      ExpoSpeechRecognitionModule.start(recognitionOptions);
    })().catch((caught) => {
      setError(caught instanceof Error ? caught.message : 'speech');
      if (__DEV__) console.error('[speech]', caught);
    });
  }, []);

  /** Stops listening and resolves with everything heard; safe to call more than once. */
  const finish = useCallback(async (turnId: string): Promise<CapturedSpeech | null> => {
    const current = run.current;
    if (!current || current.turnId !== turnId || current.stopped) return null;
    current.stopped = true;
    if (run.current === current) {
      setListeningTurn(null);
      setPreparing(false);
    }
    // Android delivers the last final result between stop() and the end event.
    // stop() runs now; callers that do not await this promise are not blocked by the wait.
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 2500);
      current.onEnd = () => {
        clearTimeout(timer);
        resolve();
      };
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });
    current.subscriptions.forEach((subscription) => subscription.remove());
    if (run.current === current) {
      run.current = null;
      setPreview('');
      setOriginal('');
    }
    const text = current.latest.trim();
    return { turnId, text, language: languageOf(current.detected, text), audioUris: [...current.audioUris] };
  }, []);

  return { start, finish, preview, original, preparing, error, listeningTurn };
}
