import { NativeModules, Platform } from 'react-native';

export type SpeechStatus = {
  playing: boolean;
  positionMs: number;
  durationMs: number;
  uri: string | null;
};

type AndroidSpeech = {
  compressToM4a: (uris: string[], outName: string) => Promise<{ uri: string; bytes: number; durationSeconds: number; mime: string }>;
  play: (uri: string, token: string | null) => Promise<{ durationMs: number }>;
  pause: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  stop: () => Promise<boolean>;
  status: () => Promise<SpeechStatus>;
};

type IosAudio = typeof import('expo-audio');
type IosPlayer = {
  play: () => void;
  pause: () => void;
  remove: () => void;
  seekTo: (seconds: number) => Promise<void>;
  playing: boolean;
  currentTime: number;
  duration: number;
};

const android: AndroidSpeech | undefined = Platform.OS === 'android' ? NativeModules.SpeechAudio : undefined;

let iosAudio: IosAudio | null = null;
let iosPlayer: IosPlayer | null = null;
let iosUri: string | null = null;

async function loadIos() {
  iosAudio ??= await import('expo-audio');
  return iosAudio;
}

export function speechPlaybackAvailable() {
  return Platform.OS === 'ios' || Boolean(android);
}

export async function playSpeech(uri: string, token: string | null) {
  if (android) return android.play(uri, token);
  if (Platform.OS !== 'ios') return { durationMs: 0 };
  const audio = await loadIos();
  await audio.setAudioModeAsync({ playsInSilentMode: true });
  if (!iosPlayer || iosUri !== uri) {
    iosPlayer?.remove();
    iosPlayer = audio.createAudioPlayer({
      uri,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    iosUri = uri;
  } else {
    await iosPlayer.seekTo(0);
  }
  iosPlayer.play();
  return { durationMs: Math.round((iosPlayer.duration || 0) * 1000) };
}

export async function pauseSpeech() {
  if (android) {
    await android.pause();
    return;
  }
  if (Platform.OS === 'ios') iosPlayer?.pause();
}

export async function resumeSpeech() {
  if (android) {
    await android.resume();
    return;
  }
  if (Platform.OS === 'ios') iosPlayer?.play();
}

export async function stopSpeech() {
  if (android) {
    await android.stop();
    return;
  }
  if (Platform.OS !== 'ios') return;
  iosPlayer?.pause();
  iosPlayer?.remove();
  iosPlayer = null;
  iosUri = null;
}

export async function speechStatus(): Promise<SpeechStatus> {
  if (android) return android.status();
  return {
    playing: iosPlayer?.playing ?? false,
    positionMs: Math.round((iosPlayer?.currentTime || 0) * 1000),
    durationMs: Math.round((iosPlayer?.duration || 0) * 1000),
    uri: iosUri,
  };
}

/** Android joins the recognizer clips into one m4a. iOS already has a single recording file. */
export async function prepareSpeechFile(uris: string[], name: string) {
  if (android) return android.compressToM4a(uris, name);
  const uri = uris[uris.length - 1];
  return uri ? { uri, bytes: 0, durationSeconds: 0, mime: 'audio/mp4' } : null;
}
