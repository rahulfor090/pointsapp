import React, { useCallback, useEffect, useState } from 'react';
import { AppState, View, Text, Image, ScrollView, RefreshControl, StyleSheet, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ErrorBanner, PrimaryButton, SecondaryButton, StatCard } from '../../components/UI';
import { CelebrationPop, FadeSlideIn, ScalePressable } from '../../components/AnimatedUI';
import { COLORS } from '../../theme/colors';
import { formatINR } from '../../utils/format';
import { shareShopPosterPdf } from '../../utils/shopPoster';
import {
  clearCapturedPayment,
  getPendingCapturedPayments,
  isBatteryOptimizationIgnored,
  isNativeListenerAvailable,
  isNotificationPermissionGranted,
  runAutoCaptureDiagnostics,
  subscribeToCapturedPayments,
} from '../../services/upiNotificationService';

const HERO_IMG = require('../../../assets/images/shop-hero.jpg');

export default function DashboardScreen({ navigation }) {
  const { shopProfile } = useAuth();
  const { t } = useLanguage();
  const [summary, setSummary] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [listenerAvailable] = useState(() => isNativeListenerAvailable());
  const [listenerGranted, setListenerGranted] = useState(true);
  const [batteryIgnored, setBatteryIgnored] = useState(true);
  const [capturedPayments, setCapturedPayments] = useState([]);

  const loadSummary = useCallback(async () => {
    try {
      setError('');
      const res = await apiClient.get('/dashboard/summary');
      setSummary(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, []);

  const loadCapturedPayments = useCallback(async () => {
    if (!isNativeListenerAvailable()) return;
    const [diag, batteryOk, pending] = await Promise.all([
      runAutoCaptureDiagnostics(),
      isBatteryOptimizationIgnored(),
      getPendingCapturedPayments(),
    ]);
    const active = Boolean(diag?.permissionGranted && diag?.serviceConnected);
    setListenerGranted(active);
    setBatteryIgnored(diag?.batteryIgnored ?? batteryOk);
    setCapturedPayments(pending);
  }, []);

  useEffect(() => {
    const unsubEvents = subscribeToCapturedPayments((payment) => {
      setCapturedPayments((prev) => [payment, ...prev.filter((p) => p.id !== payment.id)].slice(0, 25));
    });
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadCapturedPayments();
      }
    });
    return () => {
      unsubEvents();
      appStateSub.remove();
    };
  }, [loadCapturedPayments]);

  useFocusEffect(
    useCallback(() => {
      loadSummary();
      loadCapturedPayments();
    }, [loadSummary, loadCapturedPayments])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadSummary(), loadCapturedPayments()]);
    setRefreshing(false);
  };

  const handleDismissPayment = async (id) => {
    await clearCapturedPayment(id);
    setCapturedPayments((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Modern Hero Banner */}
      <FadeSlideIn delay={0} distance={14}>
        <View style={styles.heroCard}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.welcomeTag}>PRINCE POINTS</Text>
            <Text style={styles.shopTitle} numberOfLines={2}>
              {shopProfile?.shop_name || 'Your Shop'}
            </Text>
            <Text style={styles.ownerText}>{t('ownerPrefix')}: {shopProfile?.owner_name}</Text>
          </View>
          <Image source={HERO_IMG} style={styles.heroImg} resizeMode="cover" />
        </View>
      </FadeSlideIn>

      <ErrorBanner message={error} />

      {/* Liveness Red Bar if OS killed or disabled Notification Listener */}
      {listenerAvailable && !listenerGranted ? (
        <TouchableOpacity
          style={styles.redAlertBar}
          onPress={() => navigation.navigate('AutoCaptureSetup')}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.redAlertTitle}>{t('qrStoppedTitle')}</Text>
            <Text style={styles.redAlertSub}>
              {t('qrStoppedSub')}
            </Text>
          </View>
          <Text style={styles.redAlertAction}>{t('fixArrow')}</Text>
        </TouchableOpacity>
      ) : listenerAvailable && !batteryIgnored ? (
        <TouchableOpacity
          style={styles.autoBanner}
          onPress={() => navigation.navigate('AutoCaptureSetup')}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.autoBannerTitle}>{t('batteryTitle')}</Text>
            <Text style={styles.autoBannerSub}>
              {t('batterySub')}
            </Text>
          </View>
          <Text style={styles.enableBtnTextLink}>{t('setupArrow')}</Text>
        </TouchableOpacity>
      ) : null}

      {/* Ready-to-Credit & Unclear-Amount Captured QR Payments */}
      {capturedPayments.filter((p) => p.status !== 'NEEDS_REVIEW').length > 0 ? (
        <CelebrationPop>
          <View style={styles.capturedSection}>
            <Text style={styles.capturedHeader}>
              {t('capturedQrHeader')} ({capturedPayments.filter((p) => p.status !== 'NEEDS_REVIEW').length})
            </Text>
            {capturedPayments
              .filter((p) => p.status !== 'NEEDS_REVIEW')
              .slice(0, 5)
              .map((p) => {
                const isUnclear = p.status === 'UNCLEAR_AMOUNT' || !p.amount;
                return (
                  <View key={p.id} style={styles.capturedCard}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      {isUnclear ? (
                        <>
                          <Text style={styles.unclearTitle}>
                            {p.app}
                          </Text>
                          <Text style={styles.capturedMeta} numberOfLines={2}>
                            {p.rawText || t('amountUnclear')}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text style={styles.capturedAmount}>{formatINR(p.amount)}</Text>
                          <Text style={styles.capturedMeta}>
                            {[p.payerName, p.payerMobile, p.app].filter(Boolean).join(' • ')}
                          </Text>
                        </>
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.creditBtn}
                      onPress={() =>
                        navigation.navigate('AddTransaction', {
                          prefillAmount: isUnclear ? '' : p.amount,
                          prefillName: p.payerName || '',
                          prefillMobile: p.payerMobile || '',
                          prefillNotes: `UPI Auto-Capture (${p.app})`,
                          capturedPaymentId: p.id,
                        })
                      }
                    >
                      <Text style={styles.creditBtnText}>
                        {isUnclear ? t('enterBtn') : t('creditBtn')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.dismissBtn}
                      onPress={() => handleDismissPayment(p.id)}
                    >
                      <Text style={styles.dismissBtnText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
          </View>
        </CelebrationPop>
      ) : null}

      {/* Separate Needs-Your-Review List (Refunds / Failed / Reversed — NEVER 1-tap Credit) */}
      {capturedPayments.filter((p) => p.status === 'NEEDS_REVIEW').length > 0 ? (
        <View style={styles.reviewSection}>
          <Text style={styles.reviewHeader}>
            {t('needsReviewHeader')} ({capturedPayments.filter((p) => p.status === 'NEEDS_REVIEW').length})
          </Text>
          {capturedPayments
            .filter((p) => p.status === 'NEEDS_REVIEW')
            .slice(0, 3)
            .map((p) => (
              <View key={p.id} style={styles.capturedCard}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.reviewTitle}>
                    {p.app} {p.amount ? `• ${formatINR(p.amount)}` : ''}
                  </Text>
                  <Text style={styles.capturedMeta} numberOfLines={2}>
                    {p.rawText}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.dismissBtn}
                  onPress={() => handleDismissPayment(p.id)}
                >
                  <Text style={styles.dismissBtnText}>{t('dismissBtn')}</Text>
                </TouchableOpacity>
              </View>
            ))}
        </View>
      ) : null}

      {/* Two Prominent Quick Actions */}
      <FadeSlideIn delay={80} distance={14} style={styles.actionsRow}>
        <PrimaryButton
          title={t('addTransactionBtn')}
          onPress={() => navigation.navigate('AddTransaction')}
          style={{ flex: 1, marginRight: 8, backgroundColor: COLORS.secondary }}
        />
        <SecondaryButton
          title={t('searchCustomerBtn')}
          onPress={() => navigation.navigate('CustomersTab')}
          style={{ flex: 1, marginLeft: 8 }}
        />
      </FadeSlideIn>

      {/* Metrics Grid */}
      <FadeSlideIn delay={150} distance={16} style={styles.grid}>
        <StatCard title={t('todaysSales')} value={formatINR(summary?.todaySales)} accent={COLORS.success} />
        <StatCard title={t('todaysTx')} value={String(summary?.todayTransactionCount ?? 0)} accent={COLORS.primary} />
        <StatCard title={t('todaysCustomers')} value={String(summary?.todayCustomers ?? 0)} accent={COLORS.primaryLight} />
        <StatCard title={t('totalCustomers')} value={String(summary?.totalCustomers ?? 0)} accent={COLORS.primary} />
        <StatCard title={t('pointsIssued')} value={formatINR(summary?.totalPointsIssued)} accent={COLORS.secondary} />
        <StatCard title={t('pointsRedeemed')} value={formatINR(summary?.totalPointsRedeemed)} accent={COLORS.text} />
      </FadeSlideIn>

      <FadeSlideIn delay={220} distance={16}>
        <View style={styles.outstandingCard}>
          <Text style={styles.outstandingLabel}>{t('totalOutstanding')}</Text>
          <Text style={styles.outstandingValue}>{formatINR(summary?.totalOutstandingBalance)}</Text>
        </View>
      </FadeSlideIn>

      {/* Quick Navigation */}
      <FadeSlideIn delay={280} distance={16}>
        <Text style={styles.sectionTitle}>{t('quickNavigation')}</Text>
        <View style={styles.navGrid}>
          {[
            { label: t('navRedeem'), screen: 'RedeemTab' },
            { label: t('navTransactions'), screen: 'TransactionsTab' },
            { label: t('navInactiveCustomers'), screen: 'InactiveCustomers' },
            { label: t('navReports'), screen: 'Reports' },
            { label: t('navSettings'), screen: 'ShopSettings' },
            { label: t('navAutoCapture'), screen: 'AutoCaptureSetup' },
            { label: t('navProfile'), screen: 'Profile' },
          ].map((item) => (
            <ScalePressable
              key={item.screen}
              style={styles.navChip}
              onPress={() => navigation.navigate(item.screen)}
            >
              <Text style={styles.navChipText}>{item.label}</Text>
            </ScalePressable>
          ))}
          <ScalePressable
            style={[styles.navChip, { borderColor: COLORS.secondary }]}
            onPress={() => shareShopPosterPdf(shopProfile)}
          >
            <Text style={[styles.navChipText, { color: COLORS.secondary }]}>{t('navShopPoster')}</Text>
          </ScalePressable>
        </View>
      </FadeSlideIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 36 },
  heroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 4,
  },
  welcomeTag: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.secondaryBright,
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  shopTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
  ownerText: { fontSize: 13, color: '#DBEAFE', marginTop: 4, fontWeight: '500' },
  heroImg: {
    width: 84,
    height: 84,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  actionsRow: { flexDirection: 'row', marginBottom: 16 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  outstandingCard: {
    backgroundColor: COLORS.secondaryLight,
    borderRadius: 16,
    padding: 16,
    borderLeftWidth: 5,
    borderLeftColor: COLORS.secondary,
    marginBottom: 18,
    elevation: 1,
  },
  outstandingLabel: { fontSize: 13, fontWeight: '700', color: COLORS.warning },
  outstandingValue: { fontSize: 26, fontWeight: '900', color: COLORS.secondary, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  navGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  navChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    elevation: 1,
  },
  navChipText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  autoBanner: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    flexDirection: 'row',
    alignItems: 'center',
  },
  autoBannerTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  autoBannerSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  enableBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  enableBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  enableBtnTextLink: { color: COLORS.primary, fontWeight: '800', fontSize: 13 },
  redAlertBar: {
    backgroundColor: COLORS.error,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  redAlertTitle: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  redAlertSub: { fontSize: 12, color: '#FEE2E2', marginTop: 2 },
  redAlertAction: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  unclearTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  reviewSection: {
    backgroundColor: COLORS.errorBg,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  reviewHeader: { fontSize: 13, fontWeight: '800', color: COLORS.error, marginBottom: 10 },
  reviewTitle: { fontSize: 14, fontWeight: '800', color: COLORS.error },
  capturedSection: {
    backgroundColor: COLORS.secondaryLight,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.secondaryBright,
  },
  capturedHeader: { fontSize: 14, fontWeight: '800', color: COLORS.warning, marginBottom: 10 },
  capturedCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  capturedAmount: { fontSize: 18, fontWeight: '900', color: COLORS.success },
  capturedMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  creditBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    marginRight: 8,
  },
  creditBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  dismissBtn: { padding: 8 },
  dismissBtnText: { color: COLORS.textMuted, fontWeight: '800', fontSize: 15 },
});
