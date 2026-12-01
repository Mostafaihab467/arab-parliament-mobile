import { useCallback, useEffect, type ReactNode } from 'react';
import { invalidateHomeCache } from './homeCache';
import { useLiveRefresh } from './live';
import { useAppDispatch, useAppSelector } from './store';
import { refreshOpenVote } from './store/openVoteSlice';

export function OpenVoteProvider({ children }: { children: ReactNode }) {
  const token = useAppSelector((state) => state.session.token);
  const dispatch = useAppDispatch();

  const refresh = useCallback(async (force = false) => {
    await dispatch(refreshOpenVote(force));
  }, [dispatch]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useLiveRefresh(token, (name) => {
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

  return children;
}

export function useOpenVote() {
  const openVoteId = useAppSelector((state) => state.openVote.id);
  const dispatch = useAppDispatch();
  const refresh = useCallback(async (force = false) => {
    await dispatch(refreshOpenVote(force));
  }, [dispatch]);
  return { openVoteId, refresh };
}
