import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type {
  Body, BreakRequest, BureauSeat, CirculatedProgramme, DocumentSessionGroup, FloorState,
  HomePayload, Meeting, MeetingDetail, Member, MemberDetail, NewsItem, Notice, Seat,
  SpeechTranscript, StateRow, Vote, VoteSummary, LiveSession,
} from '../types';

/** Last live-desk payload for a sitting. Re-entering the hall paints this instead of an empty screen. */
export type DeskSnapshot = {
  session: LiveSession;
  meetingEndsAt: string | null;
  meetingStartsAt: string | null;
  hallVenue: string | null;
  floor: FloorState | null;
  seats: Seat[];
  votes: VoteSummary[];
  breaks: BreakRequest[];
  speeches: SpeechTranscript[];
};

type CatalogState = {
  home: HomePayload | null;
  news: NewsItem[];
  homeError: string | null;
  meetings: Meeting[] | null;
  programmes: CirculatedProgramme[];
  rosters: Record<string, Member[]>;
  states: StateRow[];
  bodies: Body[] | null;
  bureau: BureauSeat[] | null;
  memberById: Record<string, MemberDetail>;
  notices: Notice[] | null;
  noticesError: string | null;
  documents: DocumentSessionGroup[] | null;
  documentsError: string | null;
  sessionVotes: Record<string, VoteSummary[]>;
  voteById: Record<string, Vote>;
  meetingById: Record<string, MeetingDetail>;
  desks: Record<string, DeskSnapshot>;
};

const initialState: CatalogState = {
  home: null,
  news: [],
  homeError: null,
  meetings: null,
  programmes: [],
  rosters: {},
  states: [],
  bodies: null,
  bureau: null,
  memberById: {},
  notices: null,
  noticesError: null,
  documents: null,
  documentsError: null,
  sessionVotes: {},
  voteById: {},
  meetingById: {},
  desks: {},
};

export function rosterKey(state: string | null, query: string) {
  return `${state ?? ''}|${query.trim()}`;
}

const catalogSlice = createSlice({
  name: 'catalog',
  initialState,
  reducers: {
    homeSaved(state, action: PayloadAction<HomePayload>) {
      state.home = action.payload;
      state.homeError = null;
    },
    newsSaved(state, action: PayloadAction<NewsItem[]>) {
      state.news = action.payload;
    },
    homeFailed(state, action: PayloadAction<string>) {
      state.homeError = action.payload;
    },
    meetingsSaved(state, action: PayloadAction<{ rows: Meeting[]; programmes: CirculatedProgramme[] }>) {
      state.meetings = action.payload.rows;
      state.programmes = action.payload.programmes;
    },
    rosterSaved(state, action: PayloadAction<{ key: string; rows: Member[] }>) {
      state.rosters[action.payload.key] = action.payload.rows;
    },
    statesSaved(state, action: PayloadAction<StateRow[]>) {
      state.states = action.payload;
    },
    bodiesSaved(state, action: PayloadAction<Body[]>) {
      state.bodies = action.payload;
    },
    bureauSaved(state, action: PayloadAction<BureauSeat[]>) {
      state.bureau = action.payload;
    },
    memberSaved(state, action: PayloadAction<MemberDetail>) {
      state.memberById[action.payload.membershipId] = action.payload;
    },
    noticesSaved(state, action: PayloadAction<Notice[]>) {
      state.notices = action.payload;
      state.noticesError = null;
    },
    noticesFailed(state, action: PayloadAction<string>) {
      state.noticesError = action.payload;
    },
    documentsSaved(state, action: PayloadAction<DocumentSessionGroup[]>) {
      state.documents = action.payload;
      state.documentsError = null;
    },
    documentsFailed(state, action: PayloadAction<string>) {
      state.documentsError = action.payload;
    },
    sessionVotesSaved(state, action: PayloadAction<{ sessionId: string; rows: VoteSummary[] }>) {
      state.sessionVotes[action.payload.sessionId] = action.payload.rows;
    },
    voteSaved(state, action: PayloadAction<Vote>) {
      state.voteById[action.payload.id] = action.payload;
    },
    meetingDetailSaved(state, action: PayloadAction<MeetingDetail>) {
      state.meetingById[action.payload.id] = action.payload;
    },
    deskSaved(state, action: PayloadAction<{ id: string; desk: DeskSnapshot }>) {
      state.desks[action.payload.id] = action.payload.desk;
    },
    catalogCleared() {
      return initialState;
    },
  },
});

export const {
  homeSaved, newsSaved, homeFailed, meetingsSaved, rosterSaved, statesSaved, bodiesSaved, bureauSaved,
  memberSaved, noticesSaved, noticesFailed, documentsSaved, documentsFailed, sessionVotesSaved,
  voteSaved, meetingDetailSaved, deskSaved, catalogCleared,
} = catalogSlice.actions;

export const catalogReducer = catalogSlice.reducer;
