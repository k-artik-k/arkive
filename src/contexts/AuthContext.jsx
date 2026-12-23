import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiDeleteAccount,
  apiGenerateRecoveryCode,
  apiGetProfile,
  apiLogin,
  apiLogout,
  apiLogoutAll,
  apiRegister,
  apiSetAppPin,
  apiUpdatePassword,
  apiUpdateProfile,
  apiVerifyAppPin,
  getGoogleAuthUrl,
} from '../api';
import { checkBiometricAvailability, promptBiometricUnlock } from '../utils/biometrics';
import {
  clearNativeToken,
  hydrateNativeToken,
  isBiometricLockEnabledForUser,
  setBiometricLockEnabledForUser,
} from '../utils/nativeMobile';
import { applyPreferencesToDocument, clearDocumentPreferences } from '../utils/preferences';
import { clearNativeWidgets } from '../utils/widgetSync';

const AuthContext = createContext({});

function getPinSessionKey(userId) {
  return `arkive_pin_unlocked:${userId}`;
}

function isPinUnlockedInSession(userId) {
  if (!userId || typeof window === 'undefined') return true;
  try {
    return sessionStorage.getItem(getPinSessionKey(userId)) === '1';
  } catch {
    return true;
  }
}

function setPinSessionUnlocked(userId, unlocked) {
  if (!userId || typeof window === 'undefined') return;
  try {
    if (unlocked) {
      sessionStorage.setItem(getPinSessionKey(userId), '1');
    } else {
      sessionStorage.removeItem(getPinSessionKey(userId));
    }
  } catch {
    // ignore storage errors
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [appLocked, setAppLocked] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      await hydrateNativeToken();
      const [data, bioInfo] = await Promise.all([
        apiGetProfile(),
        checkBiometricAvailability(),
      ]);
      const nextUser = data.user || (data.profile ? { id: data.profile.id, email: '' } : null);
      const nextProfile = data.profile || null;
      const canUseBiometric = Boolean(bioInfo?.isAvailable);
      const bioOn =
        canUseBiometric && nextProfile?.id
          ? await isBiometricLockEnabledForUser(nextProfile.id)
          : false;
      setBiometricAvailable(canUseBiometric);
      setBiometricEnabled(bioOn);
      setUser(nextUser);
      setProfile(nextProfile);
      if ((nextProfile?.has_app_pin || bioOn) && nextProfile?.id) {
        setAppLocked(!isPinUnlockedInSession(nextProfile.id));
      } else {
        setAppLocked(false);
      }
    } catch {
      const bioInfo = await checkBiometricAvailability().catch(() => ({ isAvailable: false }));
      setBiometricAvailable(Boolean(bioInfo?.isAvailable));
      setBiometricEnabled(false);
      setUser(null);
      setProfile(null);
      setAppLocked(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (profile?.preferences) {
      applyPreferencesToDocument(profile.preferences);
    } else {
      clearDocumentPreferences();
    }
  }, [profile]);

  const lockApp = useCallback(() => {
    const hasAnyLock = Boolean(profile?.has_app_pin || (biometricAvailable && biometricEnabled));
    if (!hasAnyLock || !profile?.id) return;
    setPinSessionUnlocked(profile.id, false);
    setAppLocked(true);
  }, [profile?.has_app_pin, profile?.id, biometricAvailable, biometricEnabled]);

  const unlockApp = useCallback(
    async (pin) => {
      await apiVerifyAppPin(pin);
      if (profile?.id) setPinSessionUnlocked(profile.id, true);
      setAppLocked(false);
    },
    [profile?.id]
  );

  const unlockWithBiometrics = useCallback(async () => {
    await promptBiometricUnlock('Verify fingerprint or device biometric to unlock arKive');
    if (profile?.id) setPinSessionUnlocked(profile.id, true);
    setAppLocked(false);
  }, [profile?.id]);

  const toggleBiometricLock = useCallback(
    async (enabled) => {
      if (!profile?.id) return { error: { message: 'Sign in first.' } };
      try {
        if (enabled) {
          await promptBiometricUnlock('Confirm your fingerprint or device biometric to enable lock');
          await setBiometricLockEnabledForUser(profile.id, true);
          setPinSessionUnlocked(profile.id, true);
          setBiometricEnabled(true);
        } else {
          await setBiometricLockEnabledForUser(profile.id, false);
          setBiometricEnabled(false);
        }
        return { error: null };
      } catch (err) {
        return { error: err };
      }
    },
    [profile?.id]
  );

  // Auto-lock after configured inactivity period when PIN lock is active
  useEffect(() => {
    const hasAnyLock = Boolean(profile?.has_app_pin || (biometricAvailable && biometricEnabled));
    const minutes = Number(profile?.preferences?.autoLockMinutes || 0);
    if (!hasAnyLock || minutes <= 0 || appLocked) return undefined;

    const timeoutMs = minutes * 60 * 1000;
    let timerId;

    const resetTimer = () => {
      clearTimeout(timerId);
      timerId = setTimeout(() => {
        lockApp();
      }, timeoutMs);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    resetTimer();

    return () => {
      clearTimeout(timerId);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [profile?.has_app_pin, biometricAvailable, biometricEnabled, profile?.preferences?.autoLockMinutes, appLocked, lockApp]);

  async function updateProfile(updates) {
    try {
      const { profile: updated } = await apiUpdateProfile(updates);
      setProfile(updated);
      return { data: updated, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function updateUsername(username) {
    const nextUsername = username.trim();
    if (!nextUsername) {
      return { data: null, error: { message: 'Username is required' } };
    }
    return updateProfile({ username: nextUsername, display_name: nextUsername });
  }

  async function signUp(email, password, username) {
    const nextUsername = username.trim();
    if (!nextUsername) {
      return { data: null, error: { message: 'Username is required' } };
    }

    try {
      const data = await apiRegister(email, password, nextUsername);
      setUser(data.user);
      setProfile(data.profile);
      setBiometricEnabled(false);
      setAppLocked(false);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function signIn(email, password) {
    try {
      const data = await apiLogin(email, password);
      const bioOn =
        biometricAvailable && data.profile?.id
          ? await isBiometricLockEnabledForUser(data.profile.id)
          : false;
      setUser(data.user);
      setProfile(data.profile);
      setBiometricEnabled(bioOn);
      if ((data.profile?.has_app_pin || bioOn) && data.profile?.id) {
        setPinSessionUnlocked(data.profile.id, true);
      }
      setAppLocked(false);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  function signInWithGoogle(redirectPath = '/') {
    const authUrl = getGoogleAuthUrl(redirectPath);
    window.location.assign(authUrl);
  }

  async function recoverWithGoogle(redirectPath = '/') {
    window.location.assign(getGoogleAuthUrl(redirectPath, 'recover'));
  }

  async function signOut() {
    const prevId = profile?.id;
    try {
      await apiLogout();
    } catch {
      await clearNativeToken();
    }
    if (prevId) setPinSessionUnlocked(prevId, false);
    clearNativeWidgets();
    setBiometricEnabled(false);
    setUser(null);
    setProfile(null);
    setAppLocked(false);
  }

  async function signOutAllDevices({ includeCurrent = false } = {}) {
    try {
      const res = await apiLogoutAll({ includeCurrent });
      if (includeCurrent) {
        if (profile?.id) setPinSessionUnlocked(profile.id, false);
        clearNativeWidgets();
        setBiometricEnabled(false);
        setUser(null);
        setProfile(null);
        setAppLocked(false);
      }
      return { data: res, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function updatePassword(newPassword, currentPassword = '') {
    try {
      const data = await apiUpdatePassword(newPassword, currentPassword);
      setProfile((prev) => (prev ? { ...prev, has_password: true } : prev));
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function setAppPin(payload) {
    try {
      const { profile: updated } = await apiSetAppPin(payload);
      setProfile(updated);
      if (updated?.has_app_pin && updated?.id) {
        setPinSessionUnlocked(updated.id, true);
      }
      setAppLocked(false);
      return { data: updated, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function generateRecoveryCode() {
    try {
      const data = await apiGenerateRecoveryCode();
      if (data.profile) setProfile(data.profile);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function deleteAccount() {
    const prevId = profile?.id;
    try {
      const data = await apiDeleteAccount();
      if (prevId) {
        setPinSessionUnlocked(prevId, false);
        await setBiometricLockEnabledForUser(prevId, false);
      }
      clearNativeWidgets();
      setBiometricEnabled(false);
      setUser(null);
      setProfile(null);
      setAppLocked(false);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  const value = {
    user,
    profile,
    loading,
    appLocked,
    biometricAvailable,
    biometricEnabled,
    lockApp,
    unlockApp,
    unlockWithBiometrics,
    toggleBiometricLock,
    setAppPin,
    signUp,
    signIn,
    signInWithGoogle,
    recoverWithGoogle,
    signOut,
    signOutAllDevices,
    updatePassword,
    deleteAccount,
    updateProfile,
    updateUsername,
    generateRecoveryCode,
    fetchProfile: loadSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
