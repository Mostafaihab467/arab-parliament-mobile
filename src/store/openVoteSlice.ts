import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api } from '../api';
import { asList } from '../format';
import { castVoteIdFromHome, fetchHome, fetchSessionVotes, liveSessionIdFromHome } from '../homeCache';
import type { Vote } from '../types';

/** Which open ballot the member should see. Returns null when none is open. */
export const refreshOpenVote = createAsyncThunk('openVote/refresh', async (force: boolean) => {
  try {
    const home = await fetchHome(force);
    const castId = castVoteIdFromHome(home);
    if (castId) return castId;
    const pending = (home.waiting ?? []).find((item) => item.voteId && item.kind !== 'closeVote');
    if (pending?.voteId) {
      const vote = await api<Vote>(`/votes/${pending.voteId}`);
      if (vote.state === 'open') return vote.id;
    }
    const sessionId = liveSessionIdFromHome(home);
    if (sessionId) {
      const votes = await fetchSessionVotes(sessionId, force);
      return votes.find((row) => row.state === 'open')?.id ?? null;
    }
    return null;
  } catch {
    return null;
  }
});

const openVoteSlice = createSlice({
  name: 'openVote',
  initialState: { id: null as string | null },
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(refreshOpenVote.fulfilled, (state, action) => {
      state.id = action.payload;
    });
  },
});

export const openVoteReducer = openVoteSlice.reducer;
