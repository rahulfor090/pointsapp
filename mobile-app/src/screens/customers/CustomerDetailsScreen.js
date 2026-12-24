import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { ErrorBanner, PrimaryButton, SecondaryButton, StatCard } from '../../components/UI';
import ShareBalanceRow from '../../components/ShareBalanceRow';
import { COLORS } from '../../theme/colors';
import { formatDateTime, formatINR } from '../../utils/format';

export default function CustomerDetailsScreen({ route, navigation }) {
  const { customerId } = route.params;
  const [customer, setCustomer] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [custRes, txRes] = await Promise.all([
        apiClient.get(`/customers/${customerId}`),
        apiClient.get(`/customers/${customerId}/transactions`),
      ]);
      setCustomer(custRes.data.data);
      setLedger(txRes.data.data.items || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <ErrorBanner message={error} />
      {customer ? (
        <>
          <View style={styles.headerCard}>
            <Text style={styles.name}>{customer.customer_name || 'Unnamed Customer'}</Text>
            <Text style={styles.mobile}>{customer.mobile_number}</Text>
          </View>

          <View style={styles.grid}>
            <StatCard title="Available Points" value={formatINR(customer.available_balance)} accent={COLORS.success} />
            <StatCard title="Total Purchases" value={formatINR(customer.total_purchases)} accent={COLORS.primary} />
            <StatCard title="Points Earned" value={formatINR(customer.total_earned)} accent={COLORS.secondary} />
            <StatCard title="Points Redeemed" value={formatINR(customer.total_redeemed)} accent={COLORS.text} />
          </View>

          <View style={styles.actionsRow}>
            <PrimaryButton
              title="+ Add Transaction"
              onPress={() => navigation.navigate('AddTransaction', { customer })}
              style={{ flex: 1, marginRight: 8 }}
            />
            <SecondaryButton
              title="Redeem Points"
              onPress={() =>
                navigation.navigate('MainTabs', {
                  screen: 'RedeemTab',
                  params: { customer },
                })
              }
              style={{ flex: 1, marginLeft: 8 }}
            />
          </View>

          <ShareBalanceRow
            mobileNumber={customer.mobile_number}
            customerName={customer.customer_name}
            type="BALANCE"
            availableBalance={customer.available_balance}
          />
          <View style={{ height: 14 }} />

          <Text style={styles.sectionTitle}>Loyalty Ledger History</Text>
          {ledger.length === 0 ? (
            <Text style={styles.empty}>No transactions or redemptions yet.</Text>
          ) : (
            ledger.map((item) => {
              const isEarn = item.entry_type === 'EARN';
              return (
                <View key={item.id} style={styles.ledgerRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ledgerType}>{item.entry_type}</Text>
                    <Text style={styles.ledgerDesc}>{item.description}</Text>
                    <Text style={styles.ledgerDate}>{formatDateTime(item.created_at)}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.ledgerAmt, { color: isEarn ? COLORS.success : COLORS.error }]}>
                      {isEarn ? `+${formatINR(item.credit_amount)}` : `-${formatINR(item.debit_amount)}`}
                    </Text>
                    <Text style={styles.ledgerBal}>Bal: {formatINR(item.balance_after)}</Text>
                  </View>
                </View>
              );
            })
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 36 },
  headerCard: { backgroundColor: COLORS.primary, borderRadius: 14, padding: 16, marginBottom: 14 },
  name: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  mobile: { fontSize: 15, color: '#DBEAFE', marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  actionsRow: { flexDirection: 'row', marginVertical: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 10 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 20 },
  ledgerRow: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ledgerType: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  ledgerDesc: { fontSize: 13, color: COLORS.text, marginTop: 2 },
  ledgerDate: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  ledgerAmt: { fontSize: 16, fontWeight: '800' },
  ledgerBal: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
});
