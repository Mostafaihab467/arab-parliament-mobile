import { NavigationContainer, DefaultTheme, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, useFonts } from '@expo-google-fonts/cairo';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, Text, useWindowDimensions, View } from 'react-native';
import { useLiveRefresh } from './src/live';
import { syncLiveRoute } from './src/liveNavigation';
import { markAlertsClosed, markAlertsOpen, navigationRef, registerPush, useNotificationOpen } from './src/push';
import { apiBaseUrl } from './src/api';
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SessionProvider, useI18n } from './src/session';
import { DocumentScreen, DocumentsScreen } from './src/screens/DocumentsScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LiveScreen } from './src/screens/LiveScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { MeetingScreen, MeetingsScreen } from './src/screens/MeetingsScreen';
import { MemberScreen, MembersScreen } from './src/screens/MembersScreen';
import { MembersTabScreen } from './src/screens/MembersTabScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { VoteScreen } from './src/screens/VoteScreen';
import { VoteTabScreen } from './src/screens/VoteTabScreen';
import { SplashOverlay } from './src/splash';
import { SharedTransitionBoundary } from 'react-native-reanimated';
import { MainTabBar } from './src/MainTabBar';
import { TabShell } from './src/TabShell';
import { OpenVoteProvider, useOpenVote } from './src/openVote';
import { TabBitmapIcon, VoteTabIcon } from './src/ui';
import { Provider } from 'react-redux';
import { store, useAppDispatch } from './src/store';
import { bindCatalog } from './src/store/catalogBridge';
import { catalogCleared, homeSaved, sessionVotesSaved } from './src/store/catalogSlice';
import { PlaceholderScreen } from './src/ui';
import { colors } from './src/theme';
import { ThemeProvider, useTheme } from './src/themeMode';
import type { RootStackParamList, TabParamList } from './src/types';

const Stack = createNativeStackNavigator<RootStackParamList>();

function ScreenBoundary({ children }: { children: ReactNode }) {
  useTheme();
  const isFocused = useIsFocused();
  const navigation = useNavigation();
  const route = useRoute();
  const state = navigation.getState();
  const routeIndex = state?.routes.findIndex((item) => item.key === route.key) ?? -1;
  // A push blurs this screen before the hall screen exists. Keeping the covered
  // screen active lets the photo leave the card. A pop drops the hall screen
  // immediately, so the card underneath becomes the only active boundary.
  const covered = state?.type === 'stack' && routeIndex >= 0 && routeIndex < state.index;
  return <SharedTransitionBoundary isActive={isFocused || covered}>{children}</SharedTransitionBoundary>;
}
const Tab = createBottomTabNavigator<TabParamList>();

function Tabs() {
  const { t, fontsReady } = useI18n();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const tablet = Math.min(window.width, window.height) >= 600;
  const barH = tablet ? 64 : 56;
  const { openVoteId } = useOpenVote();
  const label = (key: 'vote' | 'liveHall' | 'meetings' | 'members') => ({
    tabBarLabel: t(key),
    tabBarLabelStyle: { fontFamily: fontsReady ? 'Cairo_600SemiBold' : undefined, fontSize: tablet ? 13 : 11 },
  });
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenLayout={({ children }) => <TabShell>{children}</TabShell>}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: colors.canvas,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        tabBarStyle: { display: 'none' },
        tabBarItemStyle: tablet ? { paddingVertical: 4 } : { paddingTop: 4 },
        tabBarIconStyle: { marginBottom: 0 },
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tab.Screen
        name="Vote"
        component={VoteTabScreen}
        options={{
          ...label('vote'),
          tabBarIcon: () => <VoteTabIcon glow={Boolean(openVoteId)} />,
        }}
      />
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ ...label('liveHall'), tabBarIcon: ({ size }) => <TabBitmapIcon name="navMicrophone" size={size + 4} /> }}
      />
      <Tab.Screen
        name="Members"
        component={MembersTabScreen}
        options={label('members')}
      />
      <Tab.Screen
        name="Meetings"
        component={MeetingsScreen}
        options={{ ...label('meetings'), tabBarIcon: ({ size }) => <TabBitmapIcon name="navCalendar" size={size + 4} /> }}
      />
    </Tab.Navigator>
  );
}

function TabsOnly() {
  return <Tabs />;
}

function InboxLink() {
  const i18n = useI18n();
  const member = Boolean(i18n.user?.membershipId) && !i18n.can('meetings.manage') && !i18n.can('attendance.manage');
  useLiveRefresh(i18n.token, (name, payload) => {
    if (name === 'session.changed' || name === 'session.ended') syncLiveRoute(payload, member);
  });
  return null;
}

function Root() {
  const { ready, user, locale } = useI18n();
  const { scheme } = useTheme();
  const navigationTheme = {
    ...DefaultTheme,
    dark: scheme === 'dark',
    colors: {
      ...DefaultTheme.colors,
      background: colors.canvas,
      card: colors.green,
      primary: colors.gold,
      text: colors.ivory,
      border: colors.greenDeep,
      notification: colors.gold,
    },
  };
  useNotificationOpen();
  useEffect(() => {
    if (!user) return;
    void registerPush();
    void markAlertsOpen();
    const beat = setInterval(() => {
      if (AppState.currentState === 'active') void markAlertsOpen();
    }, 5000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void registerPush();
        void markAlertsOpen();
      } else {
        void markAlertsClosed();
      }
    });
    return () => {
      clearInterval(beat);
      sub.remove();
      void markAlertsClosed();
    };
  }, [user]);
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas, justifyContent: 'center' }}>
        <PlaceholderScreen />
        {__DEV__ ? <Text style={{ marginTop: 12, color: colors.muted, textAlign: 'center' }}>{apiBaseUrl}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
      {user ? (
        <OpenVoteProvider>
          <InboxLink />
          <View style={{ flex: 1 }}>
            <NavigationContainer ref={navigationRef} theme={navigationTheme}>
              <Stack.Navigator
                screenLayout={({ children }) => <ScreenBoundary>{children}</ScreenBoundary>}
                screenOptions={{
                  headerStyle: { backgroundColor: colors.green },
                  headerTintColor: colors.ivory,
                  headerShadowVisible: false,
                  contentStyle: { backgroundColor: colors.canvas },
                  statusBarStyle: 'light',
                  statusBarTranslucent: true,
                }}
              >
                <Stack.Screen name="Tabs" component={TabsOnly} options={{ headerShown: false, statusBarStyle: 'light' }} />
                <Stack.Screen name="Vote" component={VoteScreen} options={{ headerShown: false, statusBarStyle: 'light' }} />
                <Stack.Screen name="Settings" component={MoreScreen} options={{ headerShown: false }} />
                <Stack.Screen name="Members" component={MembersScreen} />
                <Stack.Screen name="Documents" component={DocumentsScreen} />
                <Stack.Screen name="Meeting" component={MeetingScreen} />
                <Stack.Screen
                  name="Live"
                  component={LiveScreen}
                  options={{
                    headerShown: false,
                    // A slide draws the new screen over the flying photo. Fade keeps
                    // that photo visible while it moves from the card into the hall.
                    animation: 'fade',
                    animationDuration: 500,
                  }}
                />
                <Stack.Screen name="Member" component={MemberScreen} />
                <Stack.Screen name="Document" component={DocumentScreen} />
                <Stack.Screen name="Notifications" component={NotificationsScreen} />
              </Stack.Navigator>
            </NavigationContainer>
            <MainTabBar />
          </View>
        </OpenVoteProvider>
      ) : (
        <NavigationContainer ref={navigationRef} theme={navigationTheme}>
          <Stack.Navigator screenOptions={{ contentStyle: { backgroundColor: colors.canvas } }}>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false, statusBarStyle: 'light' }} />
          </Stack.Navigator>
        </NavigationContainer>
      )}
    </View>
  );
}

function AppFrame({ splashDone, loaded, onDone }: { splashDone: boolean; loaded: boolean; onDone: () => void }) {
  useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {splashDone ? (loaded ? <Root /> : null) : <SplashOverlay onDone={onDone} />}
    </View>
  );
}

function CatalogBind({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    bindCatalog({
      home: (home) => dispatch(homeSaved(home)),
      votes: (sessionId, rows) => dispatch(sessionVotesSaved({ sessionId, rows })),
      clear: () => dispatch(catalogCleared()),
    });
  }, [dispatch]);
  return children;
}

export default function App() {
  const [loaded, error] = useFonts({ Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold });
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  return (
    <Provider store={store}>
    <CatalogBind>
    <ThemeProvider>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SessionProvider fontsReady={loaded}>
          <AppFrame splashDone={splashDone} loaded={Boolean(loaded || error)} onDone={finishSplash} />
        </SessionProvider>
      </SafeAreaProvider>
    </ThemeProvider>
    </CatalogBind>
    </Provider>
  );
}