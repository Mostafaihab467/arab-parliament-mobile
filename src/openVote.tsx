import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { asList } from './format';
import { castVoteIdFromHome, fetchHome, fetchSessionVotes, invalidateHomeCache, liveSessionIdFromHome } from './homeCache';
import { useLiveRefresh } from './live';
import { useI18n } from './session';
import type { Vote } from './types';

type OpenVoteCtx = {
  openVoteId: string | null;
  refresh: (force?: boolean) => Promise<void>;
};

const Ctx = createContext<OpenVoteCtx>({ openVoteId: null, refresh: async () => undefined });

export function OpenVoteProvider({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const [openVoteId, setOpenVoteId] = useState<string | null>(null);

  const refresh = useCallback(async (force = false) => {
    try {
      const home = await fetchHome(force);
      const castId = castVoteIdFromHome(home);
      if (castId) {
        setOpenVoteId(castId);
        return;
      }
      const pending = (home.waiting ?? []).find((item) => item.voteId && item.kind !== 'closeVote');
      if (pending?.voteId) {
        const vote = await api<Vote>(`/votes/${pending.voteId}`);
        if (vote.state === 'open') {
          setOpenVoteId(vote.id);
          return;
        }
      }
      const sessionId = liveSessionIdFromHome(home);
      if (sessionId) {
        const votes = await fetchSessionVotes(sessionId, force);
        const open = votes.find((row) => row.state === 'open');
        setOpenVoteId(open?.id ?? null);
        return;
      }
      setOpenVoteId(null);
    } catch {
      setOpenVoteId(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useLiveRefresh(i18n.token, (name) => {
    if (
      name === 'vote.opened'
      || name === 'vote.closed'
      || name === 'vote.progress'
      || name === 'session.changed'
      || name === 'hub.reconnected'
      || name === 'app.active'
    ) {
      invalidateHomeCache();
      void refresh(true);
    }
  });

  const value = useMemo(() => ({ openVoteId, refresh }), [openVoteId, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOpenVote() {
  return useContext(Ctx);
}