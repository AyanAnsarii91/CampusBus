import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';

import { DEFAULT_SERVER_URL } from '@/constants/config';
import { getServerUrl } from '@/services/storage';

const SHOW_DELAY_MS = 2500;
const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_SECONDS = 60;

type WakePhase = 'checking' | 'waking' | 'fading' | 'ready' | 'failed';

function formatElapsed(seconds: number): string {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}s`;
}

export function ServerWakeUp({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const [phase, setPhase] = useState<WakePhase>('checking');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [attemptKey, setAttemptKey] = useState(0);

  const [fadeAnim] = useState(() => new Animated.Value(1));
  const [pulseAnim] = useState(() => new Animated.Value(1));

  const mountedRef = useRef(true);
  const doneRef = useRef(false);
  const startTimeRef = useRef<number>(0);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const palette = isDark
    ? {
        overlay: 'rgba(9, 13, 22, 0.96)',
        card: '#111827',
        border: '#1F2937',
        text: '#F9FAFB',
        muted: '#9CA3AF',
        badgeBg: 'rgba(37, 99, 235, 0.16)',
        badgeBorder: 'rgba(59, 130, 246, 0.35)',
        badgeText: '#60A5FA',
        timerBg: '#0B1220',
        accent: '#2563EB',
        pulse: '#10B981',
        danger: '#EF4444',
        dangerBg: 'rgba(239, 68, 68, 0.14)',
      }
    : {
        overlay: 'rgba(243, 246, 250, 0.96)',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        badgeBg: 'rgba(37, 99, 235, 0.1)',
        badgeBorder: 'rgba(37, 99, 235, 0.25)',
        badgeText: '#2563EB',
        timerBg: '#F8FAFC',
        accent: '#2563EB',
        pulse: '#059669',
        danger: '#DC2626',
        dangerBg: 'rgba(220, 38, 38, 0.1)',
      };

  const clearAllTimers = useCallback(() => {
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    if (abortRef.current) abortRef.current.abort();
    showTimerRef.current = null;
    pollTimerRef.current = null;
    elapsedTimerRef.current = null;
    abortRef.current = null;
  }, []);

  useEffect(() => {
    if (phase !== 'waking') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      pulseAnim.setValue(1);
    };
  }, [phase, pulseAnim]);

  useEffect(() => {
    mountedRef.current = true;
    doneRef.current = false;
    startTimeRef.current = Date.now();
    fadeAnim.setValue(1);

    const markReady = () => {
      if (!mountedRef.current || doneRef.current) return;
      doneRef.current = true;
      clearAllTimers();

      setPhase((prev) => {
        if (prev === 'checking') return 'ready';
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start(() => {
          if (mountedRef.current) setPhase('ready');
        });
        return 'fading';
      });
    };

    const markFailed = () => {
      if (!mountedRef.current || doneRef.current) return;
      doneRef.current = true;
      clearAllTimers();
      setPhase('failed');
    };

    const pingHealth = async (healthUrl: string) => {
      if (!mountedRef.current || doneRef.current) return;

      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      if (elapsed >= MAX_WAIT_SECONDS) {
        markFailed();
        return;
      }

      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const reqTimeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(healthUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(reqTimeout);
        if (res.ok) {
          markReady();
          return;
        }
      } catch {
        clearTimeout(reqTimeout);
      }

      if (!mountedRef.current || doneRef.current) return;
      const nextElapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      if (nextElapsed >= MAX_WAIT_SECONDS) {
        markFailed();
        return;
      }

      pollTimerRef.current = setTimeout(() => {
        void pingHealth(healthUrl);
      }, POLL_INTERVAL_MS);
    };

    showTimerRef.current = setTimeout(() => {
      if (!mountedRef.current || doneRef.current) return;
      setPhase('waking');
      setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
      elapsedTimerRef.current = setInterval(() => {
        if (!mountedRef.current || doneRef.current) return;
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSeconds(secs);
        if (secs >= MAX_WAIT_SECONDS) {
          markFailed();
        }
      }, 1000);
    }, SHOW_DELAY_MS);

    void (async () => {
      let base = DEFAULT_SERVER_URL;
      try {
        base = await getServerUrl();
      } catch {
        base = DEFAULT_SERVER_URL;
      }
      const healthUrl = `${base.replace(/\/+$/, '')}/api/health`;
      void pingHealth(healthUrl);
    })();

    return () => {
      mountedRef.current = false;
      clearAllTimers();
    };
  }, [attemptKey, clearAllTimers, fadeAnim]);

  const handleRetry = () => {
    clearAllTimers();
    setElapsedSeconds(0);
    setPhase('waking');
    setAttemptKey((k) => k + 1);
  };

  const showOverlay =
    phase === 'waking' || phase === 'fading' || phase === 'failed';

  return (
    <View style={styles.root}>
      {children}
      {showOverlay ? (
        <Animated.View
          pointerEvents={phase === 'fading' ? 'none' : 'auto'}
          style={[
            styles.overlay,
            { backgroundColor: palette.overlay, opacity: fadeAnim },
          ]}>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            {phase === 'failed' ? (
              <>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: palette.dangerBg },
                  ]}>
                  <Text style={[styles.iconSymbol, { color: palette.danger }]}>
                    !
                  </Text>
                </View>
                <Text style={[styles.title, { color: palette.text }]}>
                  Server Unavailable
                </Text>
                <Text style={[styles.subtitle, { color: palette.muted }]}>
                  Could not reach the CampusBus server after {MAX_WAIT_SECONDS}{' '}
                  seconds. Check your internet connection and try again.
                </Text>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleRetry}
                  style={[styles.retryBtn, { backgroundColor: palette.accent }]}>
                  <Text style={styles.retryText}>Retry Connection</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.pulseWrap}>
                  <Animated.View
                    style={[
                      styles.pulseRing,
                      {
                        borderColor: palette.pulse,
                        transform: [{ scale: pulseAnim }],
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.pulseCore,
                      { backgroundColor: palette.accent },
                    ]}>
                    <Text style={styles.coreText}>CB</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: palette.badgeBg,
                      borderColor: palette.badgeBorder,
                    },
                  ]}>
                  <Text style={[styles.badgeText, { color: palette.badgeText }]}>
                    CAMPUSBUS SERVER
                  </Text>
                </View>

                <Text style={[styles.title, { color: palette.text }]}>
                  Waking up the server, please wait...
                </Text>
                <Text style={[styles.subtitle, { color: palette.muted }]}>
                  Our free-tier backend is starting up from sleep mode. The app
                  will open automatically once connected.
                </Text>

                <View
                  style={[
                    styles.timerBox,
                    {
                      backgroundColor: palette.timerBg,
                      borderColor: palette.border,
                    },
                  ]}>
                  <Text style={[styles.timerLabel, { color: palette.muted }]}>
                    Elapsed
                  </Text>
                  <Text style={[styles.timerValue, { color: palette.text }]}>
                    {formatElapsed(elapsedSeconds)}
                  </Text>
                </View>
              </>
            )}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 20,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 12,
  },
  pulseWrap: {
    width: 78,
    height: 78,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  pulseRing: {
    position: 'absolute',
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2,
    opacity: 0.45,
  },
  pulseCore: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coreText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  iconSymbol: {
    fontSize: 28,
    fontWeight: '800',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  timerBox: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  timerLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  timerValue: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  retryBtn: {
    marginTop: 8,
    width: '100%',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
