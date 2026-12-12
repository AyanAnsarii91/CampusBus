import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfilePanel } from '@/components/ProfilePanel';
import { BottomTabInset, MaxContentWidth } from '@/constants/theme';
import { useDriver } from '@/context/DriverContext';

export default function ProfileTabScreen() {
  const { user } = useDriver();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const palette = isDark
    ? { bg: '#090D16', text: '#F9FAFB', muted: '#9CA3AF' }
    : { bg: '#F3F6FA', text: '#0F172A', muted: '#64748B' };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag">
          <View style={styles.header}>
            <Text style={[styles.eyebrow, { color: palette.muted }]}>
              {user?.role === 'driver' ? 'DRIVER ACCOUNT' : 'STUDENT ACCOUNT'}
            </Text>
            <Text style={[styles.title, { color: palette.text }]}>Profile</Text>
          </View>
          <ProfilePanel />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: BottomTabInset + 48,
    gap: 14,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    gap: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
});
