import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { Component, useEffect } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';

import '@/services/backgroundLocation';
import '@/services/notifications';
import { checkAndApplyOtaUpdate } from '@/services/updates';

import AppTabs from '@/components/app-tabs';
import { LoginScreen } from '@/components/LoginScreen';
import { ServerWakeUp } from '@/components/ServerWakeUp';
import { DriverProvider, useDriver } from '@/context/DriverContext';

const SPLASH_FALLBACK_HIDE_MS = 4000;

try {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
} catch {
  // Ignore if native splash screen is unavailable
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class StartupErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected startup error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    if (__DEV__) console.warn('[StartupErrorBoundary]', error);
    void SplashScreen.hideAsync().catch(() => {});
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorMessage}>{this.state.message}</Text>
          <Pressable onPress={this.handleRetry} style={styles.retryBtn}>
            <Text style={styles.retryText}>Try Again</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

function RootGate() {
  const { isBootstrapping, user } = useDriver();

  useEffect(() => {
    if (!isBootstrapping) {
      void SplashScreen.hideAsync().catch(() => {});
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

  useEffect(() => {
    const timer = setTimeout(() => {
      void SplashScreen.hideAsync().catch(() => {});
    }, SPLASH_FALLBACK_HIDE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <StartupErrorBoundary>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <ServerWakeUp>
          <DriverProvider>
            <RootGate />
          </DriverProvider>
        </ServerWakeUp>
      </ThemeProvider>
    </StartupErrorBoundary>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    flex: 1,
    backgroundColor: '#090D16',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    color: '#F9FAFB',
    fontSize: 20,
    fontWeight: '800',
  },
  errorMessage: {
    color: '#9CA3AF',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: '#2563EB',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
