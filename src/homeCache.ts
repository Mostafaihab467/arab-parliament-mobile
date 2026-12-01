import { api } from './api';
import { asList } from './format';
import { emitHome, emitVotes } from './store/catalogBridge';
import type { HomePayload, VoteSummary } from './types';

const TTL_MS = 2500;

let cached: HomePayload | null = null;
let cachedAt = 0;
let homeInFlight: Promise<HomePayload> | null = null;

const votesCache = new Map<string, { at: number; rows: VoteSummary[] }>();
const votesInFlight = new Map<string, Promise<VoteSummary[]>>();

export function invalidateHomeCache() {
  cached = null;
  cachedAt = 0;
  votesCache.clear();
}

export function liveSessionIdFromHome(home: HomePayload): string | null {
  const fromLive = home.live?.liveSessionId;
  if (fromLive) return fromLive;
  const active = home.sittings?.find((sitting) => sitting.state === 'open' || sitting.state === 'suspended');
  return active?.id ?? home.sittings?.[0]?.id ?? null;
}

export function castVoteIdFromHome(home: HomePayload): string | null {
  return (home.waiting ?? []).find((item) => item.kind === 'castVote' && item.voteId)?.voteId ?? null;
}

/** One in-flight GET /home; joins an in-flight refresh even when force is true. */
export async function fetchHome(force = false): Promise<HomePayload> {
  const now = Date.now();
  if (!force && cached && now - cachedAt < TTL_MS) return cached;
  if (homeInFlight) return homeInFlight;

  homeInFlight = api<HomePayload>('/home')
    .then((data) => {
      cached = data;
      cachedAt = Date.now();
      homeInFlight = null;
      emitHome(data);
      return data;
    })
    .catch((error) => {
      homeInFlight = null;
      throw error;
    });

  return homeInFlight;
}

export async function fetchSessionVotes(sessionId: string, force = false): Promise<VoteSummary[]> {
  const now = Date.now();
  const hit = votesCache.get(sessionId);
  if (!force && hit && now - hit.at < TTL_MS) return hit.rows;

  const pending = votesInFlight.get(sessionId);
  if (pending) return pending;

  const task = api<VoteSummary[]>(`/sessions/${sessionId}/votes`)
    .then((rows) => {
      const list = asList<VoteSummary>(rows);
      votesCache.set(sessionId, { at: Date.now(), rows: list });
      votesInFlight.delete(sessionId);
      emitVotes(sessionId, list);
      return list;
    })
    .catch((error) => {
      votesInFlight.delete(sessionId);
      throw error;
    });

  votesInFlight.set(sessionId, task);
  return task;
}