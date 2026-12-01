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
