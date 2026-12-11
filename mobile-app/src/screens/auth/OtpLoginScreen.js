import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  Alert,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AppInput, ErrorBanner, PrimaryButton } from '../../components/UI';
import { FadeSlideIn } from '../../components/AnimatedUI';
import { COLORS } from '../../theme/colors';

const LOGO_IMG = require('../../../assets/images/prince-points-logo.jpg');

export default function OtpLoginScreen() {
  const { completePinAuth } = useAuth();
  const [mode, setMode] = useState('LOGIN'); // LOGIN | REGISTER

  const [mobileNumber, setMobileNumber] = useState('');
  const [pin, setPin] = useState('');
  const [form, setForm] = useState({
    ownerName: '',
    shopName: '',
    category: 'Grocery / Kirana',
    addressLine: '',
    village: '',
    district: '',
    state: '',
    pinCode: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const updateForm = (key) => (val) => setForm((f) => ({ ...f, [key]: val }));

  const handleLogin = async () => {
    setError('');
    if (!/^[6-9]\d{9}$/.test(mobileNumber.trim())) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setError('Security PIN must be 4 to 6 digits.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/login-pin', {
        mobileNumber: mobileNumber.trim(),
        pin: pin.trim(),
      });
      await completePinAuth(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    setError('');
    if (!/^[6-9]\d{9}$/.test(mobileNumber.trim())) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setError('Choose a 4 to 6 digit Security PIN.');
      return;
    }
    if (!form.ownerName.trim() || !form.shopName.trim() || !form.addressLine.trim() || !form.village.trim() || !form.district.trim() || !form.state.trim()) {
      setError('Please fill all required shop and address fields.');
      return;
    }
    if (!/^\d{6}$/.test(form.pinCode.trim())) {
      setError('Area PIN code must be 6 digits.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.post('/auth/register-pin', {
        mobileNumber: mobileNumber.trim(),
        pin: pin.trim(),
        ...form,
      });
      await completePinAuth(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <FadeSlideIn delay={0} distance={20} style={styles.brandHeader}>
          <View style={styles.logoRing}>
            <Image source={LOGO_IMG} style={styles.logoImg} resizeMode="cover" />
          </View>
          <Text style={styles.brandTitle}>Prince Points</Text>
          <Text style={styles.brandSubtitle}>Smart Loyalty for Local Shops</Text>
        </FadeSlideIn>

        <FadeSlideIn delay={100} distance={22}>
          <View style={styles.card}>
            {/* Mode Switcher */}
            <View style={styles.modeRow}>
              {[
                { key: 'LOGIN', label: 'Login' },
                { key: 'REGISTER', label: 'New Shop Register' },
              ].map((tab) => (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.modeBtn, mode === tab.key && styles.modeBtnActive]}
                  onPress={() => {
                    setMode(tab.key);
                    setError('');
                  }}
                >
                  <Text style={[styles.modeText, mode === tab.key && styles.modeTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <ErrorBanner message={error} />

            <AppInput
              label="Mobile Number (+91) *"
              value={mobileNumber}
              onChangeText={setMobileNumber}
              placeholder="e.g. 9911000077"
              keyboardType="phone-pad"
              maxLength={10}
            />

            <AppInput
              label={mode === 'LOGIN' ? 'Security PIN *' : 'Create Security PIN (4-6 digits) *'}
              value={pin}
              onChangeText={setPin}
              placeholder="••••"
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
            />

            {mode === 'REGISTER' ? (
              <>
                <AppInput label="Owner Name *" value={form.ownerName} onChangeText={updateForm('ownerName')} placeholder="e.g. Ramesh Gupta" />
                <AppInput label="Shop Name *" value={form.shopName} onChangeText={updateForm('shopName')} placeholder="e.g. Gupta Singar & Kirana" />
                <AppInput label="Shop Category *" value={form.category} onChangeText={updateForm('category')} placeholder="Grocery / Medical / Salon" />
                <AppInput label="Address *" value={form.addressLine} onChangeText={updateForm('addressLine')} placeholder="Main Market Road" />
                <AppInput label="Village / Town *" value={form.village} onChangeText={updateForm('village')} placeholder="Village or Town" />
                <AppInput label="District *" value={form.district} onChangeText={updateForm('district')} placeholder="District" />
                <AppInput label="State *" value={form.state} onChangeText={updateForm('state')} placeholder="State" />
                <AppInput label="Area PIN Code *" value={form.pinCode} onChangeText={updateForm('pinCode')} placeholder="6-digit PIN code" keyboardType="number-pad" maxLength={6} />
              </>
            ) : null}

            <PrimaryButton
              title={mode === 'LOGIN' ? 'Login to Shop' : 'Create Shop Account'}
              onPress={mode === 'LOGIN' ? handleLogin : handleRegister}
              loading={loading}
              style={{ marginTop: 4 }}
            />

            {mode === 'LOGIN' ? (
              <TouchableOpacity
                style={styles.forgotBtn}
                onPress={() =>
                  Alert.alert(
                    'Forgot Security PIN?',
                    'Please contact Prince Points Admin / Support with your registered mobile number and shop name. The Admin will reset your PIN immediately.'
                  )
                }
              >
                <Text style={styles.forgotText}>Forgot Security PIN?</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </FadeSlideIn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryDark },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, paddingVertical: 40 },
  brandHeader: { alignItems: 'center', marginBottom: 22 },
  logoRing: {
    width: 88,
    height: 88,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: COLORS.secondaryBright,
    marginBottom: 12,
    elevation: 6,
  },
  logoImg: { width: '100%', height: '100%' },
  brandTitle: { fontSize: 30, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.4 },
  brandSubtitle: { fontSize: 14, color: '#FDE68A', fontWeight: '600', marginTop: 4 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: COLORS.primary },
  modeText: { fontSize: 14, fontWeight: '700', color: COLORS.textMuted },
  modeTextActive: { color: '#FFFFFF' },
  forgotBtn: { marginTop: 14, alignItems: 'center' },
  forgotText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
});
