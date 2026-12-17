import AsyncStorage from '@react-native-async-storage/async-storage';

export type UserProfile = {
  id: string;
  full_name: string;
  phone: string | null;
  date_of_birth: string | null;
  email: string;
};

const PROFILE_STORAGE_KEY = '@eyecare_local_profile_v1';

const DEFAULT_PROFILE: UserProfile = {
  id: 'local-user',
  full_name: 'Patient',
  phone: null,
  date_of_birth: null,
  email: 'local@eyecare.app',
};

export async function getUserProfile(): Promise<UserProfile> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PROFILE;
    }
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export async function updateUserProfile(details: {
  full_name: string;
  phone: string;
  date_of_birth: string | null;
}): Promise<UserProfile> {
  const existing = await getUserProfile();
  const updated: UserProfile = {
    ...existing,
    full_name: details.full_name.trim() || DEFAULT_PROFILE.full_name,
    phone: details.phone.trim() || null,
    date_of_birth: details.date_of_birth,
  };
  await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}
