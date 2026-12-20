import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

const { UpiListenerModule } = NativeModules;

export function isNativeListenerAvailable() {
  return Platform.OS === 'android' && Boolean(UpiListenerModule);
}

export async function isNotificationPermissionGranted() {
  if (!isNativeListenerAvailable()) return false;
  try {
    return await UpiListenerModule.isPermissionGranted();
  } catch {
    return false;
  }
}

export function openNotificationAccessSettings() {
  if (!isNativeListenerAvailable()) return;
  try {
    UpiListenerModule.openNotificationAccessSettings();
  } catch {
    // ignore
  }
}

export async function getPendingCapturedPayments() {
  if (!isNativeListenerAvailable()) return [];
  try {
    const list = await UpiListenerModule.getPendingPayments();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function clearCapturedPayment(id) {
  if (!isNativeListenerAvailable() || !id) return false;
  try {
    return await UpiListenerModule.clearPendingPayment(id);
  } catch {
    return false;
  }
}

export function subscribeToCapturedPayments(callback) {
  if (!isNativeListenerAvailable()) return () => {};
  const sub = DeviceEventEmitter.addListener('onUpiPaymentCaptured', callback);
  return () => sub.remove();
}
