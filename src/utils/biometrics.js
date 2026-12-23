export async function checkBiometricAvailability() {
  return {
    isAvailable: false,
    reason: 'Biometric hardware lock is available in the native arKive Android app.',
  };
}

export async function promptBiometricUnlock() {
  throw new Error('Biometrics not available in browser');
}
