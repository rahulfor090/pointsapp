import React, { useCallback, useState } from 'react';
import { View, Text, Image, ScrollView, RefreshControl, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, PrimaryButton, SecondaryButton, StatCard } from '../../components/UI';
import { FadeSlideIn, ScalePressable } from '../../components/AnimatedUI';
import { COLORS } from '../../theme/colors';
import { formatINR } from '../../utils/format';

const HERO_IMG = require('../../../assets/images/shop-hero.jpg');

export default function DashboardScreen({ navigation }) {
  const { shopProfile } = useAuth();
  const [summary, setSummary] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    try {
      setError('');
      const res = await apiClient.get('/dashboard/summary');
      setSummary(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSummary();
    }, [loadSummary])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSummary();
    setRefreshing(false);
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
            <Text style={styles.ownerText}>Owner: {shopProfile?.owner_name}</Text>
          </View>
          <Image source={HERO_IMG} style={styles.heroImg} resizeMode="cover" />
        </View>
      </FadeSlideIn>

      <ErrorBanner message={error} />

      {/* Two Prominent Quick Actions */}
      <FadeSlideIn delay={80} distance={14} style={styles.actionsRow}>
        <PrimaryButton
          title="+ Add Transaction"
          onPress={() => navigation.navigate('AddTransaction')}
          style={{ flex: 1, marginRight: 8, backgroundColor: COLORS.secondary }}
        />
        <SecondaryButton
          title="Search Customer"
          onPress={() => navigation.navigate('CustomersTab')}
          style={{ flex: 1, marginLeft: 8 }}
        />
      </FadeSlideIn>

      {/* Metrics Grid */}
      <FadeSlideIn delay={150} distance={16} style={styles.grid}>
        <StatCard title="Today's Sales" value={formatINR(summary?.todaySales)} accent={COLORS.success} />
        <StatCard title="Today's Transactions" value={String(summary?.todayTransactionCount ?? 0)} accent={COLORS.primary} />
        <StatCard title="Today's Customers" value={String(summary?.todayCustomers ?? 0)} accent={COLORS.primaryLight} />
        <StatCard title="Total Customers" value={String(summary?.totalCustomers ?? 0)} accent={COLORS.primary} />
        <StatCard title="Points Issued" value={formatINR(summary?.totalPointsIssued)} accent={COLORS.secondary} />
        <StatCard title="Points Redeemed" value={formatINR(summary?.totalPointsRedeemed)} accent={COLORS.text} />
      </FadeSlideIn>

      <FadeSlideIn delay={220} distance={16}>
        <View style={styles.outstandingCard}>
          <Text style={styles.outstandingLabel}>Total Outstanding Loyalty Balance</Text>
          <Text style={styles.outstandingValue}>{formatINR(summary?.totalOutstandingBalance)}</Text>
        </View>
      </FadeSlideIn>

      {/* Quick Navigation */}
      <FadeSlideIn delay={280} distance={16}>
        <Text style={styles.sectionTitle}>Quick Navigation</Text>
        <View style={styles.navGrid}>
          {[
            { label: 'Redeem Points', screen: 'RedeemTab' },
            { label: 'Transactions', screen: 'TransactionsTab' },
            { label: 'Reports & CSV', screen: 'Reports' },
            { label: 'Shop Settings', screen: 'ShopSettings' },
            { label: 'Shop Profile', screen: 'Profile' },
          ].map((item) => (
            <ScalePressable
              key={item.screen}
              style={styles.navChip}
              onPress={() => navigation.navigate(item.screen)}
            >
              <Text style={styles.navChipText}>{item.label}</Text>
            </ScalePressable>
          ))}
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
});
