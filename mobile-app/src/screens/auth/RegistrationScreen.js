import React, { useState } from 'react';
import { ScrollView, Text, View, StyleSheet } from 'react-native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AppInput, ErrorBanner, PrimaryButton, SecondaryButton } from '../../components/UI';
import { COLORS } from '../../theme/colors';

export default function RegistrationScreen() {
  const { registrationToken, finishRegistration, logout } = useAuth();
  const [form, setForm] = useState({
    ownerName: '',
    shopName: '',
    whatsappNumber: '',
    email: '',
    category: 'Grocery / Kirana',
    addressLine: '',
    village: '',
    district: '',
    state: '',
    pinCode: '',
    shopDescription: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const update = (key) => (val) => setForm((f) => ({ ...f, [key]: val }));

  const handleSubmit = async () => {
    setError('');
    if (!form.ownerName.trim() || !form.shopName.trim() || !form.addressLine.trim() || !form.village.trim() || !form.district.trim() || !form.state.trim()) {
      setError('Please fill all required shop and address fields.');
      return;
    }
    if (!/^\d{6}$/.test(form.pinCode.trim())) {
      setError('PIN code must be 6 digits.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        whatsappNumber: form.whatsappNumber.trim() || undefined,
        email: form.email.trim() || undefined,
        shopDescription: form.shopDescription.trim() || undefined,
      };
      const res = await apiClient.post('/auth/complete-registration', payload, {
        headers: { Authorization: `Bearer ${registrationToken}` },
      });
      await finishRegistration(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Complete Shop Registration</Text>
      <Text style={styles.subtitle}>
        Enter your shop details to start using Prince Points.
      </Text>

      <ErrorBanner message={error} />

      <AppInput label="Owner Name *" value={form.ownerName} onChangeText={update('ownerName')} placeholder="e.g. Ramesh Gupta" />
      <AppInput label="Shop Name *" value={form.shopName} onChangeText={update('shopName')} placeholder="e.g. Gupta Singar & Kirana" />
      <AppInput label="Shop Category *" value={form.category} onChangeText={update('category')} placeholder="Grocery / Medical / Salon" />
      <AppInput label="WhatsApp Number (if different)" value={form.whatsappNumber} onChangeText={update('whatsappNumber')} placeholder="10-digit WhatsApp number" keyboardType="phone-pad" maxLength={10} />
      <AppInput label="Email (Optional)" value={form.email} onChangeText={update('email')} placeholder="shop@example.com" keyboardType="email-address" />
      <AppInput label="Complete Address *" value={form.addressLine} onChangeText={update('addressLine')} placeholder="Main Market Road, Near Temple" />
      <AppInput label="Village / Town *" value={form.village} onChangeText={update('village')} placeholder="Village or Town" />
      <AppInput label="District *" value={form.district} onChangeText={update('district')} placeholder="District" />
      <AppInput label="State *" value={form.state} onChangeText={update('state')} placeholder="State" />
      <AppInput label="PIN Code *" value={form.pinCode} onChangeText={update('pinCode')} placeholder="6-digit PIN" keyboardType="number-pad" maxLength={6} />
      <AppInput label="Shop Description (Optional)" value={form.shopDescription} onChangeText={update('shopDescription')} placeholder="Products or services you offer" multiline />

      <PrimaryButton title="Submit Registration" onPress={handleSubmit} loading={loading} />
      <View style={{ height: 12 }} />
      <SecondaryButton title="Cancel & Logout" onPress={logout} />
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingTop: 48 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary, marginBottom: 4 },
  subtitle: { fontSize: 14, color: COLORS.textMuted, marginBottom: 18 },
});
