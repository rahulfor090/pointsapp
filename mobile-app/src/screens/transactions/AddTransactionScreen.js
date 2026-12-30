import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';
import { AppInput, ErrorBanner, PrimaryButton, SecondaryButton } from '../../components/UI';
import { CelebrationPop, FadeSlideIn } from '../../components/AnimatedUI';
import ShareBalanceRow from '../../components/ShareBalanceRow';
import ContactPickerModal from '../../components/ContactPickerModal';
import { COLORS } from '../../theme/colors';
import { formatINR, generateIdempotencyKey } from '../../utils/format';
import { clearCapturedPayment } from '../../services/upiNotificationService';

const GIFT_IMG = require('../../../assets/images/reward-gift.jpg');

export default function AddTransactionScreen({ route, navigation }) {
  const { t } = useLanguage();
  const preselected = route.params?.customer || null;
  const prefillAmount = route.params?.prefillAmount ? String(route.params.prefillAmount) : '';
  const prefillName = route.params?.prefillName || '';
  const prefillMobile = route.params?.prefillMobile || '';
  const prefillNotes = route.params?.prefillNotes || '';
  const capturedPaymentId = route.params?.capturedPaymentId || null;

  const [mobileNumber, setMobileNumber] = useState(preselected?.mobile_number || prefillMobile);
  const [customerName, setCustomerName] = useState(preselected?.customer_name || prefillName);
  const [selectedCustomerId, setSelectedCustomerId] = useState(preselected?.id || null);
  const [suggestions, setSuggestions] = useState([]);

  const [purchaseAmount, setPurchaseAmount] = useState(prefillAmount);
  const [loyaltyPercentage, setLoyaltyPercentage] = useState('5.00');
  const [notes, setNotes] = useState(prefillNotes);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    capturedPaymentId ? `upi-${capturedPaymentId}` : generateIdempotencyKey('tx')
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successData, setSuccessData] = useState(null);
  const [contactsOpen, setContactsOpen] = useState(false);

  // Sync params if AddTransactionScreen is already mounted when Quick-Add popup navigates here
  useEffect(() => {
    if (!capturedPaymentId) return;
    setSelectedCustomerId(null);
    setMobileNumber(prefillMobile);
    setCustomerName(prefillName);
    setPurchaseAmount(prefillAmount);
    setNotes(prefillNotes);
    setIdempotencyKey(`upi-${capturedPaymentId}`);
    setSuccessData(null);
    setError('');
  }, [capturedPaymentId, prefillAmount, prefillMobile, prefillName, prefillNotes]);

  useEffect(() => {
    apiClient
      .get('/shop/settings')
      .then((res) => {
        if (res.data.data?.default_loyalty_percentage !== undefined) {
          setLoyaltyPercentage(String(res.data.data.default_loyalty_percentage));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = (mobileNumber.trim().length >= 3 ? mobileNumber.trim() : '') ||
      (!selectedCustomerId && prefillName.trim().length >= 2 ? prefillName.trim() : '');
    if (selectedCustomerId || !q) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get('/customers/search', { params: { q } });
        setSuggestions(res.data.data || []);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [mobileNumber, prefillName, selectedCustomerId]);

  const handleSelectCustomer = (c) => {
    setSelectedCustomerId(c.id);
    setMobileNumber(c.mobile_number);
    setCustomerName(c.customer_name || '');
    setSuggestions([]);
  };

  const handleMobileChange = (val) => {
    setSelectedCustomerId(null);
    setMobileNumber(val);
    setSuccessData(null);
  };

  const previewRewards = (() => {
    const amt = Number(purchaseAmount);
    const pct = Number(loyaltyPercentage);
    if (!Number.isFinite(amt) || !Number.isFinite(pct) || amt <= 0) return '0.00';
    return ((amt * pct) / 100).toFixed(2);
  })();

  const handleSubmit = async () => {
    setError('');
    setSuccessData(null);
    if (!selectedCustomerId && !/^[6-9]\d{9}$/.test(mobileNumber.trim())) {
      setError('Enter a valid 10-digit customer mobile number.');
      return;
    }
    const amt = Number(purchaseAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid purchase amount greater than ₹0.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        customerId: selectedCustomerId || undefined,
        mobileNumber: selectedCustomerId ? undefined : mobileNumber.trim(),
        customerName: customerName.trim() || undefined,
        purchaseAmount: amt,
        loyaltyPercentage: Number(loyaltyPercentage),
        notes: notes.trim() || undefined,
        idempotencyKey,
      };
      const res = await apiClient.post('/transactions', payload);
      setSuccessData(res.data.data);
      if (capturedPaymentId) {
        await clearCapturedPayment(capturedPaymentId);
      }
      setPurchaseAmount('');
      setNotes('');
      setIdempotencyKey(generateIdempotencyKey('tx'));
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ErrorBanner message={error} />

        {successData ? (
          <CelebrationPop>
            <View style={styles.successBox}>
              <Image source={GIFT_IMG} style={styles.successImg} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.successTitle}>{t('txSaved')}</Text>
                <Text style={styles.successText}>Ref: {successData.transaction.transaction_ref}</Text>
                <Text style={styles.successText}>
                  Earned: +{formatINR(successData.transaction.points_earned)}
                </Text>
                <Text style={styles.successBalance}>
                  Balance: {formatINR(successData.updatedBalance)}
                </Text>
                <ShareBalanceRow
                  mobileNumber={successData.transaction.mobile_number}
                  customerName={successData.transaction.customer_name}
                  type="EARN"
                  purchaseAmount={successData.transaction.purchase_amount}
                  points={successData.transaction.points_earned}
                  availableBalance={successData.updatedBalance}
                  reference={successData.transaction.transaction_ref}
                />
              </View>
            </View>
          </CelebrationPop>
        ) : null}

        <FadeSlideIn delay={40} distance={14} style={styles.formCard}>
          <View style={styles.mobileHeaderRow}>
            <Text style={styles.mobileLabel}>{t('custMobileLabel')}</Text>
            <TouchableOpacity style={styles.contactsBtn} onPress={() => setContactsOpen(true)}>
              <Text style={styles.contactsBtnText}>📒 {t('pickFromContacts')}</Text>
            </TouchableOpacity>
          </View>
          <AppInput
            value={mobileNumber}
            onChangeText={handleMobileChange}
            placeholder={t('custMobilePlaceholder')}
            keyboardType="phone-pad"
            maxLength={10}
          />

          {suggestions.length > 0 ? (
            <View style={styles.suggestionBox}>
              {!mobileNumber.trim() && prefillName ? (
                <Text style={styles.matchPrompt}>
                  Possible match for "{prefillName}" — tap to confirm:
                </Text>
              ) : null}
              {suggestions.map((c) => {
                const isNameMatchOnly = !mobileNumber.trim() && prefillName;
                const displayMobile = isNameMatchOnly
                  ? `••••••${String(c.mobile_number).slice(-4)}`
                  : c.mobile_number;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.suggestionItem}
                    onPress={() => handleSelectCustomer(c)}
                  >
                    <Text style={styles.suggestionMobile}>
                      {c.customer_name || 'Customer'} • {displayMobile}
                    </Text>
                    <Text style={styles.suggestionName}>
                      Bal: {formatINR(c.available_balance)} • {t('tapToConfirm')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          <AppInput
            label={t('custNameLabel')}
            value={customerName}
            onChangeText={setCustomerName}
            placeholder="e.g. Rahul"
            editable={!selectedCustomerId}
          />

          <AppInput
            label={t('purchaseAmtLabel')}
            value={purchaseAmount}
            onChangeText={setPurchaseAmount}
            placeholder="e.g. 500"
            keyboardType="decimal-pad"
          />

          <AppInput
            label={t('loyaltyPctLabel')}
            value={loyaltyPercentage}
            onChangeText={setLoyaltyPercentage}
            placeholder="5"
            keyboardType="decimal-pad"
          />

          <View style={styles.previewCard}>
            <Text style={styles.previewLabel}>{t('estRewards')}</Text>
            <Text style={styles.previewValue}>{formatINR(previewRewards)}</Text>
          </View>

          <AppInput
            label={t('notesLabel')}
            value={notes}
            onChangeText={setNotes}
            placeholder="Optional note"
          />

          <PrimaryButton title={t('saveTxBtn')} onPress={handleSubmit} loading={loading} />
          <View style={{ height: 10 }} />
          <SecondaryButton title={t('backToDashboard')} onPress={() => navigation.goBack()} />
        </FadeSlideIn>
      </ScrollView>

      <ContactPickerModal
        visible={contactsOpen}
        onClose={() => setContactsOpen(false)}
        onSelect={({ mobileNumber: pickedMobile, customerName: pickedName }) => {
          setSelectedCustomerId(null);
          setMobileNumber(pickedMobile);
          if (pickedName) setCustomerName(pickedName);
          setSuccessData(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 40 },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  suggestionBox: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    marginBottom: 14,
    marginTop: -6,
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
  },
  suggestionMobile: { fontSize: 16, fontWeight: '700', color: COLORS.primary },
  suggestionName: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  matchPrompt: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 4,
  },
  previewCard: {
    backgroundColor: COLORS.secondaryLight,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewLabel: { fontSize: 14, fontWeight: '700', color: COLORS.warning },
  previewValue: { fontSize: 22, fontWeight: '900', color: COLORS.secondary },
  successBox: {
    backgroundColor: COLORS.successBg,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#86EFAC',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  successImg: { width: 64, height: 64, borderRadius: 14 },
  successTitle: { fontSize: 17, fontWeight: '800', color: COLORS.success, marginBottom: 2 },
  successText: { fontSize: 13, color: COLORS.text },
  successBalance: { fontSize: 16, fontWeight: '900', color: COLORS.success, marginTop: 2 },
  mobileHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  mobileLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  contactsBtn: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  contactsBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
});
