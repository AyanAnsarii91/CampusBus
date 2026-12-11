import React from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';

import { useDriver } from '@/context/DriverContext';

import { ProfileAvatarCard, type ProfilePalette } from './ProfileAvatarCard';
import { ProfileDetailsCard } from './ProfileDetailsCard';
import { styles } from './ProfilePanel.styles';

export function ProfilePanel() {
  const {
    user,
    bus,
    serverUrl,
    updateUserProfile,
    uploadProfilePhoto,
    deleteProfilePhoto,
    logout,
  } = useDriver();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const palette: ProfilePalette = isDark
    ? {
        card: '#111827',
        cardAlt: '#0B1220',
        border: '#1F2937',
        text: '#F9FAFB',
        muted: '#9CA3AF',
        accent: '#2563EB',
        danger: '#EF4444',
      }
    : {
        card: '#FFFFFF',
        cardAlt: '#F8FAFC',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        accent: '#2563EB',
        danger: '#DC2626',
      };

  const completion =
    [
      Boolean(user?.name?.trim()),
      Boolean(user?.email?.trim()),
      Boolean(user?.phone?.trim()),
      Boolean(user?.dob?.trim()),
      Boolean(user?.photoUrl || user?.profilePhoto),
    ].filter(Boolean).length * 20;

  return (
    <View style={styles.wrapper}>
      <ProfileAvatarCard
        user={user}
        completion={completion}
        uploadProfilePhoto={uploadProfilePhoto}
        deleteProfilePhoto={deleteProfilePhoto}
        palette={palette}
      />

      <ProfileDetailsCard
        user={user}
        bus={bus}
        updateUserProfile={updateUserProfile}
        palette={palette}
      />

      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}>
        <Text style={[styles.sectionLabel, { color: palette.muted }]}>
          CONNECTION
        </Text>
        <Text
          style={[styles.serverText, { color: palette.muted }]}
          numberOfLines={1}>
          Server: {serverUrl}
        </Text>
        <Pressable
          onPress={() => void logout()}
          style={[styles.logoutBtn, { borderColor: palette.danger }]}>
          <Text style={[styles.logoutText, { color: palette.danger }]}>
            Sign Out
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
