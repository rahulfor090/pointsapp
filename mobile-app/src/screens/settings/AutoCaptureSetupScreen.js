import React, { useCallback, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { PrimaryButton, SecondaryButton } from '../../components/UI';
import { COLORS } from '../../theme/colors';
import {
  getDebugNotificationLogs,
  getDeviceManufacturer,
  isBatteryOptimizationIgnored,
  isNotificationPermissionGranted,
  openNotificationAccessSettings,
  requestIgnoreBatteryOptimizations,
  simulateTestCapture,
} from '../../services/upiNotificationService';

const OEM_GUIDES = [
  {
    match: ['xiaomi', 'redmi', 'poco'],
    title: 'Xiaomi / Redmi / Poco (MIUI / HyperOS)',
    steps: [
      '1. Open Settings → Apps → Manage apps → Prince Points.',
      '2. Turn ON "Autostart".',
      '3. Tap "Battery saver" → select "No restrictions".',
      '4. In Recent Apps, long-press Prince Points and tap the Lock icon.',
    ],
  },
  {
    match: ['oppo', 'realme', 'oneplus'],
    title: 'Oppo / Realme / OnePlus (ColorOS / OxygenOS)',
    steps: [
      '1. Open Settings → App Management → Prince Points → Battery usage.',
      '2. Enable "Allow foreground activity", "Allow background activity", and "Allow auto-launch".',
      '3. Lock Prince Points in Recent Apps so the OS does not kill it.',
    ],
  },
  {
    match: ['vivo', 'iqoo'],
    title: 'Vivo / iQOO (Funtouch OS)',
    steps: [
      '1. Open iManager → App Manager → Autostart → enable Prince Points.',
      '2. Go to Settings → Battery → Background power consumption → select "High background power usage" for Prince Points.',
    ],
  },
  {
    match: ['samsung'],
    title: 'Samsung (One UI)',
    steps: [
      '1. Open Settings → Apps → Prince Points → Battery → select "Unrestricted".',
      '2. Go to Device care → Battery → Background usage limits → Never sleeping apps → add Prince Points.',
    ],
  },
];

export default function AutoCaptureSetupScreen() {
  const [notifGranted, setNotifGranted] = useState(false);
  const [batteryIgnored, setBatteryIgnored] = useState(false);
  const [manufacturer, setManufacturer] = useState('Android');
  const [debugLogs, setDebugLogs] = useState([]);

  const refreshStatus = useCallback(async () => {
    const [n, b, m, logs] = await Promise.all([
      isNotificationPermissionGranted(),
      isBatteryOptimizationIgnored(),
      getDeviceManufacturer(),
      getDebugNotificationLogs(),
    ]);
    setNotifGranted(n);
    setBatteryIgnored(b);
    setManufacturer(m || 'Android');
    setDebugLogs(logs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshStatus();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refreshStatus();
      });
      return () => sub.remove();
    }, [refreshStatus])
  );

  const lowerMfg = manufacturer.toLowerCase();
  const matchedGuide = OEM_GUIDES.find((g) => g.match.some((k) => lowerMfg.includes(k)));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>1. Notification Access</Text>
        <Text style={[styles.status, { color: notifGranted ? COLORS.success : COLORS.error }]}>
          Status: {notifGranted ? 'Enabled' : 'Disabled'}
        </Text>
        <Text style={styles.desc}>
          Required to read incoming PhonePe, Google Pay, Paytm & BharatPe payment alerts.
        </Text>
        <PrimaryButton
          title={notifGranted ? 'Notification Settings' : 'Enable Notification Access'}
          onPress={openNotificationAccessSettings}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>2. Battery Optimization</Text>
        <Text style={[styles.status, { color: batteryIgnored ? COLORS.success : COLORS.warning }]}>
          Status: {batteryIgnored ? 'Unrestricted (Recommended)' : 'Optimized (May Kill Listener)'}
        </Text>
        <Text style={styles.desc}>
          Prevent Android from stopping Prince Points in the background during busy shop hours.
        </Text>
        <SecondaryButton
          title={batteryIgnored ? 'Battery Settings' : 'Disable Battery Optimization'}
          onPress={requestIgnoreBatteryOptimizations}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>3. Test Quick-Add Popup</Text>
        <Text style={styles.desc}>
          Simulate a ₹250.00 PhonePe Business payment to verify the instant Quick-Add popup.
        </Text>
        <PrimaryButton
          title="Test ₹250 Payment Popup"
          onPress={simulateTestCapture}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>4. Recent UPI / SMS Notifications Seen</Text>
        <Text style={styles.desc}>
          If empty after a payment, ColorOS/Android is still blocking Notification Access.
        </Text>
        {debugLogs.length === 0 ? (
          <Text style={styles.guideStep}>No UPI/SMS notifications captured yet.</Text>
        ) : (
          debugLogs.map((log, idx) => (
            <Text key={idx} style={styles.guideStep}>• {log}</Text>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>5. Phone Brand Autostart ({manufacturer})</Text>
        <Text style={styles.desc}>
          Indian phones aggressively stop background listeners unless Autostart is enabled:
        </Text>
        {(matchedGuide ? [matchedGuide, ...OEM_GUIDES.filter((g) => g !== matchedGuide)] : OEM_GUIDES).map((guide) => (
          <View key={guide.title} style={styles.guideBox}>
            <Text style={styles.guideTitle}>{guide.title}</Text>
            {guide.steps.map((s) => (
              <Text key={s} style={styles.guideStep}>{s}</Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 36 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.primary },
  status: { fontSize: 14, fontWeight: '700', marginTop: 4, marginBottom: 6 },
  desc: { fontSize: 13, color: COLORS.textMuted, lineHeight: 19, marginBottom: 12 },
  guideBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  guideTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  guideStep: { fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },
});
