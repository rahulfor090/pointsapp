import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

const { UpiListenerModule } = NativeModules;

export const CAPTURE_TTL_MS = 18 * 60 * 60 * 1000; // 18 hours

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

export async function isBatteryOptimizationIgnored() {
  if (!isNativeListenerAvailable()) return true;
  try {
    return await UpiListenerModule.isBatteryOptimizationIgnored();
  } catch {
    return true;
  }
}

export function requestIgnoreBatteryOptimizations() {
  if (!isNativeListenerAvailable()) return;
  try {
    UpiListenerModule.requestIgnoreBatteryOptimizations();
  } catch {
    // ignore
  }
}

export async function getDeviceManufacturer() {
  if (!isNativeListenerAvailable()) return 'Android';
  try {
    return await UpiListenerModule.getDeviceManufacturer();
  } catch {
    return 'Android';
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
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((item) => !item.capturedAt || now - item.capturedAt <= CAPTURE_TTL_MS);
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

export async function simulateTestCapture() {
  if (!isNativeListenerAvailable()) return false;
  try {
    return await UpiListenerModule.simulateTestPayment();
  } catch {
    return false;
  }
}

export async function getDebugNotificationLogs() {
  if (!isNativeListenerAvailable() || !UpiListenerModule.getDebugLogs) return [];
  try {
    const logs = await UpiListenerModule.getDebugLogs();
    return Array.isArray(logs) ? logs : [];
  } catch {
    return [];
  }
}

export async function runAutoCaptureDiagnostics() {
  if (!isNativeListenerAvailable()) {
    return { available: false };
  }
  if (UpiListenerModule.runDiagnosticsAndFix) {
    try {
      const report = await UpiListenerModule.runDiagnosticsAndFix();
      return { available: true, ...report };
    } catch {
      // fall through to basic checks
    }
  }
  const [permissionGranted, batteryIgnored, manufacturer, debugLogs] = await Promise.all([
    isNotificationPermissionGranted(),
    isBatteryOptimizationIgnored(),
    getDeviceManufacturer(),
    getDebugNotificationLogs(),
  ]);
  return {
    available: true,
    permissionGranted,
    serviceConnected: permissionGranted,
    rebindAttempted: false,
    rebindSucceeded: permissionGranted,
    batteryIgnored,
    manufacturer,
    pendingCount: 0,
    debugLogs,
  };
}

export function subscribeToCapturedPayments(callback) {
  if (!isNativeListenerAvailable()) return () => {};
  const sub = DeviceEventEmitter.addListener('onUpiPaymentCaptured', callback);
  return () => sub.remove();
}
