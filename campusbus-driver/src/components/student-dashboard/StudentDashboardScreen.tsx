import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useColorScheme,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { io, type Socket } from 'socket.io-client';

import { LocationPermissionCard } from '@/components/LocationPermissionCard';
import { OsmTileMap } from '@/components/OsmTileMap';
import { RouteTimeline } from '@/components/RouteTimeline';
import { StatusPill, type PillTone } from '@/components/StatusPill';
import { useDriver } from '@/context/DriverContext';
import {
  fetchBuses,
  fetchBusLocation,
  fetchRoutes,
} from '@/services/api';
import {
  calculateStopDelay,
  findRouteProgress,
  formatBusTitle,
  haversineMeters,
} from '@/services/locationUtils';
import {
  dismissStudentLiveEtaNotification,
  requestAppNotificationPermission,
  sendStopFiveMinAlert,
  updateStudentLiveEtaNotification,
} from '@/services/notifications';
import { getStudentPrefs, saveStudentPrefs } from '@/services/storage';
import type {
  BusInfo,
  BusStop,
  BusTrackingSnapshot,
  DelayEntry,
  EtaEntry,
  RouteInfo,
  ScheduledStop,
  ShiftType,
  StopArrival,
} from '@/types/driver';

import { LiveBusSummaryCard } from './LiveBusSummaryCard';
import { MyStopAlertsCard } from './MyStopAlertsCard';
import { styles } from './StudentDashboard.styles';
import {
  extractId,
  fmt12h,
  fmtClockTime,
  getStudentPalette,
  type LiveState,
} from './types';

export function StudentDashboardScreen() {
  const router = useRouter();
  const { user, token, serverUrl, logout } = useDriver();
  const scheme = useColorScheme();
  const palette = getStudentPalette(scheme === 'dark');

  const [buses, setBuses] = useState<BusInfo[]>([]);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [busId, setBusId] = useState<string>('');
  const [selectedStopId, setSelectedStopId] = useState<string>(
    user?.assignedStop || ''
  );
  const [shift, setShift] = useState<ShiftType>(() =>
    new Date().getHours() >= 13 ? 'evening' : 'morning'
  );
  const [manualShift, setManualShift] = useState(false);
  const [viewMode, setViewMode] = useState<'route' | 'map'>('route');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketStatus, setSocketStatus] = useState<
    'connecting' | 'connected' | 'reconnecting' | 'error'
  >('connecting');
  const [live, setLive] = useState<LiveState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [activeAlertBanner, setActiveAlertBanner] = useState<string | null>(
    null
  );

  const socketRef = useRef<Socket | null>(null);
  const notifiedStopRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const loadInitialLists = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [busRes, routeRes, prefs] = await Promise.all([
        fetchBuses(serverUrl, token),
        fetchRoutes(serverUrl, token),
        getStudentPrefs(),
      ]);
      setBuses(busRes.buses);
      setRoutes(routeRes.routes);

      const preferredBus =
        (prefs.busId &&
          busRes.buses.some((b) => b._id === prefs.busId) &&
          prefs.busId) ||
        (user?.assignedBusId &&
          busRes.buses.some((b) => b._id === user.assignedBusId) &&
          user.assignedBusId) ||
        busRes.buses[0]?._id ||
        '';
      setBusId((prev) => prev || preferredBus);

      if (prefs.stopId) {
        setSelectedStopId((prev) => prev || prefs.stopId || '');
      }
      if (prefs.alertsEnabled) {
        setAlertsEnabled(true);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load buses and routes.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, serverUrl, user]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([
      fetchBuses(serverUrl, token),
      fetchRoutes(serverUrl, token),
      getStudentPrefs(),
    ])
      .then(([busRes, routeRes, prefs]) => {
        if (cancelled) return;
        setBuses(busRes.buses);
        setRoutes(routeRes.routes);
        const preferredBus =
          (prefs.busId &&
            busRes.buses.some((b) => b._id === prefs.busId) &&
            prefs.busId) ||
          (user?.assignedBusId &&
            busRes.buses.some((b) => b._id === user.assignedBusId) &&
            user.assignedBusId) ||
          busRes.buses[0]?._id ||
          '';
        setBusId((prev) => prev || preferredBus);
        if (prefs.stopId) {
          setSelectedStopId((prev) => prev || prefs.stopId || '');
        }
        if (prefs.alertsEnabled) {
          setAlertsEnabled(true);
        }
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load buses and routes.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, serverUrl, user]);

  const applySnapshot = useCallback((snap: BusTrackingSnapshot) => {
    setLive({
      latitude: snap.location?.latitude ?? null,
      longitude: snap.location?.longitude ?? null,
      speed: snap.location?.speed ?? null,
      heading: snap.location?.heading ?? null,
      timestamp: snap.location?.timestamp ?? snap.lastUpdated ?? null,
      status: snap.status,
      shift: (snap.activeTrip?.shift as ShiftType | undefined) || null,
      activeTripId: snap.activeTrip?._id ? String(snap.activeTrip._id) : null,
      lastTrip: snap.lastTrip
        ? {
            _id: snap.lastTrip._id ? String(snap.lastTrip._id) : undefined,
            status: snap.lastTrip.status,
            shift: snap.lastTrip.shift as ShiftType | undefined,
            endedAt: snap.lastTrip.endedAt,
            stopArrivals: snap.lastTrip.stopArrivals,
          }
        : null,
      tripEnded: false,
      etaByStop: snap.etaByStop || {},
      delaysByStop: snap.delaysByStop || {},
      stopArrivals:
        snap.activeTrip?.stopArrivals ||
        snap.lastTrip?.stopArrivals ||
        snap.stopArrivals ||
        [],
      currentStop: snap.currentStop || null,
      nextStop: snap.nextStop || null,
      isStopped: snap.status === 'stopped',
      isLive: snap.isLive,
      stale: snap.stale,
    });
  }, []);

  useEffect(() => {
    if (!busId || !token) return;
    let cancelled = false;
    fetchBusLocation(serverUrl, token, busId)
      .then((snap) => {
        if (!cancelled) applySnapshot(snap);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [busId, token, serverUrl, applySnapshot]);

  useEffect(() => {
    if (!busId || !token) return;

    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketStatus('connected');
      socket.emit('student:track-bus', { busId });
    });

    socket.on('disconnect', () => {
      setSocketStatus('reconnecting');
    });

    socket.on('connect_error', () => {
      setSocketStatus('error');
    });

    socket.on('bus:location', (data: Record<string, unknown>) => {
      setLive((prev) => ({
        latitude: typeof data.latitude === 'number' ? data.latitude : null,
        longitude: typeof data.longitude === 'number' ? data.longitude : null,
        speed: typeof data.speed === 'number' ? data.speed : null,
        heading: typeof data.heading === 'number' ? data.heading : null,
        timestamp:
          typeof data.timestamp === 'string'
            ? data.timestamp
            : new Date().toISOString(),
        status: typeof data.status === 'string' ? data.status : 'active',
        shift: (data.shift as ShiftType | undefined) || null,
        activeTripId: data.tripId
          ? String(data.tripId)
          : prev?.activeTripId || null,
        lastTrip: null,
        tripEnded: false,
        etaByStop: (data.etaByStop as Record<string, EtaEntry>) || {},
        delaysByStop: (data.delaysByStop as Record<string, DelayEntry>) || {},
        stopArrivals: (data.stopArrivals as StopArrival[]) || [],
        currentStop: (data.currentStop as BusStop | null) || null,
        nextStop: (data.nextStop as BusStop | null) || null,
        isStopped: Boolean(data.isStopped) || data.status === 'stopped',
        isLive: data.isLive !== false,
        stale: Boolean(data.stale),
      }));
    });

    socket.on('bus:status', (data: { status?: string }) => {
      setLive((prev) => ({
        ...(prev || {
          latitude: null,
          longitude: null,
          speed: null,
          heading: null,
          timestamp: null,
          status: 'offline',
          shift: null,
          activeTripId: null,
          lastTrip: null,
          tripEnded: false,
          etaByStop: {},
          delaysByStop: {},
          stopArrivals: [],
          currentStop: null,
          nextStop: null,
          isStopped: false,
          isLive: false,
          stale: false,
        }),
        status: data.status || 'offline',
        ...(data.status === 'offline'
          ? { latitude: null, longitude: null, speed: null, isLive: false }
          : {}),
      }));
    });

    socket.on('trip:started', (data: { tripId?: string; shift?: ShiftType }) => {
      setLive((prev) => ({
        ...(prev || {
          latitude: null,
          longitude: null,
          speed: null,
          heading: null,
          timestamp: null,
          status: 'active',
          shift: null,
          activeTripId: null,
          lastTrip: null,
          tripEnded: false,
          etaByStop: {},
          delaysByStop: {},
          stopArrivals: [],
          currentStop: null,
          nextStop: null,
          isStopped: false,
          isLive: false,
          stale: false,
        }),
        status: 'active',
        shift: data.shift || null,
        activeTripId: data.tripId ? String(data.tripId) : null,
        lastTrip: null,
        tripEnded: false,
        isLive: false,
        stale: false,
      }));
    });

    socket.on(
      'trip:ended',
      (data: {
        tripId?: string;
        shift?: ShiftType;
        endedAt?: string;
        stopArrivals?: StopArrival[];
      }) => {
        setLive((prev) => ({
          ...(prev || {
            latitude: null,
            longitude: null,
            speed: null,
            heading: null,
            timestamp: null,
            status: 'offline',
            shift: null,
            activeTripId: null,
            lastTrip: null,
            tripEnded: true,
            etaByStop: {},
            delaysByStop: {},
            stopArrivals: [],
            currentStop: null,
            nextStop: null,
            isStopped: false,
            isLive: false,
            stale: false,
          }),
          status: 'offline',
          latitude: null,
          longitude: null,
          speed: null,
          activeTripId: null,
          tripEnded: true,
          lastTrip: {
            _id: data?.tripId,
            status: 'ended',
            shift: data?.shift || prev?.shift || undefined,
            endedAt: data?.endedAt || new Date().toISOString(),
            stopArrivals: data?.stopArrivals || prev?.stopArrivals || [],
          },
          stopArrivals: data?.stopArrivals || prev?.stopArrivals || [],
          etaByStop: {},
          delaysByStop: {},
          currentStop: null,
          nextStop: null,
          isLive: false,
        }));
      }
    );

    return () => {
      socket.emit('student:untrack-bus', { busId });
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [busId, token, serverUrl]);

  const activeShift: ShiftType = manualShift
    ? shift
    : live?.shift || shift;

  const selectedBus = useMemo(
    () => buses.find((b) => b._id === busId) || null,
    [buses, busId]
  );

  const selectedRoute = useMemo(() => {
    const rid = extractId(selectedBus?.routeId);
    return routes.find((r) => r._id === rid) || null;
  }, [routes, selectedBus]);

  const stops: BusStop[] = useMemo(() => {
    if (!selectedRoute) return [];
    return (
      (activeShift === 'evening' && selectedRoute.eveningStops?.length
        ? selectedRoute.eveningStops
        : selectedRoute.stops) || []
    );
  }, [selectedRoute, activeShift]);

  const scheduledStops: ScheduledStop[] = useMemo(() => {
    if (!selectedRoute) return [];
    return (
      (activeShift === 'evening' && selectedRoute.eveningScheduledStops?.length
        ? selectedRoute.eveningScheduledStops
        : selectedRoute.scheduledStops) || []
    );
  }, [selectedRoute, activeShift]);

  const handleSelectBus = (id: string) => {
    setBusId(id);
    setLive(null);
    setSocketStatus('connecting');
    setManualShift(false);
    void saveStudentPrefs({ busId: id, stopId: selectedStopId, alertsEnabled });
  };

  const handleSelectStop = (stopId: string) => {
    setSelectedStopId(stopId);
    void saveStudentPrefs({ busId, stopId, alertsEnabled });
  };

  const handleEnableAlerts = async () => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      'Notification' in window
    ) {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          Alert.alert(
            'Notifications Blocked',
            'Enable browser notifications to receive 5-minute arrival alerts.'
          );
          return;
        }
      } catch {
        // Ignore
      }
    } else if (Platform.OS !== 'web') {
      const granted = await requestAppNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Notifications Disabled',
          'Allow notifications in App Settings to receive live ETA and 5-minute arrival alerts.'
        );
        return;
      }
    }
    const next = !alertsEnabled;
    setAlertsEnabled(next);
    if (!next) {
      void dismissStudentLiveEtaNotification();
    }
    void saveStudentPrefs({ busId, stopId: selectedStopId, alertsEnabled: next });
  };

  const hasBackendConfirmedTripEnd = Boolean(
    live?.tripEnded ||
      (live?.status === 'offline' &&
        live?.lastTrip?.status === 'ended' &&
        (!live.lastTrip.shift || live.lastTrip.shift === activeShift) &&
        live.lastTrip.endedAt &&
        nowMs - new Date(live.lastTrip.endedAt).getTime() <= 2 * 60 * 60 * 1000)
  );

  const busPill: { label: string; tone: PillTone } = hasBackendConfirmedTripEnd
    ? { label: 'COMPLETED', tone: 'success' }
    : !live || live.status === 'offline'
      ? { label: 'OFFLINE', tone: 'neutral' }
      : live.stale || live.status === 'stale'
        ? { label: 'GPS STALE', tone: 'warning' }
        : live.isStopped || live.status === 'stopped'
          ? { label: 'STOPPED', tone: 'info' }
          : live.isLive
            ? { label: 'LIVE', tone: 'success' }
            : { label: 'TRIP STARTED', tone: 'info' };

  const isLiveActive = Boolean(
    live?.isLive && !live?.stale && !hasBackendConfirmedTripEnd
  );
  const finalStop = stops.length > 0 ? stops[stops.length - 1] : null;
  const targetStopForSummary =
    stops.find((s) => s._id === selectedStopId) || live?.nextStop || null;
  const nextStopEta =
    (selectedStopId && live?.etaByStop?.[selectedStopId]) ||
    (live?.nextStop?._id && live?.etaByStop?.[live.nextStop._id]) ||
    null;

  const targetSchedTimeRaw = useMemo(() => {
    if (!targetStopForSummary) return null;
    const sched = scheduledStops.find((s) => {
      const sid = extractId(s.stopId);
      return (
        (sid && sid === String(targetStopForSummary._id)) ||
        s.place?.trim().toLowerCase() ===
          targetStopForSummary.name?.trim().toLowerCase()
      );
    });
    return sched?.time || null;
  }, [targetStopForSummary, scheduledStops]);

  const targetSchedTime = targetSchedTimeRaw ? fmt12h(targetSchedTimeRaw) : null;

  const targetDelay = targetStopForSummary?._id
    ? live?.delaysByStop?.[targetStopForSummary._id]
    : undefined;
  const computedTargetDelay =
    !targetDelay && isLiveActive
      ? calculateStopDelay(targetSchedTimeRaw, nextStopEta?.arrival, null)
      : null;

  const delaySummary = !isLiveActive
    ? null
    : targetDelay
      ? targetDelay.status === 'late' || targetDelay.diffMinutes > 2
        ? { label: `${targetDelay.diffMinutes}m late`, tone: 'warning' as PillTone }
        : targetDelay.status === 'early' || targetDelay.diffMinutes < -2
          ? { label: `${Math.abs(targetDelay.diffMinutes)}m early`, tone: 'info' as PillTone }
          : { label: 'On time', tone: 'success' as PillTone }
      : computedTargetDelay
        ? {
            label: computedTargetDelay.text,
            tone: (computedTargetDelay.type === 'late'
              ? 'warning'
              : computedTargetDelay.type === 'early'
                ? 'info'
                : 'success') as PillTone,
          }
        : null;

  const currentStopLabel = hasBackendConfirmedTripEnd
    ? finalStop?.name
      ? `Completed (${finalStop.name})`
      : 'Trip Completed'
    : live?.stale
      ? 'Live location unavailable'
      : isLiveActive
        ? live?.currentStop?.name || (live?.isStopped ? 'Stopped' : 'Between stops')
        : 'No active trip';

  const routeProgress = useMemo(() => {
    if (!live?.isLive || live.stale) return null;
    return findRouteProgress(stops, live);
  }, [stops, live]);

  const selectedStopIndex = useMemo(
    () => stops.findIndex((s) => s._id === selectedStopId),
    [stops, selectedStopId]
  );
  const selectedStop =
    selectedStopIndex >= 0 ? stops[selectedStopIndex] : null;

  const myStopDistance = useMemo(() => {
    if (
      !selectedStop ||
      !live?.isLive ||
      live.stale ||
      live.latitude == null ||
      live.longitude == null ||
      !Number.isFinite(selectedStop.latitude) ||
      !Number.isFinite(selectedStop.longitude)
    ) {
      return null;
    }
    return haversineMeters(
      live.latitude,
      live.longitude,
      selectedStop.latitude!,
      selectedStop.longitude!
    );
  }, [selectedStop, live]);

  const myStopEta = selectedStop ? live?.etaByStop?.[selectedStop._id] : null;
  const isAtMyStop = Boolean(
    selectedStop && live?.currentStop?._id === selectedStop._id
  );
  const isOneStopAway = useMemo(() => {
    if (!selectedStop || isAtMyStop || !live?.isLive || live.stale) return false;
    if (live.nextStop?._id === selectedStop._id) return true;
    if (
      routeProgress != null &&
      selectedStopIndex > 0 &&
      selectedStopIndex - routeProgress > 0 &&
      selectedStopIndex - routeProgress <= 1.15
    ) {
      return true;
    }
    return false;
  }, [selectedStop, selectedStopIndex, isAtMyStop, live, routeProgress]);

  useEffect(() => {
    if (Platform.OS === 'web' || !alertsEnabled || !selectedBus) return;
    const targetStop = selectedStop || live?.nextStop || null;
    if (!targetStop) return;

    const busTitle = formatBusTitle(selectedBus.busNumber);
    if (hasBackendConfirmedTripEnd) {
      void updateStudentLiveEtaNotification({
        busTitle,
        stopName: targetStop.name,
        statusText: 'Trip Completed',
        force: true,
      });
      return;
    }

    if (!isLiveActive) {
      if (live?.stale) {
        void updateStudentLiveEtaNotification({
          busTitle,
          stopName: targetStop.name,
          statusText: 'GPS signal stale · awaiting update',
        });
      }
      return;
    }

    if (isAtMyStop) {
      void updateStudentLiveEtaNotification({
        busTitle,
        stopName: targetStop.name,
        statusText: `Bus arrived at ${targetStop.name}`,
        speed: live?.speed ?? null,
        force: true,
      });
      return;
    }

    const etaForTarget = live?.etaByStop?.[targetStop._id];
    if (etaForTarget?.minutes != null) {
      void updateStudentLiveEtaNotification({
        busTitle,
        stopName: targetStop.name,
        etaMinutes: etaForTarget.minutes,
        etaArrival: etaForTarget.arrival ?? null,
        delayLabel: delaySummary?.label ?? null,
        speed: live?.speed ?? null,
      });
    }
  }, [
    alertsEnabled,
    selectedBus,
    selectedStop,
    live?.nextStop,
    live?.etaByStop,
    live?.speed,
    live?.stale,
    isLiveActive,
    isAtMyStop,
    hasBackendConfirmedTripEnd,
    delaySummary?.label,
  ]);

  useEffect(() => {
    const alertStop = selectedStop || live?.nextStop || null;
    const alertEta = alertStop ? live?.etaByStop?.[alertStop._id] : null;
    if (
      !alertsEnabled ||
      !isLiveActive ||
      !alertStop?._id ||
      alertEta?.minutes == null ||
      alertEta.minutes > 5
    ) {
      return;
    }

    const dedupeKey = `${live?.activeTripId || busId}:${alertStop._id}`;
    if (notifiedStopRef.current.has(dedupeKey)) return;
    notifiedStopRef.current.add(dedupeKey);

    const busLabel = selectedBus
      ? formatBusTitle(selectedBus.busNumber)
      : 'Your bus';
    const message = `${busLabel} is arriving at ${alertStop.name} in ~${alertEta.minutes} min.`;

    setActiveAlertBanner(message);

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification('CampusBus', { body: message });
    } else if (Platform.OS !== 'web') {
      Vibration.vibrate(400);
      void sendStopFiveMinAlert(message).catch(() => {
        Alert.alert('Bus Arriving Soon', message);
      });
    }
  }, [
    alertsEnabled,
    isLiveActive,
    selectedStop,
    live?.nextStop,
    live?.etaByStop,
    live?.activeTripId,
    busId,
    selectedBus,
  ]);

  const handleManualRefresh = useCallback(() => {
    void loadInitialLists();
    if (busId && token) {
      fetchBusLocation(serverUrl, token, busId)
        .then((snap) => applySnapshot(snap))
        .catch(() => {});
    }
  }, [loadInitialLists, busId, token, serverUrl, applySnapshot]);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.bg }]}
      edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadInitialLists()}
            tintColor={palette.accent}
          />
        }>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={[styles.eyebrow, { color: palette.muted }]}>
              STUDENT TRACKER
            </Text>
            <Text
              style={[styles.userName, { color: palette.text }]}
              numberOfLines={1}>
              {user?.name || 'Student'}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <StatusPill
              label={
                socketStatus === 'connected'
                  ? 'Live'
                  : socketStatus === 'connecting'
                    ? 'Connecting'
                    : 'Reconnecting'
              }
              tone={socketStatus === 'connected' ? 'success' : 'warning'}
            />
            <Pressable
              onPress={handleManualRefresh}
              disabled={loading}
              accessibilityLabel="Refresh live tracking"
              style={[
                styles.refreshIconBtn,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              {loading ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <SymbolView
                  name={{
                    ios: 'arrow.clockwise',
                    android: 'refresh',
                    web: 'refresh',
                  }}
                  tintColor={palette.text}
                  size={15}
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
              onPress={() => void logout()}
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

        <LocationPermissionCard mode="student" />

        {activeAlertBanner ? (
          <View style={styles.alertBanner}>
            <View style={styles.flexOne}>
              <Text style={styles.alertBannerTitle}>5-Min Arrival Alert</Text>
              <Text style={styles.alertBannerBody}>{activeAlertBanner}</Text>
            </View>
            <Pressable onPress={() => setActiveAlertBanner(null)}>
              <Text style={styles.alertDismiss}>Dismiss</Text>
            </Pressable>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {buses.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.busChips}>
            {buses.map((b) => {
              const active = b._id === busId;
              const isAssigned = b._id === user?.assignedBusId;
              return (
                <Pressable
                  key={b._id}
                  onPress={() => handleSelectBus(b._id)}
                  style={[
                    styles.busChip,
                    {
                      backgroundColor: active ? palette.accent : palette.card,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.busChipText,
                      { color: active ? '#FFFFFF' : palette.text },
                    ]}>
                    {formatBusTitle(b.busNumber)}
                    {isAssigned ? ' ★' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={palette.accent} />
          </View>
        ) : null}

        {selectedBus ? (
          <LiveBusSummaryCard
            bus={selectedBus}
            route={selectedRoute}
            live={live}
            activeShift={activeShift}
            selectedStopId={selectedStopId}
            busPill={busPill}
            hasBackendConfirmedTripEnd={hasBackendConfirmedTripEnd}
            isLiveActive={isLiveActive}
            nextStopEta={nextStopEta}
            currentStopLabel={currentStopLabel}
            targetSchedTime={targetSchedTime}
            delaySummary={delaySummary}
            finalStop={finalStop}
            scheduledStops={scheduledStops}
            nowMs={nowMs}
            palette={palette}
          />
        ) : null}

        <MyStopAlertsCard
          selectedStop={selectedStop}
          isAtMyStop={isAtMyStop}
          isOneStopAway={isOneStopAway}
          myStopEta={myStopEta ?? null}
          myStopDistance={myStopDistance}
          alertsEnabled={alertsEnabled}
          onToggleAlerts={() => void handleEnableAlerts()}
          palette={palette}
        />

        <View style={styles.controlsRow}>
          <View
            style={[
              styles.segmented,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            {(['morning', 'evening'] as const).map((s) => {
              const active = activeShift === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    setManualShift(true);
                    setShift(s);
                  }}
                  style={[
                    styles.segBtn,
                    active && { backgroundColor: palette.accent },
                  ]}>
                  <Text
                    style={[
                      styles.segText,
                      { color: active ? '#FFFFFF' : palette.muted },
                    ]}>
                    {s === 'morning' ? 'Morning' : 'Evening'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[
              styles.segmented,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            {(['route', 'map'] as const).map((v) => {
              const active = viewMode === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => setViewMode(v)}
                  style={[
                    styles.segBtn,
                    active && { backgroundColor: palette.emerald },
                  ]}>
                  <Text
                    style={[
                      styles.segText,
                      { color: active ? '#FFFFFF' : palette.muted },
                    ]}>
                    {v === 'route' ? 'Stops' : 'Map'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {viewMode === 'map' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <OsmTileMap
              latitude={live?.latitude ?? null}
              longitude={live?.longitude ?? null}
              speed={live?.speed ?? null}
              heading={live?.heading ?? null}
              isLive={Boolean(live?.isLive)}
              stale={Boolean(live?.stale)}
              stops={stops}
              selectedStopId={selectedStopId}
              currentStopName={live?.currentStop?.name ?? null}
              nextStopName={live?.nextStop?.name ?? null}
              nextStopEtaMinutes={
                live?.nextStop?._id
                  ? (live.etaByStop?.[live.nextStop._id]?.minutes ?? null)
                  : null
              }
            />
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <View style={styles.cardTopRow}>
              <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                ROUTE TIMELINE (TAP STOP TO PIN)
              </Text>
            </View>

            <View
              style={[
                styles.nextBanner,
                {
                  backgroundColor: palette.cardAlt,
                  borderColor: palette.border,
                },
              ]}>
              <View style={styles.flexOne}>
                <Text
                  style={[styles.nextBannerTitle, { color: palette.text }]}
                  numberOfLines={1}>
                  {hasBackendConfirmedTripEnd
                    ? 'Trip Completed'
                    : live?.stale
                      ? 'Live location unavailable'
                      : isLiveActive
                        ? live?.isStopped && live?.currentStop?.name
                          ? `Stopped at/near ${live.currentStop.name}`
                          : live?.nextStop?.name
                            ? `Next: ${live.nextStop.name}`
                            : 'Bus en route'
                        : 'No Active Trip'}
                </Text>
                <Text style={[styles.nextBannerSub, { color: palette.muted }]}>
                  {hasBackendConfirmedTripEnd
                    ? `${live?.lastTrip?.endedAt ? `Ended: ${fmtClockTime(live.lastTrip.endedAt)}` : 'Confirmed ended'}${finalStop?.name ? ` · Final: ${finalStop.name}` : ''}`
                    : live?.stale
                      ? 'GPS signal stale. Waiting for driver fix.'
                      : isLiveActive && nextStopEta
                        ? `Arrives in ~${nextStopEta.minutes} min${nextStopEta.arrival ? ` (${fmtClockTime(nextStopEta.arrival)})` : ''}`
                        : scheduledStops[0]
                          ? `Next departure: ${fmt12h(scheduledStops[0].time)} from ${scheduledStops[0].place}`
                          : 'Waiting for trip to start'}
                </Text>
              </View>
              {delaySummary ? (
                <StatusPill label={delaySummary.label} tone={delaySummary.tone} />
              ) : null}
            </View>

            <RouteTimeline
              stops={stops}
              scheduledStops={scheduledStops}
              selectedStopId={selectedStopId}
              onSelectStop={handleSelectStop}
              etaByStop={live?.etaByStop || {}}
              delaysByStop={live?.delaysByStop || {}}
              stopArrivals={live?.stopArrivals || []}
              currentStopId={live?.currentStop?._id || null}
              nextStopId={live?.nextStop?._id || null}
              routeProgress={routeProgress}
              isLive={isLiveActive}
              palette={palette}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
