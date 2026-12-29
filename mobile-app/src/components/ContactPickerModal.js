import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Contacts from 'expo-contacts';
import { useLanguage } from '../context/LanguageContext';
import { AppInput, SecondaryButton } from './UI';
import { COLORS } from '../theme/colors';

function normalizeIndianMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  return /^[6-9]\d{9}$/.test(last10) ? last10 : null;
}

export default function ContactPickerModal({ visible, onClose, onSelect }) {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [permError, setPermError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setSearch('');
    setPermError('');
    let active = true;

    (async () => {
      setLoading(true);
      try {
        const { status } = await Contacts.requestPermissionsAsync();
        if (status !== 'granted') {
          if (active) setPermError(t('contactsPermDenied'));
          return;
        }
        const { data } = await Contacts.getContactsAsync({
          fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
          sort: Contacts.SortTypes.FirstName,
        });
        if (!active) return;

        const seen = new Set();
        const normalized = [];
        for (const c of data || []) {
          const name = (c.name || '').trim();
          for (const p of c.phoneNumbers || []) {
            const mobile = normalizeIndianMobile(p.number);
            if (!mobile || seen.has(mobile)) continue;
            seen.add(mobile);
            normalized.push({ id: `${c.id}-${mobile}`, name, mobile });
          }
        }
        setContacts(normalized);
      } catch {
        if (active) setPermError(t('contactsPermDenied'));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [visible, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts.slice(0, 60);
    return contacts
      .filter((c) => c.name.toLowerCase().includes(q) || c.mobile.includes(q))
      .slice(0, 60);
  }, [contacts, search]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('pickFromContacts')}</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
        </View>

        <View style={{ padding: 16, paddingBottom: 6 }}>
          <AppInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('searchContactsPlaceholder')}
            style={{ marginBottom: 8 }}
          />
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : permError ? (
          <View style={styles.centerBox}>
            <Text style={styles.errText}>{permError}</Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingTop: 4 }}
            ListEmptyComponent={<Text style={styles.empty}>{t('noContactsFound')}</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.row}
                onPress={() => {
                  onSelect({ mobileNumber: item.mobile, customerName: item.name });
                  onClose();
                }}
              >
                <Text style={styles.name}>{item.name || item.mobile}</Text>
                <Text style={styles.mobile}>{item.mobile}</Text>
              </TouchableOpacity>
            )}
          />
        )}

        <View style={styles.footer}>
          <SecondaryButton title={t('cancelBtn')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.primary,
    paddingTop: 48,
    paddingBottom: 16,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  closeBtn: { padding: 6 },
  closeText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  row: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  mobile: { fontSize: 13, color: COLORS.primary, fontWeight: '600', marginTop: 2 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 32 },
  centerBox: { padding: 24, alignItems: 'center' },
  errText: { color: COLORS.error, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  footer: { padding: 16, backgroundColor: COLORS.surface, borderTopWidth: 1, borderColor: COLORS.border },
});
