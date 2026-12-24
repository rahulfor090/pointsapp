import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';
import { AppInput, ErrorBanner, PrimaryButton } from '../../components/UI';
import { CelebrationPop, FadeSlideIn } from '../../components/AnimatedUI';
import ShareBalanceRow from '../../components/ShareBalanceRow';
import { COLORS } from '../../theme/colors';
import { formatINR, generateIdempotencyKey } from '../../utils/format';

const GIFT_IMG = require('../../../assets/images/reward-gift.jpg');

const TYPES = [
  { key: 'CASH_DISCOUNT', label: 'Cash Discount' },
  { key: 'FREE_PRODUCT', label: 'Free Product' },
  { key: 'OTHER', label: 'Other Benefit' },
];

export default function RedeemPointsScreen({ route }) {
  const { t } = useLanguage();
  const preselected = route.params?.customer || null;

  const [query, setQuery] = useState(preselected?.mobile_number || '');
  const [results, setResults] = useState([]);
  const [customer, setCustomer] = useState(preselected);

  const [amount, setAmount] = useState('');
  const [redemptionType, setRedemptionType] = useState('CASH_DISCOUNT');
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('rdm'));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    const incoming = route.params?.customer;
    if (incoming) {
      setCustomer(incoming);
      setQuery(incoming.mobile_number || '');
      setResults([]);
      setError('');
      setSuccess(null);
    }
  }, [route.params?.customer]);

  useEffect(() => {
    const q = query.trim();
    if (customer || q.length < 3) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get('/customers/search', { params: { q } });
        setResults(res.data.data || []);
      } catch {
        setResults([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, customer]);

  const selectCustomer = async (c) => {
    try {
      const res = await apiClient.get(`/customers/${c.id}`);
      setCustomer(res.data.data);
      setQuery(res.data.data.mobile_number);
      setResults([]);
      setSuccess(null);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const executeRedemption = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post('/redemptions', {
        customerId: customer.id,
        redemptionAmount: Number(amount),
        redemptionType,
        productName: productName.trim() || undefined,
        description: description.trim() || undefined,
        notes: notes.trim() || undefined,
        idempotencyKey,
      });
      setSuccess(res.data.data);
      setCustomer((prev) => ({ ...prev, available_balance: res.data.data.updatedBalance }));
      setAmount('');
      setProductName('');
      setDescription('');
      setNotes('');
      setIdempotencyKey(generateIdempotencyKey('rdm'));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const confirmAndRedeem = () => {
    setError('');
    setSuccess(null);
    if (!customer) {
      setError('Please search and select a customer first.');
      return;
    }
    const amt = Number(amount);
    const avail = Number(customer.available_balance || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid redemption amount.');
      return;
    }
    if (amt > avail) {
      setError(`Cannot redeem more than available balance (${formatINR(avail)}).`);
      return;
    }

    Alert.alert(
      'Confirm Redemption',
      `Redeem ${formatINR(amt)} for ${customer.customer_name || customer.mobile_number}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: executeRedemption },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <FadeSlideIn delay={0} distance={12}>
        <View style={styles.bannerCard}>
          <Image source={GIFT_IMG} style={styles.bannerImg} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>{t('redeemBannerTitle')}</Text>
            <Text style={styles.bannerSub}>
              {t('redeemBannerSub')}
            </Text>
          </View>
        </View>
      </FadeSlideIn>

      <ErrorBanner message={error} />

      {success ? (
        <CelebrationPop>
          <View style={styles.successBox}>
            <Text style={styles.successTitle}>{t('redeemConfirmed')}</Text>
            <Text>Ref: {success.redemption.redemption_ref}</Text>
            <Text style={styles.successBal}>New Balance: {formatINR(success.updatedBalance)}</Text>
            <ShareBalanceRow
              mobileNumber={success.redemption.mobile_number}
              customerName={success.redemption.customer_name}
              type="REDEEM"
              points={success.redemption.redemption_amount}
              availableBalance={success.updatedBalance}
              reference={success.redemption.redemption_ref}
            />
          </View>
        </CelebrationPop>
      ) : null}

      <FadeSlideIn delay={80} distance={14} style={styles.formCard}>
        <AppInput
          label={t('searchCustMobile')}
          value={query}
          onChangeText={(val) => {
            setQuery(val);
            setCustomer(null);
          }}
          placeholder="Enter mobile number..."
          keyboardType="phone-pad"
        />

        {results.map((c) => (
          <TouchableOpacity key={c.id} style={styles.resultRow} onPress={() => selectCustomer(c)}>
            <Text style={styles.resultMobile}>{c.mobile_number}</Text>
            <Text style={styles.resultName}>
              {c.customer_name || 'Unnamed'} • Bal: {formatINR(c.available_balance)}
            </Text>
          </TouchableOpacity>
        ))}

        {customer ? (
          <CelebrationPop>
            <View style={styles.balanceCard}>
              <Text style={styles.custTitle}>{customer.customer_name || customer.mobile_number}</Text>
              <Text style={styles.availLabel}>{t('availBalance')}</Text>
              <Text style={styles.availValue}>{formatINR(customer.available_balance)}</Text>
            </View>
          </CelebrationPop>
        ) : null}

        <Text style={styles.sectionLabel}>{t('redemptionType')}</Text>
        <View style={styles.typeRow}>
          {[
            { key: 'CASH_DISCOUNT', label: t('typeCashDiscount') },
            { key: 'FREE_PRODUCT', label: t('typeFreeProduct') },
            { key: 'OTHER', label: t('typeOther') },
          ].map((typeItem) => (
            <TouchableOpacity
              key={typeItem.key}
              style={[styles.typeChip, redemptionType === typeItem.key && styles.typeChipActive]}
              onPress={() => setRedemptionType(typeItem.key)}
            >
              <Text style={[styles.typeText, redemptionType === typeItem.key && styles.typeTextActive]}>
                {typeItem.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <AppInput
          label={t('redeemAmtLabel')}
          value={amount}
          onChangeText={setAmount}
          placeholder="e.g. 100"
          keyboardType="decimal-pad"
        />

        {redemptionType === 'FREE_PRODUCT' ? (
          <AppInput
            label={t('productNameLabel')}
            value={productName}
            onChangeText={setProductName}
            placeholder="e.g. 1kg Sugar"
          />
        ) : null}

        <AppInput label={t('descOptional')} value={description} onChangeText={setDescription} placeholder="Benefit description" />
        <AppInput label={t('notesOptional')} value={notes} onChangeText={setNotes} placeholder="Optional notes" />

        <ErrorBanner message={error} />
        <PrimaryButton title={t('redeemBtn')} onPress={confirmAndRedeem} loading={loading} />
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 40 },
  bannerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bannerImg: { width: 64, height: 64, borderRadius: 14 },
  bannerTitle: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  bannerSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  resultRow: {
    backgroundColor: COLORS.primarySoft,
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  resultMobile: { fontSize: 16, fontWeight: '700', color: COLORS.primary },
  resultName: { fontSize: 13, color: COLORS.textMuted },
  balanceCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  custTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  availLabel: { fontSize: 12, color: '#DBEAFE', marginTop: 6 },
  availValue: { fontSize: 28, fontWeight: '900', color: '#FDE68A' },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  typeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  typeChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  typeText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  typeTextActive: { color: '#FFFFFF' },
  successBox: {
    backgroundColor: COLORS.successBg,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  successTitle: { fontSize: 17, fontWeight: '800', color: COLORS.success },
  successBal: { fontSize: 16, fontWeight: '900', color: COLORS.success, marginTop: 4 },
});
