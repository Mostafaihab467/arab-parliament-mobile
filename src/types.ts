export type Locale = 'ar' | 'en' | 'fr';
export type I18nText = Partial<Record<Locale | string, string>> | string | null;

export type User = {
  id: string;
  personId: string;
  fullName: I18nText;
  honorific: I18nText;
  biography: I18nText;
  locale: string;
  theme: string;
  arabicIndicNumerals: boolean;
  membershipId: string | null;
  memberNumber: string | null;
  state: { iso2: string; name: I18nText } | null;
  roles: string[];
  permissions: string[];
  demoAccount: boolean;
  synthetic: boolean;
  photoUrl?: string | null;
};

export type CirculatedProgramme = {
  id: string;
  versionNo: number;
  annualSessionId: string;
  sessionNumber: number;
  sessionKind: string;
  meetings: {
    id: string;
    title: I18nText;
    status: string;
    startsAt: string | null;
    endsAt: string | null;
    bodyCode: string;
    bodyName: I18nText;
    venueCity: string | null;
    invited: boolean;
  }[];
};

export type Meeting = {
  id: string;
  title: I18nText;
  status: string;
  statusName: I18nText;
  sittingKind: string | null;
  isPublic: boolean;
  startsAt: string | null;
  endsAt: string | null;
  body: { id: string; code: string; name: I18nText };
  categoryName: I18nText;
  venueName: I18nText;
  venueCity: string | null;
  liveSessionId: string | null;
  liveState: string | null;
  invited?: boolean;
};

export type AgendaDocument = {
  id: string;
  title: I18nText;
  kind: string;
  referenceNo: string | null;
  level: number;
  classificationName: I18nText;
  mimeType?: string | null;
  hasFile?: boolean;
};

export type AgendaItem = {
  id: string;
  position: number;
  title: I18nText;
  itemType: string;
  classification: number;
  speakingSeconds: number | null;
  documents: AgendaDocument[];
};

export type PageResult<T> = { items: T[]; page: number; pageSize: number; total: number };

export type Decision = {
  id: string;
  number: string | null;
  kind: string;
  title: I18nText;
  bodyText?: I18nText;
  committeeText?: string | null;
  status: string;
  adoptedOn: string | null;
  bodyName?: I18nText;
};

export type VoteSummary = {
  id: string;
  question: I18nText;
  state: string;
  voteType: string;
  isSecret: boolean;
  purpose: string;
  liveResults: boolean;
  liveSessionId: string | null;
  yesCount?: number;
  noCount?: number;
  abstainCount?: number;
  openedAt?: string | null;
  closesAt?: string | null;
  durationSeconds?: number | null;
};

export type Vote = VoteSummary & {
  openedAt: string | null;
  closedAt: string | null;
  closesAt?: string | null;
  eligibleCount: number | null;
  options: { code: string; label: I18nText; position: number }[];
  mine: { voted: boolean; optionCode: string | null };
  result: {
    ballotsCast: number;
    baseCount: number;
    required: number;
    tally: Record<string, number> | null;
    outcome: string | null;
  } | null;
};

export type MeetingDetail = Meeting & {
  agenda: { id: string; versionNo: number; status: string; items: AgendaItem[] } | null;
  decisions: Decision[];
  votes: VoteSummary[];
  myAttendance?: string | null;
  myApology?: { status: string; reason: string | null; submittedAt: string } | null;
};

export type Waiting = {
  kind: string;
  sessionId?: string;
  voteId?: string;
  question?: I18nText;
  count?: number;
  items?: { id: string; action: I18nText; status: string; dueOn: string | null }[];
};

export type Sitting = {
  id: string;
  state: string;
  sittingNo: number;
  meetingId: string;
  title: I18nText;
  bodyCode: string;
  bodyName: I18nText;
  venueName: I18nText;
  venueCity: string | null;
  scheduledStartsAt?: string | null;
  scheduledEndsAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  present: number;
  quorumBase: number;
  quorumRequired: number;
  hasQuorum: boolean;
  invited?: boolean;
  occupiedElsewhere?: boolean;
};

export type HomePayload = {
  live: Meeting | null;
  sittings?: Sitting[];
  next: Meeting | null;
  stats: {
    members: number;
    states: number;
    present: number | null;
    quorumRequired: number | null;
    hasQuorum: boolean | null;
  };
  unread: number;
  waiting: Waiting[];
  decisions: Decision[];
  flags: Flag[];
};

export type Flag = { code: string; enabled: boolean; prerequisite: string | null };

export type MemberOffice = {
  code?: string;
  name?: I18nText;
  body?: I18nText;
  seatNo?: number | null;
};

export type Member = {
  membershipId: string;
  memberNumber: string;
  fullName: I18nText;
  photoUrl?: string | null;
  honorific: I18nText;
  gender?: string | null;
  biography?: I18nText;
  iso2: string;
  stateName: I18nText;
  synthetic: boolean;
  offices: MemberOffice[];
  committees?: string[];
};

export type MemberDetail = Omit<Member, 'committees'> & {
  committees: { id: string; code: string; kind: string; name: I18nText }[];
};

export type BodyOffice = {
  membershipId: string;
  name: I18nText;
  photoUrl?: string | null;
  office: string;
  officeName: I18nText;
  seatNo: number | null;
  iso2: string;
};

export type Body = {
  id: string;
  kind: string;
  code: string;
  name: I18nText;
  mandate: I18nText;
  memberCount: number;
  offices: BodyOffice[];
};

export type BureauSeat = {
  membershipId: string;
  fullName: I18nText;
  photoUrl?: string | null;
  officeCode: string;
  officeName: I18nText;
  bodyName: I18nText;
  seatNo: number | null;
  iso2: string;
  stateName: I18nText;
  synthetic: boolean;
};

export type StateRow = { iso2: string; name: I18nText; seats: number };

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
