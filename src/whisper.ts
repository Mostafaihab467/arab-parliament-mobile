import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

// Multilingual Whisper small, quantized. It transcribes Arabic, English, French, and about 90 other languages.
// The model's own "translate" option only writes English, so it stays off; Arabic is produced afterwards on the device.
const MODEL_NAME = 'ggml-small-q5_1.bin';
const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin';
const MODEL_BYTES = 180_000_000;

type Heard = { text: string; language: string };
type WhisperContext = {
  transcribe: (filePath: string, options?: { language?: string; translate?: boolean; maxThreads?: number }) => {
    promise: Promise<{ result?: string; language?: string }>;
  };
};

let loading: Promise<WhisperContext | null> | null = null;
let preparing: Promise<boolean> | null = null;

function modelFile() {
  return new File(Paths.document, MODEL_NAME);
}

export function prepareInterpreter(): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(false);
  if (!preparing) {
    preparing = downloadModel().catch((caught) => {
      preparing = null;
      throw caught;
    });
  }
  return preparing;
}

async function downloadModel() {
  const file = modelFile();
  const size = file.exists ? (file.info().size ?? 0) : 0;
  if (file.exists && size >= MODEL_BYTES) return true;
  if (file.exists) file.delete();
  await File.downloadFileAsync(MODEL_URL, file);
  return file.exists && (file.info().size ?? 0) >= MODEL_BYTES;
}

async function context(): Promise<WhisperContext | null> {
  if (Platform.OS === 'web') return null;
  loading ??= (async () => {
    try {
      const ready = await prepareInterpreter();
      if (!ready) return null;
      const specifier = 'whisper.rn/index';
      const imported = await import(specifier) as {
        initWhisper: (options: { filePath: string; useGpu?: boolean }) => Promise<WhisperContext>;
      };
      return await imported.initWhisper({ filePath: modelFile().uri, useGpu: false });
    } catch (caught) {
      loading = null;
      if (__DEV__) console.error('[whisper]', caught);
      return null;
    }
  })();
  return loading;
}

function clean(value: string) {
  return value.replace(/\[(?:BLANK_AUDIO|MUSIC|NOISE|LAUGHTER|APPLAUSE)\]/gi, ' ').replace(/\s+/g, ' ').trim();
}

/** Transcribes each recording in the language that was spoken. Returns nothing when the model is unavailable. */
export async function transcribeOnDevice(uris: string[]): Promise<Heard[] | null> {
  const files = uris.filter(Boolean);
  if (files.length === 0) return null;
  const whisper = await context();
  if (!whisper) return null;
  const heard: Heard[] = [];
  for (const uri of files) {
    try {
      const { promise } = whisper.transcribe(uri, { language: 'auto', translate: false, maxThreads: 4 });
      const result = await promise;
      const text = clean(result.result ?? '');
      if (!text) continue;
      const detected = (result.language || guessLanguage(text)).toLowerCase().split('-')[0];
      heard.push({ text, language: detected || 'ar' });
    } catch (caught) {
      if (__DEV__) console.error('[whisper-file]', caught);
    }
  }
  return heard.length > 0 ? heard : null;
}

function guessLanguage(text: string) {
  const arabic = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-zÀ-ÿ]/g) ?? []).length;
  if (arabic > latin) return 'ar';
  if (/[àâçéèêëîïôùûüœ]/i.test(text)) return 'fr';
  return latin > 0 ? 'en' : 'ar';
}
