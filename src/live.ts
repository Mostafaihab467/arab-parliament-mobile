import { useEffect, useRef } from 'react';

import { AppState, type AppStateStatus } from 'react-native';

import {

  HubConnection,

  HubConnectionBuilder,

  HubConnectionState,

  HttpTransportType,

} from '@microsoft/signalr';

import { hubUrl } from './api';

import { presentNotice } from './push';



const EVENTS = [

  'attendance.updated',

  'quorum.changed',

  'queue.updated',

  'floor.started',

  'floor.ended',

  'session.changed',
  'session.opened',
  'session.ended',

  'vote.opened',

  'vote.progress',

  'vote.closed',

  'transcript.saved',

  'break.updated',

];



const EVENTS_WITH_NOTICE = [...EVENTS, 'notification.created'];



export type LiveEventPayload = {

  liveSessionId?: string;

  state?: string;

  meetingId?: string;

};



export type LiveEventName =
  | (typeof EVENTS_WITH_NOTICE)[number]
  | 'hub.reconnected'
  | 'hub.reconnecting'
  | 'app.active';



type Listener = (name: LiveEventName, payload?: LiveEventPayload) => void;



let connection: HubConnection | null = null;

let activeToken: string | null = null;

let starting: Promise<void> | null = null;

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

let hasConnectedOnce = false;

let lastHubErrorLog = 0;

const listeners = new Set<Listener>();

let appStateHooked = false;



function emit(name: LiveEventName, payload?: LiveEventPayload) {

  for (const listener of listeners) listener(name, payload);

}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(token: string) {
  if (reconnectTimer || activeToken !== token || AppState.currentState !== 'active') return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (activeToken === token) void ensureHub(token).catch(() => undefined);
  }, 3000);
}

export async function stopLiveHub(): Promise<void> {
  clearReconnectTimer();
  activeToken = null;
  hasConnectedOnce = false;
  if (connection) {
    try {
      await connection.stop();
    } catch {
      /* ignore */
    }
    connection = null;
  }
}



function hookAppState() {

  if (appStateHooked) return;

  appStateHooked = true;

  AppState.addEventListener('change', (state: AppStateStatus) => {

    if (state === 'active' && activeToken) {

      void ensureHub(activeToken)

        .then(() => emit('app.active'))

        .catch(() => emit('app.active'));

    }

  });

}



export function warmLiveHub(token: string): Promise<void> {
  return ensureHub(token).catch(() => undefined);
}

async function ensureHub(token: string): Promise<void> {

  hookAppState();

  if (

    connection

    && activeToken === token

    && (connection.state === HubConnectionState.Connected || connection.state === HubConnectionState.Connecting)

  ) {

    return;

  }

  if (starting) {

    await starting;

    if (connection?.state === HubConnectionState.Connected && activeToken === token) return;

  }

  if (connection) {

    try {

      await connection.stop();

    } catch {

      /* ignore */

    }

    connection = null;

  }

  activeToken = token;
  clearReconnectTimer();

  const hub = new HubConnectionBuilder()

    .withUrl(hubUrl(), {

      accessTokenFactory: () => activeToken ?? token,

      // WebSockets first; long-polling hammers the API (auth + DB on every poll).

      transport: HttpTransportType.WebSockets | HttpTransportType.ServerSentEvents,

    })

    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])

    .build();

  for (const name of EVENTS_WITH_NOTICE) {

    hub.on(name, (payload: LiveEventPayload) => {

      emit(name, payload);

      if (name === 'notification.created') void presentNotice(payload);

    });

  }

  hub.onreconnecting(() => emit('hub.reconnecting'));

  hub.onreconnected(() => emit('hub.reconnected'));

  hub.onclose(() => {

    scheduleReconnect(token);

  });

  connection = hub;

  starting = hub.start().then(() => {

    starting = null;
    if (hasConnectedOnce) emit('hub.reconnected');
    hasConnectedOnce = true;

  }).catch((error) => {

    starting = null;

    if (connection === hub) connection = null;

    if (__DEV__) {
      const now = Date.now();
      const offline =
        error instanceof Error
        && (error.message.includes('ConnectException') || error.message.includes('Failed to connect'));
      if (!offline || now - lastHubErrorLog > 15000) {
        lastHubErrorLog = now;
        console.warn(
          '[live] hub unreachable — is the API running on',
          hubUrl().replace(/\/live$/, ''),
          offline ? '(retrying)' : error,
        );
      }
    }

    scheduleReconnect(token);

    throw error;

  });

  await starting;

}



export function useLiveRefresh(

  token: string | null,

  onEvent: (name?: LiveEventName, payload?: LiveEventPayload) => void,

  debounceMs = 600,

) {

  const saved = useRef(onEvent);

  saved.current = onEvent;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);



  useEffect(() => {

    if (!token) return;

    const wrapped: Listener = (name, payload) => {

      const run = () => saved.current(name, payload);

      if (
        debounceMs <= 0
        || name === 'session.ended'
        || name === 'session.opened'
        || (name === 'session.changed' && (payload?.state === 'closed' || payload?.state === 'open' || payload?.state === 'suspended'))
      ) {

        run();

        return;

      }

      if (debounceRef.current) clearTimeout(debounceRef.current);

      debounceRef.current = setTimeout(() => {

        debounceRef.current = null;

        run();

      }, debounceMs);

    };

    listeners.add(wrapped);

    void ensureHub(token).catch(() => undefined);

    return () => {

      listeners.delete(wrapped);

      if (debounceRef.current) clearTimeout(debounceRef.current);

    };

  }, [token, debounceMs]);

}


