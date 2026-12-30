import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Switch, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { AppInput, ErrorBanner, PrimaryButton, SecondaryButton } from '../../components/UI';
import { COLORS } from '../../theme/colors';

const ROUNDING_OPTIONS = ['HALF_UP', 'FLOOR', 'CEIL', 'NONE'];
const EXPIRY_OPTIONS = [0, 90, 180, 365];

export default function ShopSettingsScreen() {
  const { refreshProfile } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const [defaultPct, setDefaultPct] = useState('5.00');
  const [roundingPolicy, setRoundingPolicy] = useState('HALF_UP');
  const [minTx, setMinTx] = useState('0.00');
  const [minRedeem, setMinRedeem] = useState('1.00');
  const [allowProduct, setAllowProduct] = useState(true);
  const [allowDiscount, setAllowDiscount] = useState(true);
  const [whatsappAlerts, setWhatsappAlerts] = useState(false);
  const [pointsExpiryDays, setPointsExpiryDays] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    apiClient
      .get('/shop/settings')
      .then((res) => {
        const s = res.data.data;
        setDefaultPct(String(s.default_loyalty_percentage));
        setRoundingPolicy(s.rounding_policy);
        setMinTx(String(s.min_transaction_amount));
        setMinRedeem(String(s.min_redemption_amount));
        setAllowProduct(Boolean(s.allow_product_redemption));
        setAllowDiscount(Boolean(s.allow_discount_redemption));
        setWhatsappAlerts(Boolean(s.whatsapp_notifications_enabled));
        setPointsExpiryDays(Number(s.points_expiry_days || 0));
      })
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const handleSave = async () => {
    setError('');
    setSavedMsg('');
    setLoading(true);
    try {
      await apiClient.put('/shop/settings', {
        defaultLoyaltyPercentage: Number(defaultPct),
        roundingPolicy,
        minTransactionAmount: Number(minTx),
        minRedemptionAmount: Number(minRedeem),
        allowProductRedemption: allowProduct,
        allowDiscountRedemption: allowDiscount,
        whatsappNotificationsEnabled: whatsappAlerts,
        pointsExpiryDays,
      });
      await refreshProfile();
      setSavedMsg(t('settingsSavedMsg'));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <ErrorBanner message={error} />
      {savedMsg ? (
        <View style={styles.savedBanner}>
          <Text style={styles.savedText}>{savedMsg}</Text>
        </View>
      ) : null}

      <Text style={styles.label}>{t('appLanguage')}</Text>
      <View style={styles.chipRow}>
        {[
          { code: 'en', label: 'English' },
          { code: 'hi', label: 'हिन्दी (Hindi)' },
        ].map((lang) => (
          <TouchableOpacity
            key={lang.code}
            style={[styles.chip, language === lang.code && styles.chipActive]}
            onPress={() => setLanguage(lang.code)}
          >
            <Text style={[styles.chipText, language === lang.code && styles.chipTextActive]}>
              {lang.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <AppInput
        label={t('defaultPctLabel')}
        value={defaultPct}
        onChangeText={setDefaultPct}
        keyboardType="decimal-pad"
      />

      <Text style={styles.label}>{t('roundingPolicyLabel')}</Text>
      <View style={styles.chipRow}>
        {ROUNDING_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt}
            style={[styles.chip, roundingPolicy === opt && styles.chipActive]}
            onPress={() => setRoundingPolicy(opt)}
          >
            <Text style={[styles.chipText, roundingPolicy === opt && styles.chipTextActive]}>
              {opt}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <AppInput
        label={t('minTxLabel')}
        value={minTx}
        onChangeText={setMinTx}
        keyboardType="decimal-pad"
      />
      <AppInput
        label={t('minRedeemLabel')}
        value={minRedeem}
        onChangeText={setMinRedeem}
        keyboardType="decimal-pad"
      />

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>{t('allowDiscountLabel')}</Text>
        <Switch value={allowDiscount} onValueChange={setAllowDiscount} />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>{t('allowProductLabel')}</Text>
        <Switch value={allowProduct} onValueChange={setAllowProduct} />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Send Points Alerts to Customers</Text>
        <Switch value={whatsappAlerts} onValueChange={setWhatsappAlerts} />
      </View>

      <Text style={[styles.label, { marginTop: 8 }]}>{t('pointsExpiryLabel')}</Text>
      <View style={styles.chipRow}>
        {EXPIRY_OPTIONS.map((days) => (
          <TouchableOpacity
            key={days}
            style={[styles.chip, pointsExpiryDays === days && styles.chipActive]}
            onPress={() => setPointsExpiryDays(days)}
          >
            <Text style={[styles.chipText, pointsExpiryDays === days && styles.chipTextActive]}>
              {days === 0 ? t('expiryNever') : `${days} ${t('daysUnit')}`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <PrimaryButton title={t('saveSettingsBtn')} onPress={handleSave} loading={loading} style={{ marginTop: 12 }} />

      {pointsExpiryDays > 0 ? (
        <SecondaryButton
          title={t('expireNowBtn')}
          onPress={async () => {
            try {
              const res = await apiClient.post('/shop/expire-points');
              const d = res.data.data;
              Alert.alert(
                'Points Expiry',
                `Expired ${d.expiredCount} inactive customer balance(s) (Total: ₹${d.totalExpiredPoints}).`
              );
            } catch (err) {
              setError(getApiErrorMessage(err));
            }
          }}
          style={{ marginTop: 10 }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 36 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 8 },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 10,
    marginBottom: 10,
  },
  switchLabel: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  savedBanner: { backgroundColor: COLORS.successBg, padding: 12, borderRadius: 10, marginBottom: 14 },
  savedText: { color: COLORS.success, fontWeight: '700' },
});
