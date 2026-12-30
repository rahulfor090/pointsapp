import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  buildPointsMessage,
  openSmsWithMessage,
  openWhatsAppWithMessage,
} from '../utils/shareBalance';
import { COLORS } from '../theme/colors';

export default function ShareBalanceRow({
  mobileNumber,
  customerName,
  type = 'BALANCE',
  purchaseAmount = null,
  points = null,
  availableBalance,
  reference = '',
}) {
  const { shopProfile } = useAuth();
  const { language, t } = useLanguage();
  if (!mobileNumber) return null;

  const msg = buildPointsMessage({
    shopName: shopProfile?.shop_name || 'Prince Points Shop',
    customerName,
    type,
    purchaseAmount,
    points,
    availableBalance,
    reference,
    language,
    pointsExpiryDays: Number(shopProfile?.points_expiry_days || 0),
  });

  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.waBtn}
        onPress={() => openWhatsAppWithMessage(mobileNumber, msg)}
      >
        <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
        <Text style={styles.waText}>{t('sendOnWhatsApp')}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.smsBtn}
        onPress={() => openSmsWithMessage(mobileNumber, msg)}
      >
        <Ionicons name="chatbubble-outline" size={15} color={COLORS.primary} />
        <Text style={styles.smsText}>{t('sendSms')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  waBtn: {
    flex: 1.3,
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  waText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  smsBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1.2,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  smsText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
