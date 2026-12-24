import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient, { getApiErrorMessage } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';
import { AppInput, ErrorBanner, PrimaryButton, SecondaryButton } from '../../components/UI';
import { COLORS } from '../../theme/colors';
import { formatINR } from '../../utils/format';

export default function CustomersScreen({ navigation }) {
  const { t } = useLanguage();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [newMobile, setNewMobile] = useState('');
  const [newName, setNewName] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const loadCustomers = useCallback(async (q = search) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/customers', { params: { search: q, limit: 50 } });
      setCustomers(res.data.data.items || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      loadCustomers();
    }, [loadCustomers])
  );

  const handleAddCustomer = async () => {
    setModalError('');
    if (!/^[6-9]\d{9}$/.test(newMobile.trim())) {
      setModalError('Enter a valid 10-digit mobile number.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/customers', {
        mobileNumber: newMobile.trim(),
        customerName: newName.trim(),
        notes: newNotes.trim(),
      });
      setModalVisible(false);
      setNewMobile('');
      setNewName('');
      setNewNotes('');
      await loadCustomers();
    } catch (err) {
      setModalError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <AppInput
          value={search}
          onChangeText={(val) => {
            setSearch(val);
            loadCustomers(val);
          }}
          placeholder={t('searchMobileOrName')}
          style={{ flex: 1, marginBottom: 0, marginRight: 10 }}
        />
        <PrimaryButton
          title={t('addShortBtn')}
          onPress={() => setModalVisible(true)}
          style={{ minHeight: 50, paddingHorizontal: 16 }}
        />
      </View>

      <ErrorBanner message={error} />

      <FlatList
        data={customers}
        keyExtractor={(item) => String(item.id)}
        refreshing={loading}
        onRefresh={() => loadCustomers()}
        contentContainerStyle={{ padding: 16, paddingTop: 6 }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>{t('noCustomers')}</Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => navigation.navigate('CustomerDetails', { customerId: item.id })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.custName}>{item.customer_name || 'Unnamed Customer'}</Text>
              <Text style={styles.custMobile}>{item.mobile_number}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.balLabel}>Available</Text>
              <Text style={styles.balValue}>{formatINR(item.available_balance)}</Text>
            </View>
          </TouchableOpacity>
        )}
      />

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('addNewCustomer')}</Text>
            <ErrorBanner message={modalError} />
            <AppInput
              label={t('custMobileLabel')}
              value={newMobile}
              onChangeText={setNewMobile}
              placeholder="10-digit mobile"
              keyboardType="phone-pad"
              maxLength={10}
            />
            <AppInput
              label={t('custNameLabel')}
              value={newName}
              onChangeText={setNewName}
              placeholder="e.g. Rahul"
            />
            <AppInput
              label={t('notesOptional')}
              value={newNotes}
              onChangeText={setNewNotes}
              placeholder="Optional notes"
            />
            <PrimaryButton title={t('saveCustomerBtn')} onPress={handleAddCustomer} loading={saving} />
            <View style={{ height: 10 }} />
            <SecondaryButton title={t('cancelBtn')} onPress={() => setModalVisible(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  topBar: { flexDirection: 'row', padding: 16, paddingBottom: 8, alignItems: 'center' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 1,
  },
  custName: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  custMobile: { fontSize: 14, color: COLORS.textMuted, marginTop: 2 },
  balLabel: { fontSize: 11, color: COLORS.textMuted },
  balValue: { fontSize: 17, fontWeight: '800', color: COLORS.success },
  emptyText: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 15 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.primary, marginBottom: 14 },
});
