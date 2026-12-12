import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import { io, type Socket } from 'socket.io-client';

import {
  BACKGROUND_LOCATION_TASK,
  DEFAULT_SERVER_URL,
  GPS_DISTANCE_INTERVAL_M,
  GPS_TIME_INTERVAL_MS,
} from '@/constants/config';
import {
  ApiError,
  deleteProfilePhotoApi,
  fetchActiveTrips,
  fetchBuses,
  fetchMe,
  fetchRoute,
  loginUser,
  recordLocationApi,
  recordLocationBatchApi,
  registerStudent,
  startTripApi,
  stopTripApi,
  updateProfileApi,
  uploadProfilePhotoApi,
} from '@/services/api';
import { setBackgroundSyncListener } from '@/services/backgroundLocation';
import {
  clearQueuedLocations,
  enqueueLocation,
  getQueueCount,
  getQueuedLocations,
  removeQueuedLocations,
} from '@/services/locationQueue';
import {
  formatBusTitle,
  normalizeLocationObject,
} from '@/services/locationUtils';
import {
  dismissDriverTripNotification,
  updateDriverTripNotification,
} from '@/services/notifications';
import {
  clearActiveTripContext,
  clearAuthSession,
  getAuthToken,
  getServerUrl,
  getStoredUser,
  saveActiveTripContext,
  saveAuthSession,
  saveServerUrl,
} from '@/services/storage';
import type {
  BusInfo,
  DriverLocationPayload,
  DriverUser,
  RouteInfo,
  ShiftType,
  SocketConnectionState,
  TripInfo,
} from '@/types/driver';

const KEEP_AWAKE_TAG = 'campusbus-active-trip';

function getDefaultShift(): ShiftType {
  return new Date().getHours() >= 13 ? 'evening' : 'morning';
}

function extractId(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && '_id' in val) {
    return String((val as { _id: unknown })._id);
  }
  return null;
}

interface DriverContextValue {
  isBootstrapping: boolean;
  user: DriverUser | null;
  token: string | null;
  serverUrl: string;
  bus: BusInfo | null;
  route: RouteInfo | null;
  trip: TripInfo | null;
  shift: ShiftType;
  setShift: (shift: ShiftType) => void;
  dataLoading: boolean;
  tripActionLoading: boolean;
  errorMessage: string | null;
  clearError: () => void;
  socketState: SocketConnectionState;
  latestLocation: DriverLocationPayload | null;
  lastFixAt: number | null;
  lastAcceptedAt: number | null;
  queueCount: number;
  isFlushingQueue: boolean;
  backgroundActive: boolean;
  foregroundPermission: 'unknown' | 'granted' | 'denied';
  backgroundPermission: 'unknown' | 'granted' | 'denied';
  canAskForeground: boolean;
  canAskBackground: boolean;
  locationServicesEnabled: boolean;
  recheckLocationPermissions: () => Promise<{
    foregroundGranted: boolean;
    backgroundGranted: boolean;
    servicesEnabled: boolean;
  }>;
  requestLocationPermissions: (requireBackground?: boolean) => Promise<boolean>;
  login: (email: string, password: string, customUrl?: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    studentId?: string,
    customUrl?: string
  ) => Promise<void>;
  updateUserProfile: (payload: {
    name?: string;
    email?: string;
    phone?: string;
    dob?: string;
    studentId?: string;
  }) => Promise<DriverUser>;
  uploadProfilePhoto: (
    photo: File | { uri: string; name: string; type: string }
  ) => Promise<DriverUser>;
  deleteProfilePhoto: () => Promise<DriverUser>;
  refreshProfile: () => Promise<DriverUser | null>;
  logout: () => Promise<void>;
  updateServerUrl: (url: string) => Promise<string>;
  refreshDriverData: () => Promise<void>;
  startTrip: () => Promise<void>;
  stopTrip: () => Promise<void>;
  flushQueue: () => Promise<void>;
}

const DriverContext = createContext<DriverContextValue | null>(null);

export function DriverProvider({ children }: { children: React.ReactNode }) {
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [user, setUser] = useState<DriverUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [serverUrl, setServerUrl] = useState<string>(DEFAULT_SERVER_URL);

  const [bus, setBus] = useState<BusInfo | null>(null);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [trip, setTrip] = useState<TripInfo | null>(null);
  const [shift, setShift] = useState<ShiftType>(getDefaultShift);

  const [dataLoading, setDataLoading] = useState(false);
  const [tripActionLoading, setTripActionLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [socketState, setSocketState] =
    useState<SocketConnectionState>('disconnected');
  const [latestLocation, setLatestLocation] =
    useState<DriverLocationPayload | null>(null);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [lastAcceptedAt, setLastAcceptedAt] = useState<number | null>(null);
  const [queueCount, setQueueCount] = useState(0);
  const [isFlushingQueue, setIsFlushingQueue] = useState(false);
  const [backgroundActive, setBackgroundActive] = useState(false);
  const [foregroundPermission, setForegroundPermission] = useState<
    'unknown' | 'granted' | 'denied'
  >('unknown');
  const [backgroundPermission, setBackgroundPermission] = useState<
    'unknown' | 'granted' | 'denied'
  >('unknown');
  const [canAskForeground, setCanAskForeground] = useState(true);
  const [canAskBackground, setCanAskBackground] = useState(true);
  const [locationServicesEnabled, setLocationServicesEnabled] = useState(true);

  const socketRef = useRef<Socket | null>(null);
  const fgSubRef = useRef<Location.LocationSubscription | null>(null);
  const isFlushingRef = useRef(false);
  const latestLocationRef = useRef<DriverLocationPayload | null>(null);
  const tripRef = useRef<TripInfo | null>(null);
  const tokenRef = useRef<string | null>(null);
  const serverUrlRef = useRef<string>(DEFAULT_SERVER_URL);

  useEffect(() => {
    latestLocationRef.current = latestLocation;
  }, [latestLocation]);

  useEffect(() => {
    tripRef.current = trip;
  }, [trip]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    serverUrlRef.current = serverUrl;
  }, [serverUrl]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const recheckLocationPermissions = useCallback(async () => {
    let servicesEnabled = true;
    if (Platform.OS !== 'web') {
      try {
        servicesEnabled = await Location.hasServicesEnabledAsync();
      } catch {
        servicesEnabled = true;
      }
    }
    setLocationServicesEnabled(servicesEnabled);

    let fgGranted = false;
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      fgGranted = fg.status === 'granted';
      setForegroundPermission(fgGranted ? 'granted' : 'denied');
      setCanAskForeground(fg.canAskAgain ?? true);
    } catch (err) {
      if (__DEV__) console.warn('[DriverContext] Foreground permission check failed:', err);
      setForegroundPermission('unknown');
    }

    let bgGranted = false;
    if (Platform.OS !== 'web') {
      try {
        const bg = await Location.getBackgroundPermissionsAsync();
        bgGranted = bg.status === 'granted';
        setBackgroundPermission(bgGranted ? 'granted' : 'denied');
        setCanAskBackground(bg.canAskAgain ?? true);
      } catch (err) {
        if (__DEV__) console.warn('[DriverContext] Background permission check failed:', err);
        setBackgroundPermission('unknown');
      }
    } else {
      setBackgroundPermission('granted');
      setCanAskBackground(false);
    }

    if (fgGranted) {
      setErrorMessage((prev) =>
        prev && prev.toLowerCase().includes('location permission') ? null : prev
      );
    }

    return {
      foregroundGranted: fgGranted,
      backgroundGranted: bgGranted,
      servicesEnabled,
    };
  }, []);

  const requestLocationPermissions = useCallback(
    async (requireBackground = false) => {
      const fg = await Location.requestForegroundPermissionsAsync();
      const fgGranted = fg.status === 'granted';
      setForegroundPermission(fgGranted ? 'granted' : 'denied');
      setCanAskForeground(fg.canAskAgain ?? true);

      if (!fgGranted) {
        setErrorMessage(
          'Location permission is required. Open App Settings to allow location access.'
        );
        return false;
      }

      if (requireBackground && Platform.OS !== 'web') {
        const bg = await Location.requestBackgroundPermissionsAsync();
        setBackgroundPermission(bg.status === 'granted' ? 'granted' : 'denied');
        setCanAskBackground(bg.canAskAgain ?? true);
      }

      await recheckLocationPermissions();
      return true;
    },
    [recheckLocationPermissions]
  );

  const stopTrackingResources = useCallback(async () => {
    if (fgSubRef.current) {
      fgSubRef.current.remove();
      fgSubRef.current = null;
    }

    if (Platform.OS !== 'web') {
      try {
        const started = await Location.hasStartedLocationUpdatesAsync(
          BACKGROUND_LOCATION_TASK
        );
        if (started) {
          await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
        }
      } catch {
        // Ignore stop errors
      }
    }
    setBackgroundActive(false);

    try {
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    } catch {
      // Ignore keep-awake errors
    }

    if (socketRef.current) {
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSocketState('disconnected');
    void dismissDriverTripNotification();
  }, []);

  const flushQueue = useCallback(async () => {
    const activeTrip = tripRef.current;
    const activeToken = tokenRef.current;
    const activeServer = serverUrlRef.current;
    if (!activeTrip || !activeToken || isFlushingRef.current) return;

    isFlushingRef.current = true;
    setIsFlushingQueue(true);
    try {
      const rows = await getQueuedLocations(activeTrip._id);
      if (!rows.length) {
        setQueueCount(0);
        return;
      }

      const res = await recordLocationBatchApi(
        activeServer,
        activeToken,
        activeTrip._id,
        rows.map((r) => r.payload)
      );
      await removeQueuedLocations(rows.map((r) => r.id));
      const remaining = await getQueueCount(activeTrip._id);
      setQueueCount(remaining);
      if (res.latestTimestamp) {
        setLastAcceptedAt(new Date(res.latestTimestamp).getTime());
      } else if (res.processed > 0) {
        setLastAcceptedAt(Date.now());
      }
    } catch (err) {
      // Keep items in queue for next retry
      if (__DEV__) console.warn('[DriverContext] Queue flush failed:', err);
    } finally {
      isFlushingRef.current = false;
      setIsFlushingQueue(false);
    }
  }, []);

  const connectSocket = useCallback(
    (activeToken: string, activeServerUrl: string) => {
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }

      setSocketState('connecting');
      const socket = io(activeServerUrl, {
        auth: { token: activeToken },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      socket.on('connect', () => {
        setSocketState('connected');
        setErrorMessage((prev) =>
          prev && prev.startsWith('Socket') ? null : prev
        );
        void flushQueue();
        if (latestLocationRef.current) {
          socket.emit('driver:location', latestLocationRef.current);
        }
      });

      socket.on('disconnect', () => {
        setSocketState('disconnected');
      });

      socket.on('connect_error', (err) => {
        setSocketState('error');
        if (
          err.message === 'Invalid token' ||
          err.message === 'Authentication required'
        ) {
          // Stop infinite reconnect loop, clear session, and stop tracking
          socket.io.opts.reconnection = false;
          socket.removeAllListeners();
          socket.disconnect();
          socketRef.current = null;
          void stopTrackingResources();
          void clearAuthSession();
          setUser(null);
          setToken(null);
          setBus(null);
          setRoute(null);
          setTrip(null);
          setErrorMessage(
            'Session expired or unauthorized. Please sign in again.'
          );
        }
      });

      socket.on('location:accepted', (event: { timestamp?: string }) => {
        const ts = event?.timestamp
          ? new Date(event.timestamp).getTime()
          : Date.now();
        setLastAcceptedAt(Number.isFinite(ts) ? ts : Date.now());
      });

      socket.on('location:error', (event: { message?: string }) => {
        if (event?.message) {
          setErrorMessage(event.message);
        }
      });

      socketRef.current = socket;
    },
    [flushQueue, stopTrackingResources]
  );

  const startGpsTracking = useCallback(
    async (
      activeBusId: string,
      activeBusNumber: string | undefined,
      activeTrip: TripInfo,
      activeToken: string,
      activeServerUrl: string
    ) => {
      const fgPerm = await Location.requestForegroundPermissionsAsync();
      if (fgPerm.status !== 'granted') {
        setForegroundPermission('denied');
        setErrorMessage(
          'Location permission is required to stream live bus position.'
        );
        return false;
      }
      setForegroundPermission('granted');

      let bgGranted = false;
      if (Platform.OS !== 'web') {
        const bgPerm = await Location.requestBackgroundPermissionsAsync();
        bgGranted = bgPerm.status === 'granted';
        setBackgroundPermission(bgGranted ? 'granted' : 'denied');
      }

      const busTitle = formatBusTitle(activeBusNumber);
      await saveActiveTripContext({
        tripId: activeTrip._id,
        busId: activeBusId,
        busTitle,
        shift: activeTrip.shift,
        startedAt: activeTrip.startedAt,
        serverUrl: activeServerUrl,
      });

      void updateDriverTripNotification({
        busTitle,
        shift: activeTrip.shift,
        speed: null,
        queueCount: 0,
        force: true,
      });

      try {
        await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
      } catch {
        // Non-fatal on unsupported environments
      }

      if (fgSubRef.current) {
        fgSubRef.current.remove();
        fgSubRef.current = null;
      }

      // Use a single active GPS pipeline: prefer the Android/iOS background
      // location task on native (handles both foreground & background with one
      // GPS session) and only fall back to watchPositionAsync on web or if
      // starting background updates fails.
      let bgStarted = false;
      if (Platform.OS !== 'web') {
        try {
          const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(
            BACKGROUND_LOCATION_TASK
          );
          if (!alreadyStarted) {
            await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
              accuracy: Location.Accuracy.High,
              timeInterval: GPS_TIME_INTERVAL_MS,
              distanceInterval: GPS_DISTANCE_INTERVAL_M,
              deferredUpdatesInterval: 0,
              deferredUpdatesDistance: 0,
              pausesUpdatesAutomatically: false,
              showsBackgroundLocationIndicator: true,
              foregroundService: {
                notificationTitle: 'CampusBus Driver — Trip Active',
                notificationBody:
                  'Streaming live bus location in the background.',
                notificationColor: '#10B981',
              },
            });
          }
          bgStarted = true;
          setBackgroundActive(true);
        } catch (bgErr) {
          if (__DEV__) {
            console.warn(
              '[DriverContext] Background location start failed, falling back to foreground watcher:',
              bgErr
            );
          }
          setBackgroundActive(false);
        }
      }

      if (!bgStarted) {
        fgSubRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: GPS_TIME_INTERVAL_MS,
            distanceInterval: GPS_DISTANCE_INTERVAL_M,
          },
          async (loc) => {
            const payload = normalizeLocationObject(
              loc,
              activeBusId,
              activeTrip._id
            );
            if (!payload) return;

            setLatestLocation(payload);
            setLastFixAt(Date.now());

            if (socketRef.current?.connected) {
              socketRef.current.emit('driver:location', payload);
              void updateDriverTripNotification({
                busTitle,
                shift: activeTrip.shift,
                speed: payload.speed,
                queueCount: 0,
                timestamp: payload.timestamp,
              });
            } else {
              try {
                const res = await recordLocationApi(
                  activeServerUrl,
                  activeToken,
                  activeTrip._id,
                  payload
                );
                setLastAcceptedAt(
                  res.timestamp ? new Date(res.timestamp).getTime() : Date.now()
                );
                void updateDriverTripNotification({
                  busTitle,
                  shift: activeTrip.shift,
                  speed: payload.speed,
                  queueCount: 0,
                  timestamp: payload.timestamp,
                });
              } catch (err) {
                if (err instanceof ApiError && err.status === 401) {
                  await stopTrackingResources();
                  await clearAuthSession();
                  setUser(null);
                  setToken(null);
                  setTrip(null);
                  setErrorMessage('Session expired. Please sign in again.');
                  return;
                }
                if (
                  err instanceof ApiError &&
                  (err.status === 403 ||
                    (err.status === 404 && !err.message.startsWith('Route not found')))
                ) {
                  await clearActiveTripContext();
                  await stopTrackingResources();
                  setTrip(null);
                  setErrorMessage(err.message);
                  return;
                }
                await enqueueLocation(payload);
                const count = await getQueueCount(activeTrip._id);
                setQueueCount(count);
                void updateDriverTripNotification({
                  busTitle,
                  shift: activeTrip.shift,
                  speed: payload.speed,
                  queueCount: count,
                  timestamp: payload.timestamp,
                });
              }
            }
          }
        );
      }

      connectSocket(activeToken, activeServerUrl);
      const pending = await getQueueCount(activeTrip._id);
      setQueueCount(pending);
      return true;
    },
    [connectSocket, stopTrackingResources]
  );

  const loadDriverWorkspace = useCallback(
    async (
      activeUser: DriverUser,
      activeToken: string,
      activeServerUrl: string
    ) => {
      setDataLoading(true);
      try {
        const { buses } = await fetchBuses(activeServerUrl, activeToken);
        const driverId = activeUser.id || activeUser._id;
        const assignedBus =
          buses.find((b) => extractId(b.driverId) === String(driverId)) ||
          (activeUser.assignedBusId
            ? buses.find((b) => b._id === activeUser.assignedBusId)
            : undefined) ||
          null;

        setBus(assignedBus);
        if (!assignedBus) {
          setRoute(null);
          setTrip(null);
          setErrorMessage(
            'No bus is assigned to your driver account. Contact an administrator.'
          );
          return;
        }

        const routeId = extractId(assignedBus.routeId);
        const [routeRes, activeTripsRes] = await Promise.all([
          routeId
            ? fetchRoute(activeServerUrl, activeToken, routeId).catch(() => null)
            : Promise.resolve(null),
          fetchActiveTrips(activeServerUrl, activeToken),
        ]);

        setRoute(routeRes?.route ?? null);

        const activeTrip =
          activeTripsRes.trips.find(
            (t) =>
              t.status === 'active' &&
              extractId(t.driverId) === String(driverId) &&
              extractId(t.busId) === String(assignedBus._id)
          ) || null;

        setTrip(activeTrip);
        if (activeTrip) {
          setShift(activeTrip.shift || getDefaultShift());
          if (assignedBus.currentLocation) {
            setLatestLocation({
              busId: assignedBus._id,
              tripId: activeTrip._id,
              latitude: assignedBus.currentLocation.latitude,
              longitude: assignedBus.currentLocation.longitude,
              speed: assignedBus.currentLocation.speed,
              heading: assignedBus.currentLocation.heading,
              timestamp: assignedBus.currentLocation.timestamp,
              accuracy: assignedBus.currentLocation.accuracy,
            });
          }
          await startGpsTracking(
            assignedBus._id,
            assignedBus.busNumber,
            activeTrip,
            activeToken,
            activeServerUrl
          );
        } else {
          await clearActiveTripContext();
          await stopTrackingResources();
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not load assigned bus and trip.';
        setErrorMessage(msg);
      } finally {
        setDataLoading(false);
      }
    },
    [startGpsTracking, stopTrackingResources]
  );

  // Bootstrap auth session on app mount without blocking splash dismissal on slow network calls
  useEffect(() => {
    let mounted = true;
    (async () => {
      let storedServer = DEFAULT_SERVER_URL;
      let storedToken: string | null = null;
      let storedUser: DriverUser | null = null;

      try {
        const [resolvedServer, resolvedToken, resolvedUser] = await Promise.all([
          getServerUrl(),
          getAuthToken(),
          getStoredUser(),
        ]);
        storedServer = resolvedServer;
        storedToken = resolvedToken;
        storedUser = resolvedUser;
        if (!mounted) return;
        setServerUrl(storedServer);

        if (
          storedToken &&
          storedUser &&
          (storedUser.role === 'driver' || storedUser.role === 'student')
        ) {
          setToken(storedToken);
          setUser(storedUser);
        }
      } catch (err) {
        if (__DEV__) console.warn('[DriverContext] Startup storage read failed:', err);
      } finally {
        // Always release splash screen promptly after local storage check
        if (mounted) setIsBootstrapping(false);
      }

      if (!mounted || !storedToken) return;

      // Verify token & load workspace in the background after UI mounts
      try {
        const { user: verifiedUser } = await fetchMe(storedServer, storedToken);
        if (!mounted) return;
        if (verifiedUser.role !== 'driver' && verifiedUser.role !== 'student') {
          await clearAuthSession();
          setToken(null);
          setUser(null);
          setErrorMessage(
            'Admin accounts should use the CampusBus web portal.'
          );
        } else {
          await saveAuthSession(storedToken, verifiedUser);
          setToken(storedToken);
          setUser(verifiedUser);
          if (verifiedUser.role === 'driver') {
            await loadDriverWorkspace(verifiedUser, storedToken, storedServer);
          }
        }
      } catch (err) {
        if (!mounted) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          await clearAuthSession();
          setToken(null);
          setUser(null);
          setErrorMessage(err.message);
        } else if (
          storedUser &&
          (storedUser.role === 'driver' || storedUser.role === 'student')
        ) {
          setErrorMessage(
            'Unable to reach server. Showing cached session — check network or server URL.'
          );
        } else {
          if (__DEV__) console.warn('[DriverContext] Background session verify failed:', err);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [loadDriverWorkspace]);

  // Listen to background location task updates
  useEffect(() => {
    setBackgroundSyncListener((event) => {
      if (event.latestPayload) {
        setLatestLocation(event.latestPayload);
        setLastFixAt(Date.now());
      }
      if (event.acceptedTimestamp) {
        setLastAcceptedAt(new Date(event.acceptedTimestamp).getTime());
      }
      setQueueCount(event.queueCount);
      if (event.authRevoked) {
        setTrip(null);
        setUser(null);
        setToken(null);
        setBus(null);
        setRoute(null);
        void stopTrackingResources();
        setErrorMessage(event.error || 'Session expired. Please sign in again.');
      } else if (event.tripEndedOnServer) {
        setTrip(null);
        void stopTrackingResources();
        setErrorMessage(event.error || 'Trip ended on server.');
      }
    });
    return () => setBackgroundSyncListener(null);
  }, [stopTrackingResources]);

  // Check location permissions on mount and re-check when returning from Settings
  useEffect(() => {
    void Promise.resolve().then(() => recheckLocationPermissions());
  }, [recheckLocationPermissions]);

  // Flush queue, re-check permissions, ensure BG task + socket stay alive on resume
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void recheckLocationPermissions().then(async (perm) => {
          if (
            Platform.OS !== 'web' &&
            tripRef.current &&
            perm.foregroundGranted
          ) {
            try {
              const started = await Location.hasStartedLocationUpdatesAsync(
                BACKGROUND_LOCATION_TASK
              );
              if (!started) {
                await Location.startLocationUpdatesAsync(
                  BACKGROUND_LOCATION_TASK,
                  {
                    accuracy: Location.Accuracy.High,
                    timeInterval: GPS_TIME_INTERVAL_MS,
                    distanceInterval: GPS_DISTANCE_INTERVAL_M,
                    deferredUpdatesInterval: 0,
                    deferredUpdatesDistance: 0,
                    pausesUpdatesAutomatically: false,
                    showsBackgroundLocationIndicator: true,
                    foregroundService: {
                      notificationTitle: 'CampusBus Driver — Trip Active',
                      notificationBody:
                        'Streaming live bus location in the background.',
                      notificationColor: '#10B981',
                    },
                  }
                );
              }
              setBackgroundActive(true);
            } catch {
              // Ignore if OS denies background start
            }
          }
        });
        if (tripRef.current) {
          if (socketRef.current && !socketRef.current.connected) {
            socketRef.current.connect();
          }
          void getQueueCount(tripRef.current._id).then(setQueueCount);
          void flushQueue();
        }
      }
    });
    return () => sub.remove();
  }, [flushQueue, recheckLocationPermissions]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      void stopTrackingResources();
    };
  }, [stopTrackingResources]);

  const login = useCallback(
    async (email: string, password: string, customUrl?: string) => {
      setErrorMessage(null);
      const targetServer = customUrl
        ? await saveServerUrl(customUrl)
        : serverUrlRef.current;
      if (customUrl) setServerUrl(targetServer);

      const { token: newToken, user: loggedUser } = await loginUser(
        targetServer,
        email,
        password
      );
      if (loggedUser.role !== 'driver' && loggedUser.role !== 'student') {
        throw new Error(
          'Admin accounts should use the CampusBus web portal.'
        );
      }

      await saveAuthSession(newToken, loggedUser);
      setToken(newToken);
      setUser(loggedUser);
      if (loggedUser.role === 'driver') {
        await loadDriverWorkspace(loggedUser, newToken, targetServer);
      }
    },
    [loadDriverWorkspace]
  );

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      studentId?: string,
      customUrl?: string
    ) => {
      setErrorMessage(null);
      const targetServer = customUrl
        ? await saveServerUrl(customUrl)
        : serverUrlRef.current;
      if (customUrl) setServerUrl(targetServer);

      const { token: newToken, user: createdUser } = await registerStudent(
        targetServer,
        { name, email, password, studentId }
      );
      await saveAuthSession(newToken, createdUser);
      setToken(newToken);
      setUser(createdUser);
    },
    []
  );

  const updateUserProfile = useCallback(
    async (payload: {
      name?: string;
      email?: string;
      phone?: string;
      dob?: string;
      studentId?: string;
    }) => {
      if (!tokenRef.current) {
        throw new Error('You must be signed in to update your profile.');
      }
      const res = await updateProfileApi(
        serverUrlRef.current,
        tokenRef.current,
        payload
      );
      await saveAuthSession(tokenRef.current, res.user);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const uploadProfilePhoto = useCallback(
    async (photo: File | { uri: string; name: string; type: string }) => {
      if (!tokenRef.current) {
        throw new Error('You must be signed in to upload a profile photo.');
      }
      const res = await uploadProfilePhotoApi(
        serverUrlRef.current,
        tokenRef.current,
        photo
      );
      await saveAuthSession(tokenRef.current, res.user);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const deleteProfilePhoto = useCallback(async () => {
    if (!tokenRef.current) {
      throw new Error('You must be signed in to remove your profile photo.');
    }
    const res = await deleteProfilePhotoApi(
      serverUrlRef.current,
      tokenRef.current
    );
    await saveAuthSession(tokenRef.current, res.user);
    setUser(res.user);
    return res.user;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!tokenRef.current) return null;
    const res = await fetchMe(serverUrlRef.current, tokenRef.current);
    await saveAuthSession(tokenRef.current, res.user);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await stopTrackingResources();
    await clearActiveTripContext();
    await clearQueuedLocations();
    await clearAuthSession();
    setUser(null);
    setToken(null);
    setBus(null);
    setRoute(null);
    setTrip(null);
    setLatestLocation(null);
    setLastFixAt(null);
    setLastAcceptedAt(null);
    setQueueCount(0);
    setErrorMessage(null);
  }, [stopTrackingResources]);

  const updateServerUrl = useCallback(async (url: string) => {
    const normalized = await saveServerUrl(url);
    setServerUrl(normalized);
    return normalized;
  }, []);

  const refreshDriverData = useCallback(async () => {
    if (!user || !token) return;
    setErrorMessage(null);
    await loadDriverWorkspace(user, token, serverUrl);
  }, [user, token, serverUrl, loadDriverWorkspace]);

  const startTrip = useCallback(async () => {
    if (!bus || !token || !user) {
      setErrorMessage(
        'No bus is assigned to your account. Contact an administrator.'
      );
      return;
    }

    setErrorMessage(null);
    setTripActionLoading(true);
    try {
      const fgPerm = await Location.requestForegroundPermissionsAsync();
      if (fgPerm.status !== 'granted') {
        setForegroundPermission('denied');
        setErrorMessage(
          'Location permission denied. Enable location access in Settings to start a trip.'
        );
        return;
      }
      setForegroundPermission('granted');

      let createdTrip: TripInfo | null = null;
      try {
        const res = await startTripApi(serverUrl, token, bus._id, shift);
        createdTrip = res.trip;
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.status === 409 &&
          err.message.includes('already has an active trip')
        ) {
          const driverId = user.id || user._id;
          const activeRes = await fetchActiveTrips(serverUrl, token);
          createdTrip =
            activeRes.trips.find(
              (t) =>
                t.status === 'active' &&
                extractId(t.driverId) === String(driverId) &&
                extractId(t.busId) === String(bus._id)
            ) || null;
        }
        if (!createdTrip) throw err;
      }

      setTrip(createdTrip);
      if (createdTrip.shift) setShift(createdTrip.shift);
      setLastFixAt(null);
      setLastAcceptedAt(null);

      await startGpsTracking(
        bus._id,
        bus.busNumber,
        createdTrip,
        token,
        serverUrl
      );
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      }
    } catch (err) {
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Error
        ).catch(() => {});
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not start trip.'
      );
    } finally {
      setTripActionLoading(false);
    }
  }, [bus, token, user, serverUrl, shift, startGpsTracking]);

  const stopTrip = useCallback(async () => {
    if (!trip || !token) return;
    setErrorMessage(null);
    setTripActionLoading(true);
    try {
      await stopTripApi(serverUrl, token, trip._id);
      await clearQueuedLocations(trip._id);
      await clearActiveTripContext();
      await stopTrackingResources();
      if (Platform.OS !== 'web') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
          () => {}
        );
      }
      setTrip(null);
      setLatestLocation(null);
      setLastFixAt(null);
      setLastAcceptedAt(null);
      setQueueCount(0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not stop trip.'
      );
    } finally {
      setTripActionLoading(false);
    }
  }, [trip, token, serverUrl, stopTrackingResources]);

  const value = useMemo<DriverContextValue>(
    () => ({
      isBootstrapping,
      user,
      token,
      serverUrl,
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
      foregroundPermission,
      backgroundPermission,
      canAskForeground,
      canAskBackground,
      locationServicesEnabled,
      recheckLocationPermissions,
      requestLocationPermissions,
      login,
      register,
      updateUserProfile,
      uploadProfilePhoto,
      deleteProfilePhoto,
      refreshProfile,
      logout,
      updateServerUrl,
      refreshDriverData,
      startTrip,
      stopTrip,
      flushQueue,
    }),
    [
      isBootstrapping,
      user,
      token,
      serverUrl,
      bus,
      route,
      trip,
      shift,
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
      foregroundPermission,
      backgroundPermission,
      canAskForeground,
      canAskBackground,
      locationServicesEnabled,
      recheckLocationPermissions,
      requestLocationPermissions,
      login,
      register,
      updateUserProfile,
      uploadProfilePhoto,
      deleteProfilePhoto,
      refreshProfile,
      logout,
      updateServerUrl,
      refreshDriverData,
      startTrip,
      stopTrip,
      flushQueue,
    ]
  );

  return (
    <DriverContext.Provider value={value}>{children}</DriverContext.Provider>
  );
}

export function useDriver(): DriverContextValue {
  const ctx = useContext(DriverContext);
  if (!ctx) {
    throw new Error('useDriver must be used within a DriverProvider');
  }
  return ctx;
}
