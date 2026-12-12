import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

/**
 * Checks for an OTA update in non-dev native builds when expo-updates is enabled.
 * Never runs in Expo Dev Client (__DEV__), on web, or when updates are disabled.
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
    await Updates.reloadAsync();
    return true;
  } catch (err) {
    console.warn('[OTA Updates] Update check skipped or failed:', err);
    return false;
  }
}
