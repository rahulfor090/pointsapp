import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { formatINR } from '../utils/format';
import {
  clearCapturedPayment,
  getPendingCapturedPayments,
  isNativeListenerAvailable,
  subscribeToCapturedPayments,
} from '../services/upiNotificationService';
import { PrimaryButton, SecondaryButton } from './UI';
import { useLanguage } from '../context/LanguageContext';

export default function UpiQuickAddModal({ navigationRef }) {
  const { t } = useLanguage();
  const [activePayment, setActivePayment] = useState(null);
  const shownIdsRef = useRef(new Set());

  const checkPending = useCallback(async () => {
    if (!isNativeListenerAvailable()) return;
    const list = await getPendingCapturedPayments();
    const next = list.find(
      (p) => p.status !== 'NEEDS_REVIEW' && !shownIdsRef.current.has(p.id)
    );
    if (next) {
      shownIdsRef.current.add(next.id);
      setActivePayment(next);
    }
  }, []);

  useEffect(() => {
    if (!isNativeListenerAvailable()) return;

    checkPending();

    const unsub = subscribeToCapturedPayments((payment) => {
      if (payment && payment.status !== 'NEEDS_REVIEW') {
        shownIdsRef.current.add(payment.id);
        setActivePayment(payment);
      }
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkPending();
      }
    });

    return () => {
      unsub();
      appSub.remove();
    };
  }, [checkPending]);

  if (!activePayment) return null;

  const isUnclear = activePayment.status === 'UNCLEAR_AMOUNT' || !activePayment.amount;

  const handleQuickAdd = () => {
    const p = activePayment;
    setActivePayment(null);
    if (navigationRef?.isReady()) {
      navigationRef.navigate('AddTransaction', {
        prefillAmount: isUnclear ? '' : p.amount,
        prefillName: p.payerName || '',
        prefillMobile: p.payerMobile || '',
        prefillNotes: `UPI Auto-Capture (${p.app})`,
        capturedPaymentId: p.id,
      });
    }
  };

  const handleDismiss = async () => {
    const id = activePayment.id;
    setActivePayment(null);
    await clearCapturedPayment(id);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setActivePayment(null)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.tag}>{t('upiDetectedTag')}</Text>
          <Text style={styles.appLabel}>{activePayment.app}</Text>

          {isUnclear ? (
            <Text style={styles.unclearText}>
              {t('amountUnclear')}
            </Text>
          ) : (
            <Text style={styles.amount}>{formatINR(activePayment.amount)}</Text>
          )}

          {activePayment.payerName || activePayment.payerMobile ? (
            <Text style={styles.payer}>
              {[activePayment.payerName, activePayment.payerMobile].filter(Boolean).join(' • ')}
            </Text>
          ) : null}

          <View style={styles.actions}>
            <PrimaryButton
              title={isUnclear ? t('enterTxBtn') : t('quickAddPointsBtn')}
              onPress={handleQuickAdd}
            />
            <View style={{ height: 10 }} />
            <SecondaryButton title={t('laterBtn')} onPress={() => setActivePayment(null)} />
            <TouchableOpacity style={styles.dismissBtn} onPress={handleDismiss}>
              <Text style={styles.dismissText}>{t('dismissPaymentBtn')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 22,
    borderTopWidth: 6,
    borderTopColor: COLORS.secondary,
    elevation: 10,
  },
  tag: {
    fontSize: 11,
    fontWeight: '900',
    color: COLORS.secondary,
    letterSpacing: 1,
  },
  appLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 4,
  },
  amount: {
    fontSize: 34,
    fontWeight: '900',
    color: COLORS.success,
    marginVertical: 10,
  },
  unclearText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    marginVertical: 12,
    lineHeight: 22,
  },
  payer: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 16,
  },
  actions: {
    marginTop: 6,
  },
  dismissBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 6,
  },
  dismissText: {
    color: COLORS.error,
    fontSize: 13,
    fontWeight: '700',
  },
});
