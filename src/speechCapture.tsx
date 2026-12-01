import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { languageOf, toArabic, type CapturedSpeech } from './speech';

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
    const offered = new Set(supported.locales ?? []);
    for (const locale of spoken) {
      if (installed.has(locale) || (offered.size > 0 && !offered.has(locale))) continue;
      try {
        await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({ locale });
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : String(caught);
        // 12 = this recognizer has no offline pack for the locale. Online recognition still works.
        if (message.includes('12') || message.includes('language-not-supported')) continue;
        if (__DEV__) console.error('[speech-locales]', locale, caught);
      }
    }
  } catch (caught) {
    if (__DEV__) console.error('[speech-locales]', caught);
  }
}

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
    void ensureSpeechLanguages();
    let queued = false;
    const showArabic = () => {
      const text = current.latest.trim();
      if (!text || current.stopped) return;
      const language = languageOf(current.detected, text);
      if (language === 'ar') {
        setPreview(text);
        setOriginal('');
        return;
      }
      if (queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        const next = current.latest.trim();
        if (!next || current.stopped) return;
        const lang = languageOf(current.detected, next);
        if (lang === 'ar') {
          setPreview(next);
          setOriginal('');
          return;
        }
        void toArabic(next, lang).then((arabic) => {
          if (run.current !== current || !arabic) return;
          setPreview(arabic);
          if (arabic !== next) setOriginal(next);
        });
      }, 200);
    };
    current.subscriptions = [
      ExpoSpeechRecognitionModule.addListener('result', (event) => {
        const text = event.results.map((item) => item.transcript).filter(Boolean).join(' ').trim();
        if (!text) return;
        if (event.isFinal) current.finals = `${current.finals} ${text}`.trim();
        current.latest = event.isFinal ? current.finals : `${current.finals} ${text}`.trim();
        if (run.current === current) {
          setPreview(current.latest);
          showArabic();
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
      const timer = setTimeout(resolve, 900);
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

