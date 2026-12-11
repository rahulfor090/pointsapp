import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { ErrorBanner } from '../../components/UI';
import { COLORS } from '../../theme/colors';
import { formatINR } from '../../utils/format';

export default function ReportsScreen() {
  const [period, setPeriod] = useState('daily');
  const [salesRows, setSalesRows] = useState([]);
  const [customerRows, setCustomerRows] = useState([]);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    setError('');
    try {
      const [salesRes, custRes] = await Promise.all([
        apiClient.get('/reports/sales', { params: { period } }),
        apiClient.get('/reports/customers', { params: { limit: 20 } }),
      ]);
      setSalesRows(salesRes.data.data.rows || []);
      setCustomerRows(custRes.data.data.items || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, [period]);

  useFocusEffect(
    useCallback(() => {
      loadReports();
    }, [loadReports])
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <ErrorBanner message={error} />

      <View style={styles.periodRow}>
        {['daily', 'weekly', 'monthly'].map((p) => (
          <TouchableOpacity
            key={p}
            style={[styles.periodBtn, period === p && styles.periodBtnActive]}
            onPress={() => setPeriod(p)}
          >
            <Text style={[styles.periodText, period === p && styles.periodTextActive]}>
              {p.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Sales & Points Summary ({period})</Text>
      {salesRows.length === 0 ? (
        <Text style={styles.empty}>No sales data yet.</Text>
      ) : (
        salesRows.map((row) => (
          <View key={row.period_key} style={styles.card}>
            <View>
              <Text style={styles.key}>{row.period_key}</Text>
              <Text style={styles.sub}>{row.transaction_count} tx • {row.unique_customers} customers</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.amt}>{formatINR(row.total_sales)}</Text>
              <Text style={styles.pts}>Pts: {formatINR(row.total_points_issued)}</Text>
            </View>
          </View>
        ))
      )}

      <Text style={[styles.sectionTitle, { marginTop: 18 }]}>Top Customers</Text>
      {customerRows.map((c) => (
        <View key={c.id} style={styles.card}>
          <View>
            <Text style={styles.key}>{c.customer_name || c.mobile_number}</Text>
            <Text style={styles.sub}>{c.mobile_number}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.amt}>{formatINR(c.total_purchases)}</Text>
            <Text style={styles.pts}>Bal: {formatINR(c.available_balance)}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },
  periodRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  periodBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  periodBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  periodText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  periodTextActive: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  key: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  amt: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  pts: { fontSize: 12, fontWeight: '700', color: COLORS.success, marginTop: 2 },
  empty: { color: COLORS.textMuted, marginBottom: 12 },
});
