import * as FileSystem from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';

import { StatusPill } from '@/components/StatusPill';
import type { DriverUser } from '@/types/driver';

import { styles } from './ProfilePanel.styles';

export interface ProfilePalette {
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  danger: string;
}

interface ProfileAvatarCardProps {
  user: DriverUser | null;
  completion: number;
  uploadProfilePhoto: (
    photo: File | { uri: string; name: string; type: string }
  ) => Promise<DriverUser>;
  deleteProfilePhoto: () => Promise<DriverUser>;
  palette: ProfilePalette;
}

export function ProfileAvatarCard({
  user,
  completion,
  uploadProfilePhoto,
  deleteProfilePhoto,
  palette,
}: ProfileAvatarCardProps) {
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const initials = (user?.name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const deleteTempFileQuietly = (uri: string | null | undefined) => {
    if (!uri || Platform.OS === 'web') return;
    try {
      const f = new FileSystem.File(uri);
      if (f.exists) f.delete();
    } catch {
      // Ignore cleanup errors for temporary manipulated images
    }
  };

  const compressToUnder100Kb = async (uri: string): Promise<string> => {
    if (typeof uri !== 'string' || !uri.trim()) {
      throw new Error('Selected photo does not have a valid file URI.');
    }
    const pass1 = await ImageManipulator.manipulateAsync(
      uri.trim(),
      [{ resize: { width: 512 } }],
      { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
    );
    if (!pass1?.uri || typeof pass1.uri !== 'string') {
      throw new Error('Image compression failed to produce a valid output URI.');
    }
    try {
      const fileInfo = new FileSystem.File(pass1.uri);
      if (fileInfo.exists && fileInfo.size != null && fileInfo.size <= 100 * 1024) {
        return pass1.uri;
      }
    } catch {
      // Proceed to pass2 if size check unavailable
    }
    const pass2 = await ImageManipulator.manipulateAsync(
      pass1.uri,
      [{ resize: { width: 320 } }],
      { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG }
    );
    deleteTempFileQuietly(pass1.uri);
    if (!pass2?.uri || typeof pass2.uri !== 'string') {
      throw new Error('Image compression failed to produce a valid output URI.');
    }
    return pass2.uri;
  };

  const normalizeWebMime = (file: File): string => {
    const raw = (file.type || '').toLowerCase().trim();
    if (raw === 'image/jpg' || raw === 'image/pjpeg') return 'image/jpeg';
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(raw)) {
      return raw;
    }
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
    if (name.endsWith('.png')) return 'image/png';
    if (name.endsWith('.webp')) return 'image/webp';
    if (name.endsWith('.gif')) return 'image/gif';
    return '';
  };

  const handleNativePickPhoto = async (source: 'gallery' | 'camera') => {
    setPhotoError(null);
    setPhotoMessage(null);
    let compressedUri: string | null = null;

    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (perm.status !== 'granted') {
        setPhotoError(
          source === 'camera'
            ? 'Camera permission is required to take a profile photo.'
            : 'Photo library permission is required to choose a profile photo.'
        );
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      const rawUri = result.assets[0].uri;
      setPreviewUri(rawUri);
      setUploadingPhoto(true);

      compressedUri = await compressToUnder100Kb(rawUri);
      setPreviewUri(compressedUri);
      await uploadProfilePhoto({
        uri: compressedUri,
        name: 'profile.jpg',
        type: 'image/jpeg',
      });
      setPhotoMessage('Profile photo compressed and uploaded.');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Failed to upload profile photo.'
      );
    } finally {
      deleteTempFileQuietly(compressedUri);
      setUploadingPhoto(false);
      setPreviewUri(null);
    }
  };

  const handleWebPickPhoto = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      void handleNativePickPhoto('gallery');
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      setPhotoError(null);
      setPhotoMessage(null);

      const mime = normalizeWebMime(file);
      if (!mime) {
        setPhotoError('Please select a JPG, PNG, WEBP, or GIF image.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setPhotoError('Photo size must be less than 5MB.');
        return;
      }

      const normalizedFile =
        file.type === mime ? file : new File([file], file.name || 'profile.jpg', { type: mime });
      const objectUrl = URL.createObjectURL(normalizedFile);
      setPreviewUri(objectUrl);
      setUploadingPhoto(true);
      try {
        await uploadProfilePhoto(normalizedFile);
        setPhotoMessage('Profile photo updated successfully.');
      } catch (err) {
        setPhotoError(
          err instanceof Error ? err.message : 'Failed to upload profile photo.'
        );
      } finally {
        setUploadingPhoto(false);
        setPreviewUri(null);
        URL.revokeObjectURL(objectUrl);
      }
    };
    input.click();
  };

  const performRemovePhoto = async () => {
    setPhotoError(null);
    setPhotoMessage(null);
    setUploadingPhoto(true);
    try {
      await deleteProfilePhoto();
      setPreviewUri(null);
      setPhotoMessage('Profile photo removed.');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Could not remove profile photo.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    if (Platform.OS === 'web') {
      void performRemovePhoto();
      return;
    }
    Alert.alert(
      'Remove Profile Photo?',
      'Your avatar will revert to your initials.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void performRemovePhoto(),
        },
      ]
    );
  };

  const displayedPhotoUri = previewUri || user?.photoUrl || null;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}>
      <View style={styles.avatarRow}>
        <View style={styles.avatar}>
          {displayedPhotoUri ? (
            <Image
              source={{ uri: displayedPhotoUri }}
              style={styles.avatarImg}
              contentFit="cover"
            />
          ) : (
            <Text style={styles.avatarText}>{initials || 'U'}</Text>
          )}
          {uploadingPhoto ? (
            <View style={styles.avatarOverlay}>
              <ActivityIndicator color="#FFFFFF" size="small" />
            </View>
          ) : null}
        </View>
        <View style={styles.flexOne}>
          <Text style={[styles.profileName, { color: palette.text }]}>
            {user?.name || 'Account'}
          </Text>
          <Text style={[styles.profileEmail, { color: palette.muted }]}>
            {user?.email}
          </Text>
          <View style={styles.roleWrap}>
            <StatusPill
              label={user?.role === 'driver' ? 'DRIVER' : 'STUDENT'}
              tone={user?.role === 'driver' ? 'success' : 'info'}
            />
          </View>
        </View>
      </View>

      <View style={styles.progressBlock}>
        <View style={styles.progressHeader}>
          <Text style={[styles.progressLabel, { color: palette.muted }]}>
            Profile Completion
          </Text>
          <Text style={[styles.progressVal, { color: palette.text }]}>
            {completion}%
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: palette.border }]}>
          <View
            style={[
              styles.fill,
              { width: `${completion}%`, backgroundColor: palette.accent },
            ]}
          />
        </View>
      </View>

      <View style={styles.photoActionsRow}>
        <Pressable
          onPress={handleWebPickPhoto}
          disabled={uploadingPhoto}
          style={[
            styles.photoBtn,
            { backgroundColor: palette.cardAlt, borderColor: palette.border },
          ]}>
          <Text style={[styles.photoBtnText, { color: palette.accent }]}>
            {Platform.OS === 'web'
              ? user?.photoUrl
                ? 'Change Photo'
                : 'Upload Photo'
              : 'Gallery'}
          </Text>
        </Pressable>

        {Platform.OS !== 'web' ? (
          <Pressable
            onPress={() => void handleNativePickPhoto('camera')}
            disabled={uploadingPhoto}
            style={[
              styles.photoBtn,
              { backgroundColor: palette.cardAlt, borderColor: palette.border },
            ]}>
            <Text style={[styles.photoBtnText, { color: palette.accent }]}>
              Camera
            </Text>
          </Pressable>
        ) : null}

        {user?.photoUrl ? (
          <Pressable
            onPress={handleRemovePhoto}
            disabled={uploadingPhoto}
            style={[
              styles.photoBtn,
              { backgroundColor: palette.cardAlt, borderColor: palette.danger },
            ]}>
            <Text style={[styles.photoBtnText, { color: palette.danger }]}>
              Remove
            </Text>
          </Pressable>
        ) : null}
      </View>

      {photoError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{photoError}</Text>
        </View>
      ) : null}
      {photoMessage ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{photoMessage}</Text>
        </View>
      ) : null}
    </View>
  );
}
