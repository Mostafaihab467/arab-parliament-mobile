import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { asList } from './format';
import { useLiveRefresh } from './live';
import { useI18n } from './session';
import type { HomePayload, Vote, VoteSummary } from './types';

type OpenVoteCtx = {
  openVoteId: string | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<OpenVoteCtx>({ openVoteId: null, refresh: async () => undefined });

export function OpenVoteProvider({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const [openVoteId, setOpenVoteId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const home = await api<HomePayload>('/home');
      const waitingVote = (home.waiting ?? []).find((item) => item.voteId);
      if (waitingVote?.voteId) {
        const vote = await api<Vote>(`/votes/${waitingVote.voteId}`);
        if (vote.state === 'open') {
          setOpenVoteId(vote.id);
          return;
        }
      }
      const sessionId = home.live?.liveSessionId;
      if (sessionId) {
        const votes = asList<VoteSummary>(await api<VoteSummary[]>(`/sessions/${sessionId}/votes`));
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
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  useLiveRefresh(i18n.token, (name) => {
    if (name === 'vote.opened' || name === 'vote.closed' || name === 'vote.progress' || name === 'session.changed') {
      void refresh();
    }
  });

  const value = useMemo(() => ({ openVoteId, refresh }), [openVoteId, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOpenVote() {
  return useContext(Ctx);
}