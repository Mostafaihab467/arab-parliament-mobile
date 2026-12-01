import { useEffect, useRef, type MutableRefObject } from 'react';
import { api, uploadSpeechAudio } from '../../api';
import { Platform } from 'react-native';
import { toArabic, writePrivatePdf, remainingSeconds, type CapturedSpeech } from '../../speech';
import { useSpeechCapture } from '../../speechCapture';
import { transcribeOnDevice } from '../../whisper';
import type { FloorState, SpeechTranscript } from '../../types';
import type { useI18n } from '../../session';
import { speechAudio } from './widgets';
import type { PendingSpeech, useLiveDesk } from './useLiveDesk';

export function useLiveSpeech(
  i18n: ReturnType<typeof useI18n>,
  desk: ReturnType<typeof useLiveDesk>,
) {
  const { setSpeeches, setSpeechNotice, setError, setBusy, load, uploadRef, unsaved, floor, speeches } = desk;
  const capture = useSpeechCapture();
  const speaker = useRef('');
  const retried = useRef(new Set<string>());
  async function upload(speech: CapturedSpeech & { arabic: string | null; engine?: string }) {
    unsaved.current.set(speech.turnId, speech);
    try {
      const saved = await api<SpeechTranscript>(`/floor-turns/${speech.turnId}/transcript`, {
        method: 'POST',
        body: {
          text: speech.text,
          language: speech.language,
          arabicText: speech.arabic,
          engine: speech.engine,
        },
      });
      unsaved.current.delete(speech.turnId);
      setSpeeches((list) => [saved, ...list.filter((item) => item.floorTurnId !== saved.floorTurnId)]);
      return true;
    } catch (caught) {
      if (__DEV__) console.error('[speech-save]', caught);
      return false;
    }
  }

  async function compressAndUploadAudio(turnId: string, audioUris: string[]): Promise<boolean> {
    if (Platform.OS !== 'android' || !speechAudio || audioUris.length === 0) return false;
    try {
      const compressed = await speechAudio.compressToM4a(audioUris, `turn-${turnId}`);
      const saved = await uploadSpeechAudio<SpeechTranscript>(turnId, compressed.uri, compressed.durationSeconds);
      if (saved?.floorTurnId) {
        setSpeeches((list) => [saved, ...list.filter((item) => item.floorTurnId !== saved.floorTurnId)]);
      }
      return true;
    } catch (caught) {
      if (__DEV__) console.error('[speech-audio-upload]', caught);
      return false;
    }
  }

  async function persist(captured: CapturedSpeech | null) {
    if (!captured) return;
    const audioTask = compressAndUploadAudio(captured.turnId, captured.audioUris);
    const liveText = captured.text.trim();
    let text = liveText;
    let language = captured.language;
    let arabic: string | null = null;
    let engine: string | undefined;
    // The phone's speech recognizer already wrote the words while the member was talking.
    // Whisper small on CPU is slower than the speech itself, so it runs only when that recognizer heard nothing.
    let heard: { text: string; language: string }[] | null = null;
    if (!liveText && captured.audioUris.length > 0) {
      setSpeechNotice(i18n.t('speechInterpreting'));
      heard = await transcribeOnDevice(captured.audioUris);
    }
    if (heard && heard.length > 0) {
      text = heard.map((part) => part.text).join('\n');
      language = [...heard].sort((a, b) => b.text.length - a.text.length)[0].language;
      const lines = [];
      let missing = false;
      for (const part of heard) {
        if (part.language === 'ar') {
          lines.push(part.text);
          continue;
        }
        const line = await toArabic(part.text, part.language);
        if (!line) {
          missing = true;
          break;
        }
        lines.push(line);
      }
      arabic = missing ? null : lines.join('\n');
      engine = heard.every((part) => part.language === 'ar') ? 'whisper' : arabic ? 'whisper+mlkit' : 'whisper';
    }
    const audioSaved = await audioTask;
    if (!text.trim()) {
      setSpeechNotice(audioSaved ? i18n.t('speechSaved') : i18n.t('speechEmpty'));
      return;
    }
    setSpeechNotice(i18n.t('speechSaving'));
    if (!arabic) arabic = await toArabic(text, language);
    if (!engine && arabic && language !== 'ar') engine = 'mlkit';
    const saved = await upload({ ...captured, text, language, arabic, engine });
    setSpeechNotice(saved || audioSaved ? i18n.t('speechSaved') : i18n.t('speechRetry'));
    try {
      await writePrivatePdf({ arabic, original: text, language }, speaker.current);
    } catch (caught) {
      if (__DEV__) console.error('[speech-pdf]', caught);
    }
  }

  const saveSpeech = useRef<(turnId: string) => Promise<void>>(async () => {});
  saveSpeech.current = async (turnId) => {
    await persist(await capture.finish(turnId));
  };

  const closeTurn = useRef<(turnId: string) => Promise<void>>(async () => {});
  closeTurn.current = async (turnId) => {
    try {
      await api(`/floor-turns/${turnId}/end`, { method: 'POST' });
      await load();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Error';
      if (!message.includes('لا توجد كلمة مفتوحة')) setError(message);
    }
    await saveSpeech.current(turnId);
  };

  async function endMyTurn(turnId: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/floor-turns/${turnId}/end`, { method: 'POST' });
      await load();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Error';
      if (!message.includes('لا توجد كلمة مفتوحة')) setError(message);
    } finally {
      setBusy(false);
    }
    void saveSpeech.current(turnId);
  }

  const myTurn = floor?.floor?.mine ? floor.floor : null;
  useEffect(() => {
    if (!myTurn) return;
    const left = remainingSeconds(myTurn.startedAt, myTurn.allottedSeconds);
    if (left <= 0) {
      void closeTurn.current(myTurn.id);
      return;
    }
    speaker.current = i18n.text(myTurn.fullName);
    setSpeechNotice(null);
    capture.start(myTurn.id);
    const timer = setTimeout(() => void closeTurn.current(myTurn.id), left * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn?.id, myTurn?.startedAt, myTurn?.allottedSeconds]);

  const lastDraft = useRef('');
  const draftTurn = useRef<string | null>(null);
  const listening = capture.listeningTurn;
  useEffect(() => {
    if (draftTurn.current !== listening) {
      draftTurn.current = listening;
      lastDraft.current = '';
    }
    const turnId = listening;
    const source = (capture.original || capture.preview).trim();
    if (!turnId || source.length < 2 || source === lastDraft.current) return;
    const arabic = capture.original.trim()
      ? capture.preview.trim() || null
      : /[\u0600-\u06FF]/.test(source) ? source : null;
    const timer = setTimeout(() => {
      lastDraft.current = source;
      void upload({ turnId, text: source, language: arabic && !capture.original.trim() ? 'ar' : 'auto', audioUris: [], arabic });
    }, 1500);
    return () => clearTimeout(timer);
    // upload is stable enough for a draft push; it only posts the current words.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, capture.preview, capture.original]);
  const listeningRef = useRef(listening);
  listeningRef.current = listening;
  useEffect(() => {
    if (listening && floor && floor.floor?.id !== listening) void saveSpeech.current(listening);
  }, [floor, listening]);
  useEffect(() => () => {
    if (listeningRef.current) void saveSpeech.current(listeningRef.current);
    void speechAudio?.stop().catch(() => {});
  }, []);

  useEffect(() => {
    for (const item of speeches) {
      if (!item.mine || item.arabicText || !item.endedAt || retried.current.has(item.id)) continue;
      retried.current.add(item.id);
      void (async () => {
        const arabic = await toArabic(item.sourceText, item.sourceLanguage);
        if (arabic) await upload({ turnId: item.floorTurnId, text: item.sourceText, language: item.sourceLanguage, audioUris: [], arabic, engine: 'mlkit' });
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speeches]);
  uploadRef.current = upload;
  return { capture, listening, endMyTurn };
}
