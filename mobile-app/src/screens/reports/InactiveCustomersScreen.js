import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';
import { ErrorBanner } from '../../components/UI';
import ShareBalanceRow from '../../components/ShareBalanceRow';
import { COLORS } from '../../theme/colors';
import { formatINR } from '../../utils/format';

const DAY_FILTERS = [15, 30, 60];

export default function InactiveCustomersScreen() {
  const { t } = useLanguage();
  const [days, setDays] = useState(30);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadInactive = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/reports/inactive-customers', {
        params: { days, limit: 50 },
      });
      setItems(res.data.data.items || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useFocusEffect(
    useCallback(() => {
      loadInactive();
    }, [loadInactive])
  );

  return (
    <View style={styles.container}>
      <View style={styles.filterRow}>
        {DAY_FILTERS.map((d) => (
          <TouchableOpacity
            key={d}
            style={[styles.chip, days === d && styles.chipActive]}
            onPress={() => setDays(d)}
          >
            <Text style={[styles.chipText, days === d && styles.chipTextActive]}>
              {d}+ {t('daysUnit')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <ErrorBanner message={error} />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        refreshing={loading}
        onRefresh={loadInactive}
        contentContainerStyle={{ padding: 16, paddingTop: 4 }}
        ListEmptyComponent={<Text style={styles.empty}>{t('noInactiveCustomers')}</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.topRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.customer_name || item.mobile_number}</Text>
                <Text style={styles.sub}>
                  {item.mobile_number} • {item.days_inactive} {t('daysAgo')}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.balLabel}>{t('availBalance')}</Text>
                <Text style={styles.balValue}>{formatINR(item.available_balance)}</Text>
              </View>
            </View>

            <ShareBalanceRow
              mobileNumber={item.mobile_number}
              customerName={item.customer_name}
              type="COME_BACK"
              availableBalance={item.available_balance}
            />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  filterRow: { flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 10 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  balLabel: { fontSize: 11, color: COLORS.textMuted },
  balValue: { fontSize: 17, fontWeight: '900', color: COLORS.secondary },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
});
