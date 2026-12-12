import React, { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { formatBusTitle } from '@/services/locationUtils';
import type { BusInfo, DriverUser } from '@/types/driver';

import type { ProfilePalette } from './ProfileAvatarCard';
import { styles } from './ProfilePanel.styles';

interface ProfileDetailsCardProps {
  user: DriverUser | null;
  bus: BusInfo | null;
  updateUserProfile: (payload: {
    name?: string;
    email?: string;
    phone?: string;
    dob?: string;
    studentId?: string;
  }) => Promise<DriverUser>;
  palette: ProfilePalette;
}

export function ProfileDetailsCard({
  user,
  bus,
  updateUserProfile,
  palette,
}: ProfileDetailsCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [dob, setDob] = useState(user?.dob || '');
  const [studentId, setStudentId] = useState(user?.studentId || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleEnterEdit = () => {
    setName(user?.name || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
    setDob(user?.dob || '');
    setStudentId(user?.studentId || '');
    setError(null);
    setSuccess(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    Keyboard.dismiss();
    setName(user?.name || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
    setDob(user?.dob || '');
    setStudentId(user?.studentId || '');
    setError(null);
    setIsEditing(false);
  };

  const handleSave = async () => {
    Keyboard.dismiss();
    setError(null);
    setSuccess(null);
    if (!name.trim() || !email.trim()) {
      setError('Name and email cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        dob: dob.trim(),
        ...(user?.role === 'student' ? { studentId: studentId.trim() } : {}),
      });
      setSuccess('Profile updated successfully.');
      setIsEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}>
      <View style={styles.cardHeaderRow}>
        <Text style={[styles.sectionLabel, { color: palette.muted }]}>
          ACCOUNT DETAILS
        </Text>
        {!isEditing ? (
          <Pressable
            onPress={handleEnterEdit}
            style={[
              styles.editToggleBtn,
              { backgroundColor: palette.cardAlt, borderColor: palette.border },
            ]}>
            <Text style={[styles.editToggleText, { color: palette.accent }]}>
              Edit
            </Text>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
      {success ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{success}</Text>
        </View>
      ) : null}

      {!isEditing ? (
        <View style={styles.readOnlyList}>
          <View
            style={[styles.readOnlyRow, { borderBottomColor: palette.border }]}>
            <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
              Full Name
            </Text>
            <Text style={[styles.readOnlyVal, { color: palette.text }]}>
              {user?.name || 'Not set'}
            </Text>
          </View>

          <View
            style={[styles.readOnlyRow, { borderBottomColor: palette.border }]}>
            <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
              Email
            </Text>
            <Text style={[styles.readOnlyVal, { color: palette.text }]}>
              {user?.email || 'Not set'}
            </Text>
          </View>

          <View
            style={[styles.readOnlyRow, { borderBottomColor: palette.border }]}>
            <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
              Phone
            </Text>
            <Text
              style={[
                styles.readOnlyVal,
                { color: user?.phone ? palette.text : palette.muted },
              ]}>
              {user?.phone || 'Not set'}
            </Text>
          </View>

          <View
            style={[styles.readOnlyRow, { borderBottomColor: palette.border }]}>
            <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
              Date of Birth
            </Text>
            <Text
              style={[
                styles.readOnlyVal,
                { color: user?.dob ? palette.text : palette.muted },
              ]}>
              {user?.dob || 'Not set'}
            </Text>
          </View>

          {user?.role === 'student' ? (
            <View
              style={[
                styles.readOnlyRow,
                { borderBottomColor: palette.border },
              ]}>
              <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
                Student ID
              </Text>
              <Text
                style={[
                  styles.readOnlyVal,
                  { color: user?.studentId ? palette.text : palette.muted },
                ]}>
                {user?.studentId || 'Not assigned'}
              </Text>
            </View>
          ) : null}

          {user?.role === 'driver' ? (
            <View style={styles.readOnlyRowLast}>
              <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
                Assigned Bus
              </Text>
              <Text
                style={[
                  styles.readOnlyVal,
                  { color: bus ? palette.text : palette.muted },
                ]}>
                {bus ? formatBusTitle(bus.busNumber) : 'Unassigned'}
              </Text>
            </View>
          ) : (
            <View style={styles.readOnlyRowLast}>
              <Text style={[styles.readOnlyKey, { color: palette.muted }]}>
                Assigned Bus
              </Text>
              <Text
                style={[
                  styles.readOnlyVal,
                  { color: user?.assignedBusId ? palette.text : palette.muted },
                ]}>
                {user?.assignedBusId ? 'Configured' : 'Not assigned'}
              </Text>
            </View>
          )}
        </View>
      ) : (
        <>
          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.muted }]}>
              Full Name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Full Name"
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.cardAlt,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.muted }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor={palette.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.input,
                {
                  backgroundColor: palette.cardAlt,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.muted }]}>Phone</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="+91 98765 43210"
              placeholderTextColor={palette.muted}
              keyboardType="phone-pad"
              style={[
                styles.input,
                {
                  backgroundColor: palette.cardAlt,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.muted }]}>
              Date of Birth (YYYY-MM-DD)
            </Text>
            <TextInput
              value={dob}
              onChangeText={setDob}
              placeholder="2004-05-18"
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                {
                  backgroundColor: palette.cardAlt,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
            />
          </View>

          {user?.role === 'student' ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.muted }]}>
                Student ID
              </Text>
              <TextInput
                value={studentId}
                onChangeText={setStudentId}
                placeholder="Student ID"
                placeholderTextColor={palette.muted}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.cardAlt,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
              />
            </View>
          ) : null}

          <View style={styles.editActions}>
            <Pressable
              onPress={handleCancelEdit}
              disabled={saving}
              style={[
                styles.cancelBtn,
                {
                  backgroundColor: palette.cardAlt,
                  borderColor: palette.border,
                },
              ]}>
              <Text style={[styles.cancelText, { color: palette.text }]}>
                Cancel
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={[
                styles.saveBtn,
                { backgroundColor: palette.accent, opacity: saving ? 0.7 : 1 },
              ]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveText}>Save Changes</Text>
              )}
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
