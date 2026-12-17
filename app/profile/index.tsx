import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getUserProfile,
  updateUserProfile,
  UserProfile,
} from '../../src/services/profileService';

const COLORS = {
  navy: '#123B63',
  blue: '#2674AD',
  background: '#F5F8FC',
  white: '#FFFFFF',
  text: '#20364D',
  muted: '#718198',
  border: '#DCE7F1',
  lightBlue: '#EAF3FB',
  red: '#D94B59',
  green: '#348467',
};

function calculateAge(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null;

  const dob = new Date(`${dateOfBirth}T00:00:00`);

  if (Number.isNaN(dob.getTime())) return null;

  const today = new Date();

  let age = today.getFullYear() - dob.getFullYear();

  const monthDifference = today.getMonth() - dob.getMonth();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 && today.getDate() < dob.getDate())
  ) {
    age--;
  }

  return age >= 0 ? age : null;
}

function isValidDate(value: string): boolean {
  if (!value) return true;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);

  const date = new Date(year, month - 1, day);

  const isRealDate =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;

  if (!isRealDate) return false;

  const today = new Date();
  today.setHours(23, 59, 59, 999);

  return date <= today;
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProfile = async () => {
    try {
      setLoading(true);

      const result = await getUserProfile();

      setProfile(result);
      setFullName(result.full_name ?? '');
      setPhone(result.phone ?? '');
      setDateOfBirth(result.date_of_birth ?? '');
    } catch (error) {
      Alert.alert(
        'Profile Error',
        error instanceof Error
          ? error.message
          : 'Unable to load your profile.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getUserProfile()
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setFullName(result.full_name ?? '');
        setPhone(result.phone ?? '');
        setDateOfBirth(result.date_of_birth ?? '');
      })
      .catch((error) => {
        if (!active) return;
        Alert.alert(
          'Profile Error',
          error instanceof Error
            ? error.message
            : 'Unable to load your profile.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const age = calculateAge(dateOfBirth || null);

  const cancelEditing = () => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setPhone(profile.phone ?? '');
      setDateOfBirth(profile.date_of_birth ?? '');
    }

    setEditing(false);
  };

  const handleSave = async () => {
    if (!fullName.trim()) {
      Alert.alert('Required Field', 'Please enter your full name.');
      return;
    }

    if (dateOfBirth && !isValidDate(dateOfBirth)) {
      Alert.alert(
        'Invalid Date',
        'Enter a valid date in YYYY-MM-DD format. The date cannot be in the future.'
      );
      return;
    }

    try {
      setSaving(true);

      await updateUserProfile({
        full_name: fullName,
        phone,
        date_of_birth: dateOfBirth || null,
      });

      Alert.alert('Success', 'Your profile has been updated.');

      setEditing(false);
      await loadProfile();
    } catch (error) {
      Alert.alert(
        'Update Failed',
        error instanceof Error
          ? error.message
          : 'Unable to update your profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderField = (
    label: string,
    icon: keyof typeof Ionicons.glyphMap,
    value: string,
    onChangeText?: (text: string) => void,
    placeholder?: string,
    keyboardType?: 'default' | 'email-address' | 'phone-pad'
  ) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>{label}</Text>

      <View style={styles.inputContainer}>
        <Ionicons name={icon} size={19} color={COLORS.muted} />

        {editing && onChangeText ? (
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor="#9AAABD"
            keyboardType={keyboardType ?? 'default'}
            autoCapitalize={keyboardType === 'email-address' ? 'none' : 'words'}
          />
        ) : (
          <Text style={styles.fieldValue}>{value || 'Not provided'}</Text>
        )}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <ActivityIndicator size="large" color={COLORS.blue} />
        <Text style={styles.loadingText}>Loading your profile...</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.loadingContainer}>
        <Ionicons
          name="alert-circle-outline"
          size={42}
          color={COLORS.red}
        />
        <Text style={styles.errorText}>Unable to load profile.</Text>

        <Pressable style={styles.retryButton} onPress={loadProfile}>
          <Text style={styles.retryText}>Try Again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* HEADER */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 12) + 5 },
        ]}
      >
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>

        <Text style={styles.headerTitle}>My Profile</Text>

        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 20) + 25,
        }}
      >
        {/* PROFILE INTRO */}
        <View style={styles.profileIntro}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={39} color={COLORS.blue} />
          </View>

          <Text style={styles.profileName}>
            {profile.full_name || 'Patient'}
          </Text>

          <View style={styles.memberTag}>
            <Ionicons name="shield-checkmark" size={13} color={COLORS.green} />
            <Text style={styles.memberTagText}>Local Device Profile</Text>
          </View>
        </View>

        {/* PERSONAL INFORMATION */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Personal Information</Text>
              <Text style={styles.sectionSubtitle}>
                Saved locally on your device
              </Text>
            </View>

            {!editing && (
              <Pressable
                style={styles.editButton}
                onPress={() => setEditing(true)}
              >
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={COLORS.blue}
                />
                <Text style={styles.editButtonText}>Edit</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.detailsCard}>
            {renderField(
              'Full Name',
              'person-outline',
              fullName,
              setFullName,
              'Enter your full name'
            )}

            {renderField(
              'Phone Number',
              'call-outline',
              phone,
              setPhone,
              'Enter your phone number',
              'phone-pad'
            )}
          </View>
        </View>

        {/* ADDITIONAL INFORMATION */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Additional Information</Text>
              <Text style={styles.sectionSubtitle}>
                Add your date of birth
              </Text>
            </View>
          </View>

          <View style={styles.detailsCard}>
            <View style={styles.fieldContainer}>
              <Text style={styles.fieldLabel}>Date of Birth</Text>

              <View style={styles.inputContainer}>
                <Ionicons
                  name="calendar-outline"
                  size={19}
                  color={COLORS.muted}
                />

                {editing ? (
                  <TextInput
                    style={styles.input}
                    value={dateOfBirth}
                    onChangeText={setDateOfBirth}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#9AAABD"
                    keyboardType="numbers-and-punctuation"
                    maxLength={10}
                  />
                ) : (
                  <Text style={styles.fieldValue}>
                    {dateOfBirth || 'Not provided'}
                  </Text>
                )}
              </View>

              {editing && (
                <Text style={styles.dateHint}>
                  Enter date as YYYY-MM-DD, for example 2003-08-15.
                </Text>
              )}
            </View>

            <View style={styles.ageContainer}>
              <View style={styles.ageIcon}>
                <Ionicons
                  name="hourglass-outline"
                  size={21}
                  color={COLORS.blue}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.ageLabel}>Your Age</Text>
                <Text style={styles.ageValue}>
                  {age !== null ? `${age} years` : 'Not available'}
                </Text>
              </View>

              <Ionicons
                name="calculator-outline"
                size={19}
                color={COLORS.muted}
              />
            </View>

            <Text style={styles.ageNote}>
              Age is automatically calculated using your date of birth.
            </Text>
          </View>
        </View>

        {/* SAVE / CANCEL */}
        {editing && (
          <View style={styles.actionContainer}>
            <Pressable
              style={styles.cancelButton}
              onPress={cancelEditing}
              disabled={saving}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable
              style={[styles.saveButton, saving && { opacity: 0.65 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.saveText}>Save Changes</Text>
                </>
              )}
            </Pressable>
          </View>
        )}

        <Text style={styles.footerText}>
          Keep your profile information up to date.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 13,
  },
  errorText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
  },
  retryButton: {
    backgroundColor: COLORS.blue,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 10,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.navy,
  },
  headerSpacer: {
    width: 40,
  },
  profileIntro: {
    alignItems: 'center',
    paddingTop: 15,
    paddingBottom: 24,
  },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#E1EFFB',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  profileName: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.navy,
  },
  memberTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E6F3EC',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 11,
  },
  memberTagText: {
    color: COLORS.green,
    fontSize: 10,
    fontWeight: '700',
  },
  section: {
    marginHorizontal: 20,
    marginBottom: 21,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.navy,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E5F0FA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  editButtonText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.blue,
  },
  detailsCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fieldContainer: {
    marginBottom: 17,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
    marginBottom: 8,
  },
  inputContainer: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#F8FBFE',
    borderRadius: 11,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    paddingVertical: 10,
  },
  fieldValue: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    paddingVertical: 10,
  },
  dateHint: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 7,
  },
  ageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: COLORS.lightBlue,
    borderRadius: 12,
    padding: 12,
  },
  ageIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ageLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '600',
  },
  ageValue: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  ageNote: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 10,
    lineHeight: 15,
  },
  actionContainer: {
    flexDirection: 'row',
    gap: 11,
    marginHorizontal: 20,
    marginTop: 2,
  },
  cancelButton: {
    flex: 1,
    height: 49,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  saveButton: {
    flex: 1.5,
    height: 49,
    backgroundColor: COLORS.blue,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  footerText: {
    textAlign: 'center',
    color: '#8B9BAC',
    fontSize: 10,
    marginTop: 20,
    marginHorizontal: 20,
  },
});
