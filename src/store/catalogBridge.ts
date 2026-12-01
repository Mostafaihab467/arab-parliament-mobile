import type { HomePayload, VoteSummary } from '../types';

/** Lets the API cache publish into Redux without importing the store (that import cycle crashes startup). */
type CatalogEmit = {
  home?: (home: HomePayload) => void;
  votes?: (sessionId: string, rows: VoteSummary[]) => void;
  clear?: () => void;
};

let emit: CatalogEmit = {};

export function bindCatalog(next: CatalogEmit) {
  emit = next;
}

export function emitHome(home: HomePayload) {
  emit.home?.(home);
}

export function emitVotes(sessionId: string, rows: VoteSummary[]) {
  emit.votes?.(sessionId, rows);
}

export function emitCatalogClear() {
  emit.clear?.();
}
