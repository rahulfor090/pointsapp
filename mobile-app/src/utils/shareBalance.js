import { Alert, Linking } from 'react-native';
import { formatINR } from './format';

export function buildPointsMessage({
  shopName = 'Prince Points Shop',
  customerName = '',
  type = 'BALANCE', // 'EARN' | 'REDEEM' | 'BALANCE'
  purchaseAmount = null,
  points = null,
  availableBalance,
  reference = '',
}) {
  const greeting = customerName ? `Namaste ${customerName}!` : 'Namaste!';

  if (type === 'EARN') {
    return (
      `${greeting}\n` +
      `Thank you for shopping at *${shopName}*.\n` +
      `Purchase: ${formatINR(purchaseAmount)}\n` +
      `Points Earned: +${formatINR(points)}\n` +
      `*Total Available Points: ${formatINR(availableBalance)}*` +
      (reference ? `\nRef: ${reference}` : '')
    );
  }

  if (type === 'REDEEM') {
    return (
      `${greeting}\n` +
      `Rewards redeemed at *${shopName}*.\n` +
      `Redeemed: ${formatINR(points)}\n` +
      `*Remaining Points Balance: ${formatINR(availableBalance)}*` +
      (reference ? `\nRef: ${reference}` : '')
    );
  }

  return (
    `${greeting}\n` +
    `Your loyalty points balance at *${shopName}*:\n` +
    `*Total Available Points: ${formatINR(availableBalance)}*`
  );
}

export async function openWhatsAppWithMessage(mobileNumber, message) {
  const digits = String(mobileNumber || '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('WhatsApp Not Found', 'Could not open WhatsApp on this phone.');
  }
}

export async function openSmsWithMessage(mobileNumber, message) {
  const digits = String(mobileNumber || '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `+91${digits}` : digits;
  const url = `sms:${phone}?body=${encodeURIComponent(message)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('SMS App Error', 'Could not open the SMS app on this phone.');
  }
}
