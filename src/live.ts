import { useEffect, useRef } from 'react';
import { HubConnectionBuilder } from '@microsoft/signalr';
import { hubUrl } from './api';
import { presentNotice } from './push';

const EVENTS = [
  'attendance.updated',
  'quorum.changed',
  'queue.updated',
  'floor.started',
  'floor.ended',
  'session.changed',
  'vote.opened',
  'vote.progress',
  'vote.closed',
  'transcript.saved',
  'break.updated',
];

const EVENTS_WITH_NOTICE = [...EVENTS, 'notification.created'];

export function useLiveRefresh(token: string | null, onEvent: (name?: string) => void) {
  const saved = useRef(onEvent);
  saved.current = onEvent;

  useEffect(() => {
    if (!token) return;
    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => token })
      .withAutomaticReconnect()
      .build();
    for (const name of EVENTS_WITH_NOTICE) {
      connection.on(name, (payload: unknown) => {
        saved.current(name);
        if (name === 'notification.created') void presentNotice(payload);
      });
    }
    void connection.start().catch((error) => {
      if (__DEV__) console.error('[live]', error);
    });
    return () => {
      void connection.stop();
    };
  }, [token]);
}
