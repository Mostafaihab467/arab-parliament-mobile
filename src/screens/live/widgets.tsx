import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, NativeModules, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api, mediaUrl, uploadSpeechAudio } from '../../api';
import { useLiveRefresh } from '../../live';
import { useI18n } from '../../session';
import { speakingKindKey } from '../../i18n';
import { asList } from '../../format';
import { remainingSeconds, SpeechClock, toArabic, useSpeechCapture, writePrivatePdf, type CapturedSpeech } from '../../speech';
import { transcribeOnDevice } from '../../whisper';
import { colors } from '../../theme';
import type { BreakRequest, FloorState, LiveSession, MeetingDetail, RootStackParamList, Seat, SpeechTranscript, VoteSummary } from '../../types';
import { HallHeroBanner } from '../../HallHeroBanner';
import { hallImageSource } from '../../hallImagery';
import { ActionCell, ActionRow, Badge, Button, Card, Face, Field, Flag, IconTile, InsetPanel, Loading, MemberAppHeader, Named, NoticeCard, ProtoIcon, Screen, SectionHeader, T, useAppNav, useContentFrame, VoteTallyRing, voteStateLabel } from '../../ui';
export const VOTE_YES_BG = '#1B7A4A';
export const VOTE_NO_BG = '#C62828';
export const BREAK_BG = '#D97706';

type SpeechAudioNative = {
  compressToM4a: (uris: string[], outName: string) => Promise<{ uri: string; bytes: number; durationSeconds: number; mime: string }>;
  play: (uriOrUrl: string, token: string | null) => Promise<{ durationMs: number }>;
  pause: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  stop: () => Promise<boolean>;
  seekTo: (positionMs: number) => Promise<boolean>;
  status: () => Promise<{ playing: boolean; positionMs: number; durationMs: number; uri: string | null }>;
};

export const speechAudio: SpeechAudioNative | undefined = NativeModules.SpeechAudio;
export function SeatDot({ seat, size, onPress }: { seat: Seat; size: number; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!seat.speaking) {
      scale.setValue(1);
      return;
    }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(scale, { toValue: 1.08, duration: 700, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [scale, seat.speaking]);

  const votedYes = seat.voteChoice === 'yes';
  const votedNo = seat.voteChoice === 'no';
  const backgroundColor = votedYes
    ? VOTE_YES_BG
    : votedNo
      ? VOTE_NO_BG
      : seat.speaking
        ? colors.gold
        : seat.onBreak
          ? BREAK_BG
          : seat.present
            ? colors.present
            : colors.absent;
  const textColor = votedYes || votedNo || seat.onBreak
    ? '#FFFFFF'
    : seat.speaking
      ? colors.greenDeep
      : colors.ink;

  const flagH = Math.max(11, Math.round(size * 0.28));
  const labelSize = size < 50 ? 8 : 9;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, { toValue: 0.9, useNativeDriver: true, speed: 40 }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: seat.speaking ? 1.04 : 1, useNativeDriver: true, speed: 40 }).start()}
      style={{ width: size, height: size }}
    >
      <Animated.View style={{
        width: size,
        height: size,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        transform: [{ scale }],
        backgroundColor,
        borderWidth: seat.mine ? 2 : 0,
        borderColor: colors.greenDeep,
      }}>
        {seat.iso2 ? <Flag iso2={seat.iso2} height={flagH} /> : null}
        <T size={labelSize} weight="semi" color={textColor}>{seat.iso2 || seat.label}</T>
      </Animated.View>
    </Pressable>
  );
}

export function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginEnd: 12, marginBottom: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, marginEnd: 6 }} />
      <T size={12} color={colors.muted}>{label}</T>
    </View>
  );
}

export function LiveSessionCountdown({
  endsAt,
  fill,
  n,
  prominent = false,
  onExpired,
}: {
  endsAt?: string | null;
  fill: ReturnType<typeof useI18n>['fill'];
  n: ReturnType<typeof useI18n>['n'];
  prominent?: boolean;
  onExpired?: () => void;
}) {
  const [left, setLeft] = useState<number | null>(() => (endsAt ? new Date(endsAt).getTime() - Date.now() : null));
  const expiredRef = useRef(false);
  useEffect(() => {
    expiredRef.current = false;
  }, [endsAt]);
  useEffect(() => {
    if (!endsAt) return;
    const timer = setInterval(() => {
      const next = new Date(endsAt).getTime() - Date.now();
      setLeft(next);
      if (next <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpired?.();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, onExpired]);
  if (!endsAt || left === null) return null;
  const time = n(formatSessionDuration(Math.abs(left)));
  const tone = left <= 0 ? colors.danger : left < 15 * 60_000 ? colors.gold : colors.ok;
  return (
    <T size={prominent ? 26 : 13} weight={prominent ? 'bold' : 'regular'} color={tone} style={{ marginTop: prominent ? 8 : 4, fontVariant: ['tabular-nums'] }}>
      {left <= 0 ? fill('timeOver', { time }) : fill('timeRemaining', { time })}
    </T>
  );
}

function formatSessionDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatClockMs(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function SpeechAudioBar({ item }: { item: SpeechTranscript }) {
  const i18n = useI18n();
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState((item.audioSeconds ?? 0) * 1000);
  const [err, setErr] = useState<string | null>(null);
  const fullUrl = item.audioUrl ? mediaUrl(item.audioUrl) : null;

  useEffect(() => {
    if (!playing || !speechAudio || !fullUrl) return;
    const timer = setInterval(() => {
      void speechAudio.status().then((st) => {
        if (st.uri !== fullUrl) {
          setPlaying(false);
          return;
        }
        setPlaying(st.playing);
        setPositionMs(st.positionMs);
        if (st.durationMs > 0) setDurationMs(st.durationMs);
      }).catch(() => {});
    }, 250);
    return () => clearInterval(timer);
  }, [playing, fullUrl]);

  if (!fullUrl || Platform.OS !== 'android' || !speechAudio) return null;

  async function toggle() {
    if (!speechAudio || !fullUrl) return;
    setErr(null);
    try {
      const st = await speechAudio.status();
      if (st.uri === fullUrl && st.playing) {
        await speechAudio.pause();
        setPlaying(false);
        return;
      }
      if (st.uri === fullUrl && !st.playing && st.durationMs > 0 && st.positionMs < st.durationMs - 200) {
        await speechAudio.resume();
        setPlaying(true);
        return;
      }
      setLoading(true);
      const started = await speechAudio.play(fullUrl, i18n.token);
      if (started.durationMs > 0) setDurationMs(started.durationMs);
      setPositionMs(0);
      setPlaying(true);
    } catch (caught) {
      setErr(caught instanceof Error ? caught.message : 'تعذر تشغيل الصوت');
      setPlaying(false);
    } finally {
      setLoading(false);
    }
  }

  const ratio = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
  const kb = item.audioBytes ? `${Math.max(1, Math.round(item.audioBytes / 1024))} ك.ب` : '';

  return (
    <View style={{
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.ivory,
      borderWidth: 1,
      borderColor: colors.line,
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable
          onPress={() => void toggle()}
          disabled={loading}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: colors.green,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={20} color={colors.ivory} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T size={12} weight="semi" color={colors.greenDeep}>{i18n.t('speechAudio')}</T>
            <T size={11} color={colors.muted}>
              {formatClockMs(positionMs)}{durationMs > 0 ? ` / ${formatClockMs(durationMs)}` : ''}{kb ? ` · ${kb}` : ''}
            </T>
          </View>
          <View style={{ height: 5, borderRadius: 99, backgroundColor: colors.line, marginTop: 6, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', backgroundColor: colors.gold }} />
          </View>
        </View>
      </View>
      {err ? <T size={12} color={colors.danger} style={{ marginTop: 6 }}>{err}</T> : null}
    </View>
  );
}

export function SpeechCard({ item }: { item: SpeechTranscript }) {
  const i18n = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 420, useNativeDriver: true }).start();
  }, [fade]);
  const foreign = item.sourceLanguage !== 'ar';
  const known = item.sourceLanguage === 'ar' || item.sourceLanguage === 'en' || item.sourceLanguage === 'fr' ? item.sourceLanguage : null;
  const languageLabel = known ? i18n.t(`lang_${known}`) : item.sourceLanguage.toUpperCase();
  return (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Named name={i18n.text(item.fullName)} photo={item.photoUrl} iso2={item.iso2} weight="semi" />
          <Badge label={languageLabel} tone={foreign ? 'gold' : 'green'} />
        </View>
        <T size={12} color={colors.muted}>{i18n.when(item.savedAt)}</T>
        <SpeechAudioBar item={item} />
        {item.arabicText ? (
          <T size={16} style={{ marginTop: 10, lineHeight: 28, writingDirection: 'rtl', textAlign: 'right' }}>{item.arabicText}</T>
        ) : (
          <T size={13} color={colors.muted} style={{ marginTop: 10 }}>{i18n.t('arabicPending')}</T>
        )}
        {foreign ? (
          <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
            <T size={12} color={colors.muted}>{i18n.t('originalText')} · {languageLabel}</T>
            <T size={14} color={colors.muted} style={{ marginTop: 4, writingDirection: 'ltr', textAlign: 'left' }}>{item.sourceText}</T>
          </View>
        ) : null}
      </Card>
    </Animated.View>
  );
}

