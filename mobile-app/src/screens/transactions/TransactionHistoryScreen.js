import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';
import { AppInput, ErrorBanner } from '../../components/UI';
import { COLORS } from '../../theme/colors';
import { formatDateTime, formatINR } from '../../utils/format';

export default function TransactionHistoryScreen() {
  const { t } = useLanguage();
  const [tab, setTab] = useState('TRANSACTIONS'); // TRANSACTIONS | REDEMPTIONS
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = tab === 'TRANSACTIONS' ? '/transactions' : '/redemptions';
      const res = await apiClient.get(endpoint, { params: { search, limit: 50 } });
      setItems(res.data.data.items || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems])
  );

  return (
    <View style={styles.container}>
      <View style={styles.tabRow}>
        {['TRANSACTIONS', 'REDEMPTIONS'].map((tabItem) => (
          <TouchableOpacity
            key={tabItem}
            style={[styles.tabBtn, tab === tabItem && styles.tabBtnActive]}
            onPress={() => setTab(tabItem)}
          >
            <Text style={[styles.tabText, tab === tabItem && styles.tabTextActive]}>
              {tabItem === 'TRANSACTIONS' ? t('purchasesTab') : t('redemptionsTab')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <AppInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('searchRefPlaceholder')}
          style={{ marginBottom: 8 }}
        />
        <ErrorBanner message={error} />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => `${tab}-${item.id}`}
        refreshing={loading}
        onRefresh={loadItems}
        contentContainerStyle={{ padding: 16, paddingTop: 4 }}
        ListEmptyComponent={<Text style={styles.empty}>{t('noRecords')}</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.customer_name || item.mobile_number}</Text>
              <Text style={styles.sub}>{item.mobile_number}</Text>
              <Text style={styles.ref}>
                {tab === 'TRANSACTIONS' ? item.transaction_ref : item.redemption_ref}
              </Text>
              <Text style={styles.date}>
                {formatDateTime(tab === 'TRANSACTIONS' ? item.transaction_at : item.redeemed_at)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              {tab === 'TRANSACTIONS' ? (
                <>
                  <Text style={styles.amt}>{formatINR(item.purchase_amount)}</Text>
                  <Text style={styles.pts}>+{formatINR(item.points_earned)} ({item.applied_loyalty_percentage}%)</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.amt, { color: COLORS.error }]}>-{formatINR(item.redemption_amount)}</Text>
                  <Text style={styles.sub}>{item.redemption_type}</Text>
                </>
              )}
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  tabRow: { flexDirection: 'row', padding: 16, paddingBottom: 10, gap: 10 },
  tabBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  tabTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    elevation: 1,
  },
  name: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  sub: { fontSize: 13, color: COLORS.textMuted },
  ref: { fontSize: 12, color: COLORS.primary, fontWeight: '600', marginTop: 2 },
  date: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  amt: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  pts: { fontSize: 13, fontWeight: '700', color: COLORS.success, marginTop: 2 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 32 },
});
