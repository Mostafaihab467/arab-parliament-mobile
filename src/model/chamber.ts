import type { I18nText, Meeting, VoteSummary } from './core';

export type DocumentSessionGroup = {
  liveSessionId: string;
  meetingId: string;
  meetingTitle: I18nText;
  sittingNo: number;
  sessionState: string;
  openedAt: string | null;
  closedAt: string | null;
  scheduledStartsAt?: string | null;
  scheduledEndsAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  documents: DocumentRow[];
};

export type DocumentRow = {
  id: string;
  kind: string;
  title: I18nText;
  referenceNo: string | null;
  createdAt: string | null;
  level: number;
  classificationName: I18nText;
  watermark: boolean;
  hasFile?: boolean;
};

export type DocumentDetail = DocumentRow & {
  version: {
    id: string;
    versionNo: number;
    language: string | null;
    mimeType: string | null;
    sizeBytes: number;
    scanStatus: string | null;
    text: string | null;
  } | null;
};

export type LiveSession = {
  id: string;
  meetingId: string;
  meetingTitle: I18nText;
  state: string;
  sittingNo: number;
  openedAt: string | null;
  scheduledStartsAt?: string | null;
  scheduledEndsAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  quorumBase: number;
  quorumRequired: number;
  present: number;
  hasQuorum: boolean;
  rule: { sourceRef: string; verified: boolean; numerator: number; denominator: number; strictlyMore: boolean } | null;
  myInviteeId: string | null;
  myAttendance: string | null;
};

export type SpeechTranscript = {
  id: string;
  floorTurnId: string;
  fullName: I18nText;
  photoUrl?: string | null;
  iso2: string | null;
  sourceLanguage: string;
  sourceText: string;
  arabicText: string | null;
  translationEngine: string | null;
  audioUrl?: string | null;
  audioMime?: string | null;
  audioSeconds?: number | null;
  audioBytes?: number | null;
  startedAt: string;
  endedAt: string | null;
  savedAt: string;
  mine: boolean;
};

export type BreakRequest = {
  id: string;
  liveSessionId: string;
  inviteeId: string;
  membershipId: string | null;
  fullName: I18nText;
  photoUrl?: string | null;
  iso2: string | null;
  reason: string | null;
  status: 'requested' | 'approved' | 'declined' | 'returned' | 'cancelled';
  requestedAt: string;
  decidedAt: string | null;
  returnedAt: string | null;
  maxMinutes?: number | null;
  mine: boolean;
};

export type FloorState = {
  floor: { id: string; fullName: I18nText; photoUrl?: string | null; iso2?: string | null; allottedSeconds: number; startedAt: string; mine?: boolean } | null;
  queue: {
    id: string;
    kind: string;
    status: string;
    rank: number;
    requestedAt: string;
    fullName: I18nText;
    photoUrl?: string | null;
    iso2: string | null;
    mine?: boolean;
  }[];
};

export type Seat = {
  label: string;
  x: number;
  y: number;
  fullName: I18nText;
  photoUrl?: string | null;
  iso2: string | null;
  present: boolean;
  speaking: boolean;
  requested: boolean;
  onBreak?: boolean;
  voteChoice?: string | null;
  mine: boolean;
};

export type NewsItem = {
  id: string;
  kind: string;
  slug: string;
  publishAt: string | null;
  title: I18nText;
  blocks: unknown;
};

export type Instrument = {
  id: string;
  kind: string;
  referenceNo: string | null;
  title: I18nText;
  bodyText: string | null;
  status: string;
  submittedOn: string | null;
  responseDueOn: string | null;
  targetName: I18nText;
};

export type Notice = {
  id: string;
  kind: string;
  title: I18nText;
  priority: string;
  createdAt: string;
  refType: string | null;
  refId: string | null;
  readAt: string | null;
};

export type RootStackParamList = {
  Login: undefined;
  Tabs: { screen?: keyof TabParamList; params?: TabParamList[keyof TabParamList] } | undefined;
  Meeting: { id: string };
  Live: { sessionId: string; bodyCode?: string | null; sittingKind?: string | null; venueName?: string | null; title?: string | null };
  Vote: { id: string };
  Settings: undefined;
  Members: undefined;
  Documents: undefined;
  Member: { id: string };
  Document: { id: string };
  Notifications: undefined;
};

export type TabParamList = {
  Vote: { voteId?: string } | undefined;
  Home: undefined;
  Meetings: undefined;
  Members: undefined;
};

