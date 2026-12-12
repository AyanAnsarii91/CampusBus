import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const DRIVER_LIVE_ID = 'campusbus-driver-live-trip';
const STUDENT_LIVE_ID = 'campusbus-student-live-eta';

const DRIVER_CHANNEL = 'driver-live-trip';
const STUDENT_CHANNEL = 'student-live-eta';
const STOP_ALERT_CHANNEL = 'stop-alerts';

let channelsReady = false;
let lastDriverNotifAt = 0;
let lastStudentNotifAt = 0;
let lastStudentKey = '';

if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const id = notification.request.identifier;
        const isOngoingLive = id === DRIVER_LIVE_ID || id === STUDENT_LIVE_ID;
        return {
          shouldShowBanner: !isOngoingLive,
          shouldShowList: true,
          shouldPlaySound: !isOngoingLive,
          shouldSetBadge: false,
        };
      },
    });
  } catch (err) {
    if (__DEV__) console.warn('[Notifications] Handler registration failed:', err);
  }
}

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsReady) return;
  channelsReady = true;
  try {
    await Promise.all([
      Notifications.setNotificationChannelAsync(DRIVER_CHANNEL, {
        name: 'Driver Live Trip Status',
        importance: 2, // LOW (silent, visible in tray/lock screen)
        enableVibrate: false,
        showBadge: false,
      }),
      Notifications.setNotificationChannelAsync(STUDENT_CHANNEL, {
        name: 'Live Bus ETA',
        importance: 2, // LOW (silent, visible in tray/lock screen)
        enableVibrate: false,
        showBadge: false,
      }),
      Notifications.setNotificationChannelAsync(STOP_ALERT_CHANNEL, {
        name: 'Bus Stop Alerts',
        importance: 4, // HIGH
        vibrationPattern: [0, 250, 250, 250],
      }),
    ]);
  } catch {
    channelsReady = false;
  }
}

export async function requestAppNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status === 'granted') {
      await ensureNotificationChannels();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function fmtTime(isoOrNow?: string | number | null): string {
  const d = isoOrNow ? new Date(isoOrNow) : new Date();
  if (Number.isNaN(d.getTime())) return 'now';
  return d.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export async function updateDriverTripNotification(params: {
  busTitle: string;
  shift: string;
  speed: number | null;
  queueCount: number;
  timestamp?: string | null;
  force?: boolean;
}): Promise<void> {
  if (Platform.OS === 'web') return;
  const now = Date.now();
  if (!params.force && now - lastDriverNotifAt < 15000) return;

  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;
    await ensureNotificationChannels();
    lastDriverNotifAt = now;

    const speedPart =
      params.speed != null ? `${Math.round(params.speed)} km/h` : '-- km/h';
    const queuePart =
      params.queueCount > 0 ? ` · ${params.queueCount} queued` : '';
    const timePart = fmtTime(params.timestamp);
    const shiftLabel = params.shift === 'evening' ? 'Evening' : 'Morning';

    await Notifications.scheduleNotificationAsync({
      identifier: DRIVER_LIVE_ID,
      content: {
        title: `${params.busTitle} · Trip Active (${shiftLabel})`,
        body: `Speed: ${speedPart} · Last GPS: ${timePart}${queuePart}`,
        sound: false,
        sticky: true,
        ...(Platform.OS === 'android' ? { channelId: DRIVER_CHANNEL } : {}),
      },
      trigger: null,
    });
  } catch {
    // Non-fatal
  }
}

export async function dismissDriverTripNotification(): Promise<void> {
  if (Platform.OS === 'web') return;
  lastDriverNotifAt = 0;
  try {
    await Notifications.dismissNotificationAsync(DRIVER_LIVE_ID);
  } catch {
    // Ignore
  }
}

export async function updateStudentLiveEtaNotification(params: {
  busTitle: string;
  stopName: string;
  etaMinutes?: number | null;
  etaArrival?: string | null;
  delayLabel?: string | null;
  speed?: number | null;
  statusText?: string | null;
  force?: boolean;
}): Promise<void> {
  if (Platform.OS === 'web') return;
  const now = Date.now();
  const stateKey = `${params.busTitle}|${params.stopName}|${params.etaMinutes ?? ''}|${params.statusText ?? ''}`;
  if (
    !params.force &&
    now - lastStudentNotifAt < 25000 &&
    stateKey === lastStudentKey
  ) {
    return;
  }
  if (!params.force && now - lastStudentNotifAt < 15000) {
    return;
  }

  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;
    await ensureNotificationChannels();
    lastStudentNotifAt = now;
    lastStudentKey = stateKey;

    const parts: string[] = [];
    if (params.statusText) {
      parts.push(params.statusText);
    } else if (params.etaMinutes != null) {
      const clock = params.etaArrival ? ` (${fmtTime(params.etaArrival)})` : '';
      parts.push(`ETA: ~${params.etaMinutes} min${clock}`);
    }
    if (params.delayLabel) parts.push(params.delayLabel);
    if (params.speed != null) parts.push(`${Math.round(params.speed)} km/h`);

    await Notifications.scheduleNotificationAsync({
      identifier: STUDENT_LIVE_ID,
      content: {
        title: `${params.busTitle} · ${params.stopName}`,
        body: parts.join(' · ') || 'Tracking live bus updates',
        sound: false,
        sticky: true,
        ...(Platform.OS === 'android' ? { channelId: STUDENT_CHANNEL } : {}),
      },
      trigger: null,
    });
  } catch {
    // Non-fatal
  }
}

export async function dismissStudentLiveEtaNotification(): Promise<void> {
  if (Platform.OS === 'web') return;
  lastStudentNotifAt = 0;
  lastStudentKey = '';
  try {
    await Notifications.dismissNotificationAsync(STUDENT_LIVE_ID);
  } catch {
    // Ignore
  }
}

export async function sendStopFiveMinAlert(message: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await ensureNotificationChannels();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'CampusBus · 5-Min Alert',
      body: message,
      sound: true,
      ...(Platform.OS === 'android' ? { channelId: STOP_ALERT_CHANNEL } : {}),
    },
    trigger: null,
  });
}
