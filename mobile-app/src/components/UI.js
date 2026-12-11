import React from 'react';
import {
  Text,
  TextInput,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { ScalePressable } from './AnimatedUI';

export function PrimaryButton({ title, onPress, loading = false, disabled = false, style }) {
  return (
    <ScalePressable
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.primaryBtn,
        (disabled || loading) && styles.btnDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.primaryBtnText}>{title}</Text>
      )}
    </ScalePressable>
  );
}

export function SecondaryButton({ title, onPress, loading = false, disabled = false, style }) {
  return (
    <ScalePressable
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.secondaryBtn, (disabled || loading) && styles.btnDisabled, style]}
    >
      {loading ? (
        <ActivityIndicator color={COLORS.primary} />
      ) : (
        <Text style={styles.secondaryBtnText}>{title}</Text>
      )}
    </ScalePressable>
  );
}

export function AppInput({ label, value, onChangeText, placeholder, keyboardType = 'default', maxLength, multiline = false, editable = true, secureTextEntry = false, style }) {
  return (
    <View style={[styles.inputGroup, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        keyboardType={keyboardType}
        maxLength={maxLength}
        multiline={multiline}
        editable={editable}
        secureTextEntry={secureTextEntry}
        style={[
          styles.input,
          multiline && { minHeight: 88, textAlignVertical: 'top' },
          !editable && { backgroundColor: '#F1F5F9', color: COLORS.textMuted },
        ]}
      />
    </View>
  );
}

export function StatCard({ title, value, accent = COLORS.primary, bg = COLORS.surface }) {
  return (
    <View style={[styles.statCard, { borderLeftColor: accent, backgroundColor: bg }]}>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={[styles.statValue, { color: accent }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

export function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <View style={styles.errorBanner}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function StatusBadge({ status }) {
  const map = {
    VERIFIED: { bg: COLORS.successBg, fg: COLORS.success },
    PENDING: { bg: COLORS.warningBg, fg: COLORS.warning },
    REJECTED: { bg: COLORS.errorBg, fg: COLORS.error },
    SUSPENDED: { bg: COLORS.errorBg, fg: COLORS.error },
    DEACTIVATED: { bg: '#E2E8F0', fg: '#334155' },
  };
  const palette = map[status] || map.PENDING;
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  primaryBtn: {
    backgroundColor: COLORS.primary,
    minHeight: 54,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    minHeight: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  secondaryBtnText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: COLORS.text,
  },
  statCard: {
    borderRadius: 16,
    padding: 15,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 12,
    width: '48.2%',
  },
  statTitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginBottom: 6,
  },
  statValue: {
    fontSize: 19,
    fontWeight: '900',
  },
  errorBanner: {
    backgroundColor: COLORS.errorBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorText: {
    color: COLORS.error,
    fontSize: 14,
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
