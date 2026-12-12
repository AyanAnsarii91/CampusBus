import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LocationPermissionCard } from '@/components/LocationPermissionCard';
import { StatusPill, type PillTone } from '@/components/StatusPill';
import { StudentDashboardScreen } from '@/components/StudentDashboardScreen';
import {
  SERVER_STALE_THRESHOLD_MS,
  STALE_FIX_THRESHOLD_MS,
} from '@/constants/config';
import { useDriver } from '@/context/DriverContext';
import { formatBusTitle, formatRelativeAge } from '@/services/locationUtils';
import { styles } from '@/styles/driverConsole.styles';

export default function HomeTabScreen() {
  const { user } = useDriver();
  if (user?.role === 'student') {
    return <StudentDashboardScreen />;
  }
  return <DriverTripConsole />;
}

function DriverTripConsole() {
  const router = useRouter();
  const {
    user,
    bus,
    route,
    trip,
    shift,
    setShift,
    dataLoading,
    tripActionLoading,
    errorMessage,
    clearError,
    socketState,
    latestLocation,
    lastFixAt,
    lastAcceptedAt,
    queueCount,
    isFlushingQueue,
    backgroundActive,
    refreshDriverData,
    startTrip,
    stopTrip,
    flushQueue,
    logout,
  } = useDriver();

  // Localized 1s clock ticker so unrelated tabs (Profile/Routes) do not re-render
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!trip) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [trip]);

  const isFixStale = Boolean(
    trip && lastFixAt && nowMs - lastFixAt > STALE_FIX_THRESHOLD_MS
  );
  const isServerAckStale = Boolean(
    trip && lastAcceptedAt && nowMs - lastAcceptedAt > SERVER_STALE_THRESHOLD_MS
  );

  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const palette = isDark
    ? {
        bg: '#090D16',
        card: '#111827',
        cardAlt: '#0B1220',
        border: '#1F2937',
        text: '#F9FAFB',
        muted: '#9CA3AF',
        accent: '#10B981',
        danger: '#EF4444',
        warning: '#F59E0B',
      }
    : {
        bg: '#F3F6FA',
        card: '#FFFFFF',
        cardAlt: '#F8FAFC',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        accent: '#059669',
        danger: '#DC2626',
        warning: '#D97706',
      };

  const getOverallStatus = (): { label: string; tone: PillTone } => {
    if (!trip) return { label: 'IDLE · READY', tone: 'neutral' };
    if (isFixStale || isServerAckStale) {
      return { label: 'GPS STALE', tone: 'warning' };
    }
    if (socketState !== 'connected') {
      return {
        label: queueCount > 0 ? `OFFLINE · ${queueCount} QUEUED` : 'OFFLINE · QUEUING',
        tone: 'warning',
      };
    }
    if (!latestLocation) {
      return { label: 'ACQUIRING GPS', tone: 'info' };
    }
    return { label: 'LIVE STREAMING', tone: 'success' };
  };

  const getSocketPill = (): { label: string; tone: PillTone } => {
    switch (socketState) {
      case 'connected':
        return { label: 'Socket Connected', tone: 'success' };
      case 'connecting':
        return { label: 'Connecting...', tone: 'info' };
      case 'error':
        return { label: 'Socket Error', tone: 'danger' };
      default:
        return { label: 'Disconnected', tone: 'neutral' };
    }
  };

  const handleStopPress = () => {
    if (Platform.OS === 'web') {
      void stopTrip();
      return;
    }
    Alert.alert(
      'End Active Trip?',
      'Students will see this bus as offline once you stop the trip.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Stop Trip', style: 'destructive', onPress: () => void stopTrip() },
      ]
    );
  };

  const handleLogoutPress = () => {
    if (trip && Platform.OS !== 'web') {
      Alert.alert(
        'Active Trip Running',
        'Signing out will stop local GPS tracking. Stop the trip first or sign out anyway?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Sign Out', style: 'destructive', onPress: () => void logout() },
        ]
      );
      return;
    }
    void logout();
  };

  const overall = getOverallStatus();
  const socketPill = getSocketPill();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={dataLoading}
            onRefresh={() => void refreshDriverData()}
            tintColor={palette.accent}
          />
        }>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={[styles.greeting, { color: palette.muted }]}>
              DRIVER CONSOLE
            </Text>
            <Text style={[styles.driverName, { color: palette.text }]} numberOfLines={1}>
              {user?.name || 'Driver'}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => void refreshDriverData()}
              disabled={dataLoading}
              accessibilityLabel="Refresh driver data"
              style={[
                styles.refreshIconBtn,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              {dataLoading ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <SymbolView
                  name={{
                    ios: 'arrow.clockwise',
                    android: 'refresh',
                    web: 'refresh',
                  }}
                  tintColor={palette.text}
                  size={16}
                />
              )}
            </Pressable>
            <Pressable
              onPress={() => router.push('/profile')}
              style={[
                styles.signOutBtn,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              <Text style={[styles.signOutText, { color: palette.text }]}>
                Profile
              </Text>
            </Pressable>
            <Pressable
              onPress={handleLogoutPress}
              style={[
                styles.signOutBtn,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              <Text style={[styles.signOutText, { color: palette.text }]}>
                Sign Out
              </Text>
            </Pressable>
          </View>
        </View>

        <LocationPermissionCard mode="driver" tripActive={Boolean(trip)} />

        {/* Error / Notice Banner */}
        {errorMessage ? (
          <View style={styles.errorBanner}>
            <View style={styles.errorHeader}>
              <Text style={styles.errorTitle}>Attention</Text>
              <Pressable onPress={clearError}>
                <Text style={styles.dismissText}>Dismiss</Text>
              </Pressable>
            </View>
            <Text style={styles.errorBody}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Assigned Bus & Route Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}>
          <View style={styles.cardTopRow}>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              ASSIGNED VEHICLE
            </Text>
            <StatusPill
              label={overall.label}
              tone={overall.tone}
              pulse={overall.tone === 'success'}
            />
          </View>

          {dataLoading && !bus ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={palette.accent} />
              <Text style={[styles.mutedText, { color: palette.muted }]}>
                Loading assigned bus & route...
              </Text>
            </View>
          ) : bus ? (
            <View style={styles.busInfo}>
              <View style={styles.busTitleRow}>
                <Text style={[styles.busNumber, { color: palette.text }]}>
                  {formatBusTitle(bus.busNumber)}
                </Text>
                <Text style={[styles.regNumber, { color: palette.muted }]}>
                  {bus.registrationNumber}
                </Text>
              </View>
              <Text style={[styles.routeText, { color: palette.text }]}>
                {route
                  ? `${route.routeNumber ? `${route.routeNumber} · ` : ''}${route.name}`
                  : 'No route assigned'}
              </Text>
              {route?.direction ? (
                <Text style={[styles.mutedText, { color: palette.muted }]}>
                  Direction: {route.direction}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyBus}>
              <Text style={[styles.mutedText, { color: palette.muted }]}>
                No bus is currently assigned to your account.
              </Text>
              <Pressable
                onPress={() => void refreshDriverData()}
                style={[styles.retryBtn, { borderColor: palette.border }]}>
                <Text style={[styles.retryText, { color: palette.text }]}>
                  Refresh Assignment
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Shift & Start/Stop Action Card */}
        {bus ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              TRIP SHIFT
            </Text>
            <View style={styles.shiftRow}>
              {(['morning', 'evening'] as const).map((option) => {
                const selected = shift === option;
                const disabled = Boolean(trip);
                return (
                  <Pressable
                    key={option}
                    disabled={disabled}
                    onPress={() => setShift(option)}
                    style={[
                      styles.shiftBtn,
                      {
                        backgroundColor: selected
                          ? palette.accent
                          : palette.cardAlt,
                        borderColor: selected ? palette.accent : palette.border,
                        opacity: disabled && !selected ? 0.45 : 1,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.shiftText,
                        { color: selected ? '#FFFFFF' : palette.text },
                      ]}>
                      {option === 'morning' ? 'Morning Shift' : 'Evening Shift'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {trip ? (
              <Pressable
                onPress={handleStopPress}
                disabled={tripActionLoading}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: palette.danger,
                    opacity: tripActionLoading ? 0.7 : pressed ? 0.9 : 1,
                  },
                ]}>
                {tripActionLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>STOP TRIP</Text>
                )}
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void startTrip()}
                disabled={tripActionLoading || !route}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: palette.accent,
                    opacity:
                      tripActionLoading || !route ? 0.55 : pressed ? 0.9 : 1,
                  },
                ]}>
                {tripActionLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>START TRIP</Text>
                )}
              </Pressable>
            )}
          </View>
        ) : null}

        {/* Live Telemetry Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}>
          <View style={styles.cardTopRow}>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              LIVE TELEMETRY
            </Text>
            <StatusPill label={socketPill.label} tone={socketPill.tone} />
          </View>

          <View style={styles.metricsGrid}>
            <View
              style={[
                styles.metricBox,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>
                SPEED
              </Text>
              <Text style={[styles.metricValue, { color: palette.text }]}>
                {latestLocation?.speed != null
                  ? `${latestLocation.speed} km/h`
                  : '--'}
              </Text>
            </View>

            <View
              style={[
                styles.metricBox,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>
                ACCURACY
              </Text>
              <Text style={[styles.metricValue, { color: palette.text }]}>
                {latestLocation?.accuracy != null
                  ? `±${latestLocation.accuracy} m`
                  : '--'}
              </Text>
            </View>

            <View
              style={[
                styles.metricBox,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>
                LAST GPS FIX
              </Text>
              <Text
                style={[
                  styles.metricValue,
                  { color: isFixStale ? palette.warning : palette.text },
                ]}>
                {trip ? formatRelativeAge(lastFixAt, nowMs) : '--'}
              </Text>
            </View>

            <View
              style={[
                styles.metricBox,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>
                SERVER ACK
              </Text>
              <Text
                style={[
                  styles.metricValue,
                  { color: isServerAckStale ? palette.warning : palette.text },
                ]}>
                {trip ? formatRelativeAge(lastAcceptedAt, nowMs) : '--'}
              </Text>
            </View>
          </View>

          {/* Coordinates & Queue Row */}
          <View
            style={[
              styles.footerMeta,
              { borderTopColor: palette.border },
            ]}>
            <Text style={[styles.coordText, { color: palette.muted }]}>
              {latestLocation
                ? `${latestLocation.latitude.toFixed(5)}, ${latestLocation.longitude.toFixed(5)}`
                : 'Waiting for GPS coordinates...'}
            </Text>

            <View style={styles.badgeRow}>
              <StatusPill
                label={backgroundActive ? 'BG GPS Active' : 'BG GPS Idle'}
                tone={backgroundActive ? 'success' : 'neutral'}
              />
              {queueCount > 0 ? (
                <Pressable
                  onPress={() => void flushQueue()}
                  disabled={isFlushingQueue}>
                  <StatusPill
                    label={
                      isFlushingQueue
                        ? 'Flushing...'
                        : `${queueCount} Queued (Tap to Sync)`
                    }
                    tone="warning"
                  />
                </Pressable>
              ) : (
                <StatusPill label="Queue Empty" tone="neutral" />
              )}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
