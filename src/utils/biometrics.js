import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { isNativeApp } from './nativeMobile';

export async function checkBiometricAvailability() {
  if (!isNativeApp()) {
    return { isAvailable: false, reason: 'Biometric hardware is only available in the mobile app.' };
  }
  try {
    const result = await BiometricAuth.checkBiometry();
    return {
      isAvailable: Boolean(result?.isAvailable || result?.deviceIsSecure),
      strong: Boolean(result?.strongBiometryIsAvailable),
      biometryType: result?.biometryType,
      reason: result?.reason || '',
    };
  } catch (err) {
    return { isAvailable: false, reason: err?.message || 'Biometrics unavailable.' };
  }
}

export async function promptBiometricUnlock(reason = 'Verify your identity to unlock arKive') {
  if (!isNativeApp()) {
    throw new Error('Biometrics not available in browser');
  }
  await BiometricAuth.authenticate({
    reason,
    cancelTitle: 'Cancel',
    allowDeviceCredential: true,
    androidTitle: 'Unlock arKive',
    androidSubtitle: 'Verify with fingerprint or device biometric',
  });
  return true;
}
