import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import { getActiveTripContext } from '@/services/storage';

/**
 * Checks for an OTA update in non-dev native builds when expo-updates is enabled.
 * Never runs in Expo Dev Client (__DEV__), on web, or when updates are disabled.
 * Defers reload if a driver trip is currently active so live tracking is not interrupted.
 */
export async function checkAndApplyOtaUpdate(): Promise<boolean> {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
    return false;
  }

  try {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) {
      return false;
    }

    await Updates.fetchUpdateAsync();
    const activeTrip = await getActiveTripContext();
    if (activeTrip) {
      // Update is downloaded and cached; it will apply on next cold start after trip ends
      return false;
    }

    await Updates.reloadAsync();
    return true;
  } catch (err) {
    if (__DEV__) {
      console.warn('[OTA Updates] Update check skipped or failed:', err);
    }
    return false;
  }
}
