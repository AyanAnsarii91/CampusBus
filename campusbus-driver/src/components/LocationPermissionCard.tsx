import React from 'react';
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useDriver } from '@/context/DriverContext';

interface LocationPermissionCardProps {
  mode: 'driver' | 'student';
  tripActive?: boolean;
}

export function LocationPermissionCard({
  mode,
  tripActive = false,
}: LocationPermissionCardProps) {
  const [batteryTipDismissed, setBatteryTipDismissed] = React.useState(false);
  const {
    foregroundPermission,
    backgroundPermission,
    canAskForeground,
    locationServicesEnabled,
    requestLocationPermissions,
  } = useDriver();

  if (Platform.OS === 'web') return null;

  const needsForeground = foregroundPermission === 'denied';
  const needsBackground =
    mode === 'driver' &&
    foregroundPermission === 'granted' &&
    backgroundPermission === 'denied';
  const showBatteryTip =
    mode === 'driver' &&
    tripActive &&
    foregroundPermission === 'granted' &&
    backgroundPermission === 'granted' &&
    !batteryTipDismissed;

  if (
    locationServicesEnabled &&
    !needsForeground &&
    !needsBackground &&
    !showBatteryTip
  ) {
    return null;
  }

  let title = 'Location Access Needed';
  let body =
    'Allow location access so CampusBus can stream and display live positions.';
  let tone: 'danger' | 'warning' = 'danger';

  if (!locationServicesEnabled) {
    title = 'Device GPS is Off';
    body =
      'Turn on Location / GPS in your device settings to enable live tracking.';
    tone = 'danger';
  } else if (needsForeground) {
    title = 'Location Permission Blocked';
    body =
      mode === 'driver'
        ? 'Location access is required to start trips and stream live bus GPS. Grant access or open App Settings and enable Location.'
        : 'Location access is blocked. Enable Location in App Settings if you want to use device location features.';
    tone = 'danger';
  } else if (needsBackground) {
    title = 'Background Location Needed';
    body =
      'Location is set to "While using the app". For reliable GPS when minimized or screen-locked, open App Settings → Permissions → Location → Allow all the time, and set Battery to Unrestricted.';
    tone = 'warning';
  } else if (showBatteryTip) {
    title = 'Keep Background GPS Uninterrupted';
    body =
      'If GPS pauses when your screen locks, open App Settings → Battery and select "Unrestricted" so Android does not throttle background location.';
    tone = 'warning';
  }

  const isDanger = tone === 'danger';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDanger
            ? 'rgba(239, 68, 68, 0.10)'
            : 'rgba(245, 158, 11, 0.12)',
          borderColor: isDanger
            ? 'rgba(239, 68, 68, 0.4)'
            : 'rgba(245, 158, 11, 0.45)',
        },
      ]}>
      <Text
        style={[
          styles.title,
          { color: isDanger ? '#EF4444' : '#D97706' },
        ]}>
        {title}
      </Text>
      <Text
        style={[
          styles.body,
          { color: isDanger ? '#EF4444' : '#B45309' },
        ]}>
        {body}
      </Text>

      <View style={styles.actions}>
        {needsForeground && canAskForeground ? (
          <Pressable
            onPress={() => void requestLocationPermissions(mode === 'driver')}
            style={[
              styles.btn,
              { backgroundColor: isDanger ? '#EF4444' : '#D97706' },
            ]}>
            <Text style={styles.btnText}>Grant Permission</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => void Linking.openSettings()}
          style={[
            styles.btn,
            { backgroundColor: isDanger ? '#DC2626' : '#D97706' },
          ]}>
          <Text style={styles.btnText}>
            {showBatteryTip ? 'App Battery Settings' : 'Open App Settings'}
          </Text>
        </Pressable>

        {showBatteryTip ? (
          <Pressable
            onPress={() => setBatteryTipDismissed(true)}
            style={styles.dismissBtn}>
            <Text style={styles.dismissText}>Dismiss</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
  },
  body: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  btn: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  dismissBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dismissText: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
