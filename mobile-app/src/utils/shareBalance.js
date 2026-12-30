import { Alert, Linking } from 'react-native';
import { formatINR } from './format';

export function buildPointsMessage({
  shopName = 'Prince Points Shop',
  customerName = '',
  type = 'BALANCE', // 'EARN' | 'REDEEM' | 'BALANCE' | 'COME_BACK'
  purchaseAmount = null,
  points = null,
  availableBalance,
  reference = '',
  language = 'en',
  pointsExpiryDays = 0,
}) {
  const isHi = language === 'hi';
  const greeting = customerName ? `Namaste ${customerName}!` : 'Namaste!';
  const expiryNote =
    pointsExpiryDays > 0
      ? isHi
        ? `\nनोट: ${pointsExpiryDays} दिन तक खरीदारी न करने पर पॉइंट्स एक्सपायर हो जाएंगे।`
        : `\nNote: Points expire after ${pointsExpiryDays} days of inactivity.`
      : '';

  if (type === 'COME_BACK') {
    if (isHi) {
      return (
        `नमस्ते${customerName ? ` ${customerName}` : ''}!\n` +
        `*${shopName}* पर आपकी याद आई।\n` +
        `आपके *${formatINR(availableBalance)}* लॉयल्टी पॉइंट्स जमा हैं — इस हफ्ते आकर इनका लाभ उठाएं!` +
        expiryNote
      );
    }
    return (
      `${greeting}\n` +
      `We missed you at *${shopName}*!\n` +
      `You have *${formatINR(availableBalance)}* loyalty points waiting — visit this week to use them!` +
      expiryNote
    );
  }

  if (type === 'EARN') {
    if (isHi) {
      return (
        `नमस्ते${customerName ? ` ${customerName}` : ''}!\n` +
        `*${shopName}* से खरीदारी के लिए धन्यवाद।\n` +
        `खरीदारी: ${formatINR(purchaseAmount)}\n` +
        `मिले पॉइंट्स: +${formatINR(points)}\n` +
        `*कुल उपलब्ध पॉइंट्स: ${formatINR(availableBalance)}*` +
        (reference ? `\nRef: ${reference}` : '') +
        expiryNote
      );
    }
    return (
      `${greeting}\n` +
      `Thank you for shopping at *${shopName}*.\n` +
      `Purchase: ${formatINR(purchaseAmount)}\n` +
      `Points Earned: +${formatINR(points)}\n` +
      `*Total Available Points: ${formatINR(availableBalance)}*` +
      (reference ? `\nRef: ${reference}` : '') +
      expiryNote
    );
  }

  if (type === 'REDEEM') {
    if (type === 'COME_BACK') {
    if (isHi) {
      return (
        `नमस्ते${customerName ? ` ${customerName}` : ''}!\n` +
        `*${shopName}* पर आपकी याद आई।\n` +
        `आपके *${formatINR(availableBalance)}* लॉयल्टी पॉइंट्स जमा हैं — इस हफ्ते आकर इनका लाभ उठाएं!`
      );
    }
    return (
      `${greeting}\n` +
      `We missed you at *${shopName}*!\n` +
      `You have *${formatINR(availableBalance)}* loyalty points waiting — visit this week to use them!`
    );
  }

  if (isHi) {
      return (
        `नमस्ते${customerName ? ` ${customerName}` : ''}!\n` +
        `*${shopName}* पर पॉइंट्स रिडीम किए गए।\n` +
        `रिडीम राशि: ${formatINR(points)}\n` +
        `*शेष उपलब्ध पॉइंट्स: ${formatINR(availableBalance)}*` +
        (reference ? `\nRef: ${reference}` : '')
      );
    }
    return (
      `${greeting}\n` +
      `Rewards redeemed at *${shopName}*.\n` +
      `Redeemed: ${formatINR(points)}\n` +
      `*Remaining Points Balance: ${formatINR(availableBalance)}*` +
      (reference ? `\nRef: ${reference}` : '')
    );
  }

  if (type === 'COME_BACK') {
    if (isHi) {
      return (
        `नमस्ते${customerName ? ` ${customerName}` : ''}!\n` +
        `*${shopName}* पर आपकी याद आई।\n` +
        `आपके *${formatINR(availableBalance)}* लॉयल्टी पॉइंट्स जमा हैं — इस हफ्ते आकर इनका लाभ उठाएं!`
      );
    }
    return (
      `${greeting}\n` +
      `We missed you at *${shopName}*!\n` +
      `You have *${formatINR(availableBalance)}* loyalty points waiting — visit this week to use them!`
    );
  }

  if (isHi) {
    return (
      `नमस्ते${customerName ? ` ${customerName}` : ''}!\n` +
      `*${shopName}* में आपका लॉयल्टी बैलेंस:\n` +
      `*कुल उपलब्ध पॉइंट्स: ${formatINR(availableBalance)}*`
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
