import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { AppInput, ErrorBanner, PrimaryButton, SecondaryButton, StatusBadge } from '../../components/UI';
import { COLORS } from '../../theme/colors';
import { printShopPoster, shareShopPosterPdf } from '../../utils/shopPoster';

export default function ProfileScreen() {
  const { shopProfile, logout } = useAuth();
  const { t } = useLanguage();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChangePin = async () => {
    setError('');
    setSuccess('');
    if (!/^\d{4,6}$/.test(currentPin.trim()) || !/^\d{4,6}$/.test(newPin.trim())) {
      setError('Both current and new PINs must be 4 to 6 digits.');
      return;
    }
    setLoading(true);
    try {
      await apiClient.post('/auth/change-pin', {
        currentPin: currentPin.trim(),
        newPin: newPin.trim(),
      });
      setSuccess('Security PIN updated successfully!');
      setCurrentPin('');
      setNewPin('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.shopName}>{shopProfile?.shop_name}</Text>
        <Text style={styles.code}>Shop Code: {shopProfile?.shop_code}</Text>
        <View style={{ marginVertical: 10 }}>
          <StatusBadge status={shopProfile?.account_status || 'VERIFIED'} />
        </View>
        <Text style={styles.row}>Owner: {shopProfile?.owner_name}</Text>
        <Text style={styles.row}>Mobile: {shopProfile?.mobile_number}</Text>
        <Text style={styles.row}>Category: {shopProfile?.category}</Text>
        <Text style={styles.row}>
          Location: {shopProfile?.address_line}, {shopProfile?.village}, {shopProfile?.district}, {shopProfile?.state} - {shopProfile?.pin_code}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('shopPosterTitle')}</Text>
        <Text style={styles.posterSub}>{t('shopPosterSub')}</Text>
        <PrimaryButton title={t('sharePosterBtn')} onPress={() => shareShopPosterPdf(shopProfile)} />
        <View style={{ height: 10 }} />
        <SecondaryButton title={t('printPosterBtn')} onPress={() => printShopPoster(shopProfile)} />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('changePinTitle')}</Text>
        <ErrorBanner message={error} />
        {success ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{success}</Text>
          </View>
        ) : null}
        <AppInput
          label={t('currentPinLabel')}
          value={currentPin}
          onChangeText={setCurrentPin}
          placeholder="••••"
          keyboardType="number-pad"
          maxLength={6}
          secureTextEntry
        />
        <AppInput
          label={t('newPinLabel')}
          value={newPin}
          onChangeText={setNewPin}
          placeholder="••••"
          keyboardType="number-pad"
          maxLength={6}
          secureTextEntry
        />
        <PrimaryButton title={t('updatePinBtn')} onPress={handleChangePin} loading={loading} />
      </View>

      <SecondaryButton title={t('logoutBtn')} onPress={logout} />
      <Text style={styles.supportText}>Support: itfosters@gmaill.com</Text>
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  card: { backgroundColor: COLORS.surface, borderRadius: 14, padding: 18, marginBottom: 16 },
  shopName: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  code: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  row: { fontSize: 15, color: COLORS.text, marginTop: 8, lineHeight: 22 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.primary, marginBottom: 12 },
  posterSub: { fontSize: 13, color: COLORS.textMuted, marginBottom: 12, lineHeight: 19 },
  successBox: { backgroundColor: COLORS.successBg, padding: 10, borderRadius: 10, marginBottom: 12 },
  successText: { color: COLORS.success, fontWeight: '700' },
  supportText: { textAlign: 'center', color: COLORS.textMuted, fontSize: 13, marginTop: 16 },
});
