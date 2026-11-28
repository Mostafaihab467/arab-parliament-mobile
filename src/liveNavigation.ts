import { CommonActions } from '@react-navigation/native';

import { navigationRef } from './push';



type SessionEvent = { liveSessionId?: string; state?: string };



/** Keep the member out of the chamber UI when admins close or replace the sitting. */

export function syncLiveRoute(payload: SessionEvent | undefined, member: boolean) {

  if (!member || !navigationRef.isReady()) return;

  const route = navigationRef.getCurrentRoute();

  if (route?.name !== 'Live') return;

  const sessionId = (route.params as { sessionId?: string } | undefined)?.sessionId;

  if (!sessionId || !payload?.liveSessionId) return;



  const same = payload.liveSessionId === sessionId;

  if (same && payload.state === 'closed') {

  if (navigationRef.canGoBack()) navigationRef.goBack();

  else navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Tabs' }] }));

    return;

  }

}


