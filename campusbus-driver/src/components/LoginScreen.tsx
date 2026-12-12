import React, { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEFAULT_SERVER_URL } from '@/constants/config';
import { useDriver } from '@/context/DriverContext';

export function LoginScreen() {
  const { login, register, serverUrl, errorMessage, clearError } = useDriver();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServer, setCustomServer] = useState(serverUrl);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const palette = isDark
    ? {
        bg: '#090D16',
        card: '#111827',
        cardAlt: '#0B1220',
        border: '#1F2937',
        inputBg: '#0B1220',
        text: '#F9FAFB',
        muted: '#9CA3AF',
        accent: '#2563EB',
      }
    : {
        bg: '#F3F6FA',
        card: '#FFFFFF',
        cardAlt: '#F8FAFC',
        border: '#E2E8F0',
        inputBg: '#F8FAFC',
        text: '#0F172A',
        muted: '#64748B',
        accent: '#2563EB',
      };

  const handleSubmit = async () => {
    Keyboard.dismiss();
    clearError();
    setLocalError(null);

    if (mode === 'register') {
      if (!name.trim() || !email.trim() || !password) {
        setLocalError('Name, email, and password are required.');
        return;
      }
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters.');
        return;
      }
    } else if (!email.trim() || !password) {
      setLocalError('Enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const serverOverride =
        __DEV__ && showServerConfig ? customServer.trim() : undefined;
      if (mode === 'register') {
        await register(
          name.trim(),
          email.trim(),
          password,
          studentId.trim() || undefined,
          serverOverride
        );
      } else {
        await login(email.trim(), password, serverOverride);
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = localError || errorMessage;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          <View style={styles.brandBlock}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>CAMPUSBUS MOBILE</Text>
            </View>
            <Text style={[styles.title, { color: palette.text }]}>
              {mode === 'login' ? 'Welcome Back' : 'Student Sign Up'}
            </Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              {mode === 'login'
                ? 'Sign in as a Student to track buses live, or as a Driver to start trips and stream GPS.'
                : 'Create your CampusBus student account to track buses, stops, and live ETAs.'}
            </Text>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <View
              style={[
                styles.modeRow,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              {(['login', 'register'] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => {
                      Keyboard.dismiss();
                      setMode(tab);
                      setLocalError(null);
                      clearError();
                    }}
                    style={[
                      styles.modeTab,
                      active && { backgroundColor: palette.accent },
                    ]}>
                    <Text
                      style={[
                        styles.modeTabText,
                        { color: active ? '#FFFFFF' : palette.muted },
                      ]}>
                      {tab === 'login' ? 'Sign In' : 'Student Sign Up'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {activeError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{activeError}</Text>
              </View>
            ) : null}

            {mode === 'register' ? (
              <>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: palette.muted }]}>
                    Full Name
                  </Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Asha Sharma"
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.inputBg,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: palette.muted }]}>
                    Student ID (Optional)
                  </Text>
                  <TextInput
                    value={studentId}
                    onChangeText={setStudentId}
                    placeholder="e.g. CS2026-042"
                    placeholderTextColor={palette.muted}
                    autoCapitalize="characters"
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.inputBg,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                  />
                </View>
              </>
            ) : null}

            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.muted }]}>
                Email
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="student@campusbus.demo"
                placeholderTextColor={palette.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inputBg,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.muted }]}>
                Password
              </Text>
              <View style={styles.passwordRow}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder={
                    mode === 'register' ? 'Min 8 characters' : 'Enter password'
                  }
                  placeholderTextColor={palette.muted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    styles.passwordInput,
                    {
                      backgroundColor: palette.inputBg,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  style={[
                    styles.toggleBtn,
                    {
                      backgroundColor: palette.inputBg,
                      borderColor: palette.border,
                    },
                  ]}>
                  <Text style={[styles.toggleText, { color: palette.muted }]}>
                    {showPassword ? 'Hide' : 'Show'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {__DEV__ ? (
              <>
                <Pressable
                  onPress={() => setShowServerConfig((v) => !v)}
                  style={styles.serverToggle}>
                  <Text style={[styles.serverToggleText, { color: palette.muted }]}>
                    {showServerConfig ? 'Hide Server URL' : 'Server Settings'}
                  </Text>
                </Pressable>

                {showServerConfig ? (
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.muted }]}>
                      Backend URL (Dev Only)
                    </Text>
                    <TextInput
                      value={customServer}
                      onChangeText={setCustomServer}
                      placeholder={DEFAULT_SERVER_URL}
                      placeholderTextColor={palette.muted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.inputBg,
                          borderColor: palette.border,
                          color: palette.text,
                        },
                      ]}
                    />
                  </View>
                ) : null}
              </>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submitBtn,
                {
                  backgroundColor: palette.accent,
                  opacity: submitting ? 0.7 : pressed ? 0.88 : 1,
                },
              ]}>
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  {mode === 'login' ? 'Sign In' : 'Create Student Account'}
                </Text>
              )}
            </Pressable>
          </View>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 48,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  brandBlock: {
    marginBottom: 22,
    gap: 8,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(37, 99, 235, 0.14)',
    borderColor: 'rgba(37, 99, 235, 0.4)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    color: '#3B82F6',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  modeRow: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  passwordRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
  },
  toggleBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  serverToggle: {
    alignSelf: 'flex-end',
  },
  serverToggleText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  submitBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
