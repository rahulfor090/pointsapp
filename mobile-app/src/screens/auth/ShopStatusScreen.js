import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { PrimaryButton, SecondaryButton, StatusBadge } from '../../components/UI';
import { COLORS } from '../../theme/colors';

export default function ShopStatusScreen() {
  const { shopProfile, refreshProfile, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshProfile();
    setRefreshing(false);
  };

  const status = shopProfile?.account_status || 'PENDING';

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.shopName}>{shopProfile?.shop_name || 'Your Shop'}</Text>
        <View style={{ marginVertical: 10 }}>
          <StatusBadge status={status} />
        </View>
        <Text style={styles.message}>
          {status === 'PENDING'
            ? 'Your shop registration is under review by Prince Points Super Admin. Once approved, you can add customers, record transactions, and redeem rewards.'
            : `Your shop account is currently ${status}. Please contact Prince Points support at itfosters@gmaill.com for assistance.`}
        </Text>
        <PrimaryButton title="Check Verification Status" onPress={handleRefresh} loading={refreshing} />
        <View style={{ height: 12 }} />
        <SecondaryButton title="Logout" onPress={logout} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', padding: 20 },
  card: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 22, elevation: 3 },
  shopName: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  message: { fontSize: 15, color: COLORS.textMuted, lineHeight: 22, marginBottom: 20 },
});
