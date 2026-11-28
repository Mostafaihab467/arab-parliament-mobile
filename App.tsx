import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold, useFonts } from '@expo-google-fonts/cairo';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StatusBar, Text, useWindowDimensions, View } from 'react-native';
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
import { MoreScreen } from './src/screens/MoreScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { VoteScreen } from './src/screens/VoteScreen';
import { SplashOverlay } from './src/splash';
import { colors } from './src/theme';
import type { RootStackParamList, TabParamList } from './src/types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.ivory,
    card: colors.green,
    primary: colors.gold,
    text: colors.ivory,
    border: colors.greenDeep,
    notification: colors.gold,
  },
};

function Tabs() {
  const { t, fontsReady } = useI18n();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const tablet = Math.min(window.width, window.height) >= 600;
  const top = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0);
  const label = (key: 'home' | 'meetings' | 'members' | 'documents' | 'more') => ({
    tabBarLabel: t(key),
    tabBarLabelStyle: { fontFamily: fontsReady ? 'Cairo_600SemiBold' : undefined, fontSize: tablet ? 13 : 11 },
  });
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: colors.ivory,
          paddingTop: top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.line,
          height: (tablet ? 64 : 56) + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 6,
          paddingHorizontal: tablet ? 28 : 0,
        },
        tabBarItemStyle: tablet ? { paddingVertical: 4 } : undefined,
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ ...label('home'), tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} /> }} />
      <Tab.Screen name="Meetings" component={MeetingsScreen} options={{ ...label('meetings'), tabBarIcon: ({ color, size }) => <Ionicons name="calendar" color={color} size={size} /> }} />
      <Tab.Screen name="Members" component={MembersScreen} options={{ ...label('members'), tabBarIcon: ({ color, size }) => <Ionicons name="people" color={color} size={size} /> }} />
      <Tab.Screen name="Documents" component={DocumentsScreen} options={{ ...label('documents'), tabBarIcon: ({ color, size }) => <Ionicons name="documents" color={color} size={size} /> }} />
      <Tab.Screen name="More" component={MoreScreen} options={{ ...label('more'), tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal" color={color} size={size} /> }} />
    </Tab.Navigator>
  );
}

function InboxLink() {
  const i18n = useI18n();
  const member = Boolean(i18n.user?.membershipId) && !i18n.can('meetings.manage') && !i18n.can('attendance.manage');
  useLiveRefresh(i18n.token, (name, payload) => {
    if (name === 'session.changed') syncLiveRoute(payload, member);
  });
  return null;
}

function Root() {
  const { ready, user, locale } = useI18n();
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
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ivory, padding: 24 }}>
        <ActivityIndicator color={colors.green} />
        {__DEV__ ? <Text style={{ marginTop: 12, color: colors.muted, textAlign: 'center' }}>{apiBaseUrl}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
      {user ? <InboxLink /> : null}
      <NavigationContainer ref={navigationRef} theme={navigationTheme}>
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: colors.green },
            headerTintColor: colors.ivory,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.ivory },
            statusBarStyle: 'light',
            statusBarTranslucent: true,
          }}
        >
          {user ? (
            <>
              <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false, statusBarStyle: 'dark' }} />
              <Stack.Screen name="Meeting" component={MeetingScreen} />
              <Stack.Screen name="Live" component={LiveScreen} />
              <Stack.Screen name="Vote" component={VoteScreen} />
              <Stack.Screen name="Member" component={MemberScreen} />
              <Stack.Screen name="Document" component={DocumentScreen} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} />
            </>
          ) : (
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false, statusBarStyle: 'light' }} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </View>
  );
}

export default function App() {
  const [loaded, error] = useFonts({ Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold });
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <SessionProvider fontsReady={loaded}>
        <View style={{ flex: 1, backgroundColor: colors.greenDeep }}>
          {splashDone ? (loaded || error ? <Root /> : null) : <SplashOverlay onDone={finishSplash} />}
        </View>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
