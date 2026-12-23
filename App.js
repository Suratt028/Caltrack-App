import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native'; // เพิ่ม Platform
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { AppProvider, useApp } from './src/context/AppContext';
import { persistOptions, queryClient, wireNativeQueryManagers } from './src/data/queryClient';
import { useProfile } from './src/data/useUserData';
import { FONT_ASSETS } from './src/theme/fonts';
import AuthScreen from './src/screens/AuthScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import OfflineState from './src/components/OfflineState';
import PrimaryButton from './src/components/PrimaryButton';
import AlertHost from './src/components/AlertHost';
import RootNavigator from './src/navigation/RootNavigator';
import AdminScreen from './src/screens/Admin/AdminScreen';
import { colors } from './src/theme/colors';
import styles from './src/style/AppStyles';

wireNativeQueryManagers();

function Gate() {
  const { isLoading: isSessionLoading, user, logout } = useApp();
  const { profile, isProfileLoading, isProfileUnavailable, retryProfile } = useProfile();
  // Signed in but the profile is still on its first fetch: wait instead of
  // flashing onboarding.
  const isLoading = isSessionLoading || (Boolean(user) && isProfileLoading);

  // Web only: native has no window.location.
  const [pathname, setPathname] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
      return window.location.pathname;
    }
    return '/';
  });

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handlePopState = () => setPathname(window.location?.pathname || '/');
      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
    }
  }, []);

  // Keep direct auth URLs from being interpreted as app tab routes after login.
  useEffect(() => {
    if (
      Platform.OS === 'web' &&
      user &&
      (pathname === '/login' || pathname === '/register') &&
      typeof window !== 'undefined'
    ) {
      window.history.replaceState({}, '', '/');
      setPathname('/');
    }
  }, [user, pathname]);

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // Admins get the console; on web /admin also opens it (with its own sign-in).
  if (user?.role === 'admin' || (Platform.OS === 'web' && pathname.startsWith('/admin'))) {
    return <AdminScreen />;
  }
  if (!user) return <AuthScreen />;
  if (isProfileUnavailable) {
    // Not onboarding: finishing it here would overwrite the profile we couldn't load.
    return (
      <View style={[styles.loading, { padding: 24, gap: 12 }]}>
        <OfflineState message="โหลดโปรไฟล์ของคุณไม่สำเร็จ ข้อมูลเดิมยังอยู่ ลองใหม่อีกครั้ง" onRetry={() => retryProfile()} />
        <PrimaryButton title="ออกจากระบบ" variant="outline" onPress={logout} />
      </View>
    );
  }
  return profile ? <RootNavigator /> : <OnboardingScreen />;
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

  // Keep the splash/loading state until Noto Sans Thai is ready (or has failed,
  // in which case we fall back to the platform font rather than blocking).
  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <AppProvider>
          <StatusBar style="dark" />
          <Gate />
          {Platform.OS === 'web' && <AlertHost />}
        </AppProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}