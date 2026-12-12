import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme, View } from 'react-native';

import '@/services/backgroundLocation';
import '@/services/notifications';
import { checkAndApplyOtaUpdate } from '@/services/updates';

import AppTabs from '@/components/app-tabs';
import { LoginScreen } from '@/components/LoginScreen';
import { DriverProvider, useDriver } from '@/context/DriverContext';

SplashScreen.preventAutoHideAsync();

function RootGate() {
  const { isBootstrapping, user } = useDriver();

  useEffect(() => {
    if (!isBootstrapping) {
      SplashScreen.hideAsync().catch(() => {});
      void checkAndApplyOtaUpdate();
    }
  }, [isBootstrapping]);

  if (isBootstrapping) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return <AppTabs />;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <DriverProvider>
        <RootGate />
      </DriverProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
