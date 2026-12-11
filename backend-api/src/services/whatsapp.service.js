const env = require('../config/env');
const { getPool } = require('../config/db');

const TEMPLATES = {
  OTP: 'prince_points_otp',
  TRANSACTION_CONFIRMATION: 'prince_points_tx_confirm',
  POINTS_EARNED: 'prince_points_earned',
  POINTS_REDEEMED: 'prince_points_redeemed',
  ACCOUNT_VERIFICATION: 'prince_points_account_verified',
  ACCOUNT_SUSPENSION: 'prince_points_account_suspended',
};

/**
 * Send a WhatsApp template message via Meta WhatsApp Business Cloud API.
 * Falls back cleanly if WhatsApp is disabled or delivery fails.
 */
async function sendWhatsAppTemplate({ shopId = null, mobileNumber, countryCode = '+91', templateName, parameters = [] }) {
  const fullNumber = `${countryCode.replace('+', '')}${mobileNumber}`;

  if (!env.whatsapp.enabled || !env.whatsapp.phoneNumberId || !env.whatsapp.accessToken) {
    return {
      delivered: false,
      channel: 'WHATSAPP',
      reason: 'WHATSAPP_DISABLED_OR_UNCONFIGURED',
    };
  }

  try {
    const url = `${env.whatsapp.apiUrl}/${env.whatsapp.phoneNumberId}/messages`;
    const body = {
      messaging_product: 'whatsapp',
      to: fullNumber,
      type: 'template',
      template: {
        name: templateName,
        language: { code: env.whatsapp.templateLang },
        components: parameters.length
          ? [
              {
                type: 'body',
                parameters: parameters.map((val) => ({ type: 'text', text: String(val) })),
              },
            ]
          : [],
      },
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.whatsapp.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    if (!response.ok) {
      const errMsg = data?.error?.message || `HTTP ${response.status}`;
      await logNotification({
        shopId,
        recipientMobile: `${countryCode}${mobileNumber}`,
        channel: 'WHATSAPP',
        templateName,
        payload: { parameters },
        status: 'FAILED',
        errorMessage: errMsg,
      });
      return { delivered: false, channel: 'WHATSAPP', reason: errMsg };
    }

    const messageId = data?.messages?.[0]?.id || null;
    await logNotification({
      shopId,
      recipientMobile: `${countryCode}${mobileNumber}`,
      channel: 'WHATSAPP',
      templateName,
      payload: { parameters },
      providerMessageId: messageId,
      status: 'SENT',
    });

    return { delivered: true, channel: 'WHATSAPP', messageId };
  } catch (err) {
    await logNotification({
      shopId,
      recipientMobile: `${countryCode}${mobileNumber}`,
      channel: 'WHATSAPP',
      templateName,
      payload: { parameters },
      status: 'FAILED',
      errorMessage: err.message,
    });
    return { delivered: false, channel: 'WHATSAPP', reason: err.message };
  }
}

/**
 * Send OTP via WhatsApp Business API, with configurable fallback (SMS_WEBHOOK or DEV_LOG)
 * if the number is not on WhatsApp or delivery fails.
 */
async function sendOtpNotification({ mobileNumber, countryCode = '+91', otp }) {
  const waResult = await sendWhatsAppTemplate({
    mobileNumber,
    countryCode,
    templateName: env.whatsapp.otpTemplateName,
    parameters: [otp, String(env.otp.expiryMinutes)],
  });

  if (waResult.delivered) {
    return { channel: 'WHATSAPP', deliveryStatus: 'SENT', fallbackUsed: false };
  }

  // Fallback mechanism
  if (env.otp.fallbackMode === 'SMS_WEBHOOK' && env.otp.smsFallbackWebhookUrl) {
    try {
      const resp = await fetch(env.otp.smsFallbackWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.otp.smsFallbackApiKey ? { Authorization: `Bearer ${env.otp.smsFallbackApiKey}` } : {}),
        },
        body: JSON.stringify({
          to: `${countryCode}${mobileNumber}`,
          message: `Your Prince Points OTP is ${otp}. Valid for ${env.otp.expiryMinutes} minutes.`,
        }),
      });
      const status = resp.ok ? 'SENT' : 'FAILED';
      await logNotification({
        recipientMobile: `${countryCode}${mobileNumber}`,
        channel: 'SMS_FALLBACK',
        templateName: 'OTP_FALLBACK',
        payload: { purpose: 'OTP' },
        status,
      });
      return { channel: 'SMS_FALLBACK', deliveryStatus: status, fallbackUsed: true };
    } catch (err) {
      await logNotification({
        recipientMobile: `${countryCode}${mobileNumber}`,
        channel: 'SMS_FALLBACK',
        templateName: 'OTP_FALLBACK',
        payload: { purpose: 'OTP' },
        status: 'FAILED',
        errorMessage: err.message,
      });
      return { channel: 'SMS_FALLBACK', deliveryStatus: 'FAILED', fallbackUsed: true };
    }
  }

  // DEV_LOG fallback (never expose OTP in API responses in production)
  if (env.nodeEnv !== 'production') {
    console.info(`[DEV OTP] ${countryCode}${mobileNumber} -> ${otp} (valid ${env.otp.expiryMinutes}m)`);
  }
  await logNotification({
    recipientMobile: `${countryCode}${mobileNumber}`,
    channel: 'SMS_FALLBACK',
    templateName: 'OTP_DEV_LOG',
    payload: { purpose: 'OTP' },
    status: 'SENT',
  });

  return { channel: 'SMS_FALLBACK', deliveryStatus: 'SENT', fallbackUsed: true };
}

/**
 * Send a non-blocking Points Earned or Points Redeemed alert to the customer's mobile number.
 * Uses WhatsApp Cloud API when enabled, with automatic SMS_WEBHOOK / DEV_LOG fallback.
 */
async function sendCustomerPointsNotification({
  shopId,
  shopName = 'Prince Points Shop',
  mobileNumber,
  countryCode = '+91',
  type, // 'EARN' | 'REDEEM'
  purchaseAmount = null,
  points,
  updatedBalance,
  reference,
}) {
  const isEarn = type === 'EARN';
  const templateName = isEarn ? TEMPLATES.POINTS_EARNED : TEMPLATES.POINTS_REDEEMED;
  const parameters = isEarn
    ? [shopName, String(points), String(purchaseAmount), String(updatedBalance), reference]
    : [shopName, String(points), String(updatedBalance), reference];

  const smsText = isEarn
    ? `Namaste! You earned Rs.${points} rewards at ${shopName} on purchase of Rs.${purchaseAmount}. Available balance: Rs.${updatedBalance}. Ref: ${reference}`
    : `Namaste! Rs.${points} rewards redeemed at ${shopName}. Remaining balance: Rs.${updatedBalance}. Ref: ${reference}`;

  try {
    const waResult = env.whatsapp.customerAlertsEnabled
      ? await sendWhatsAppTemplate({
          shopId,
          mobileNumber,
          countryCode,
          templateName,
          parameters,
        })
      : { delivered: false, channel: 'WHATSAPP', reason: 'CUSTOMER_ALERTS_DISABLED' };

    if (waResult.delivered) {
      return { channel: 'WHATSAPP', deliveryStatus: 'SENT', fallbackUsed: false };
    }

    if (env.otp.fallbackMode === 'SMS_WEBHOOK' && env.otp.smsFallbackWebhookUrl) {
      const resp = await fetch(env.otp.smsFallbackWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.otp.smsFallbackApiKey ? { Authorization: `Bearer ${env.otp.smsFallbackApiKey}` } : {}),
        },
        body: JSON.stringify({
          to: `${countryCode}${mobileNumber}`,
          message: smsText,
        }),
      });
      const status = resp.ok ? 'SENT' : 'FAILED';
      await logNotification({
        shopId,
        recipientMobile: `${countryCode}${mobileNumber}`,
        channel: 'SMS_FALLBACK',
        templateName,
        payload: { type, points, updatedBalance, reference },
        status,
      });
      return { channel: 'SMS_FALLBACK', deliveryStatus: status, fallbackUsed: true };
    }

    if (env.nodeEnv !== 'production') {
      console.info(`[DEV CUSTOMER ALERT] ${countryCode}${mobileNumber} -> ${smsText}`);
    }
    await logNotification({
      shopId,
      recipientMobile: `${countryCode}${mobileNumber}`,
      channel: 'SMS_FALLBACK',
      templateName,
      payload: { type, points, updatedBalance, reference },
      status: 'SENT',
    });
    return { channel: 'SMS_FALLBACK', deliveryStatus: 'SENT', fallbackUsed: true };
  } catch (err) {
    if (env.nodeEnv !== 'test') {
      console.error('[CustomerNotification] Failed:', err.message);
    }
    return { channel: 'NONE', deliveryStatus: 'FAILED', fallbackUsed: false };
  }
}

async function logNotification({
  shopId = null,
  recipientMobile,
  channel,
  templateName,
  payload = null,
  providerMessageId = null,
  status = 'QUEUED',
  errorMessage = null,
}) {
  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO notification_logs
       (shop_id, recipient_mobile, channel, template_name, payload, provider_message_id, status, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        shopId,
        recipientMobile,
        channel,
        templateName,
        payload ? JSON.stringify(payload) : null,
        providerMessageId,
        status,
        errorMessage,
      ]
    );
  } catch (err) {
    // Notification logging must never break core financial or auth flows
    if (env.nodeEnv !== 'test') {
      console.error('[NotificationLog] Failed:', err.message);
    }
  }
}

module.exports = {
  TEMPLATES,
  sendWhatsAppTemplate,
  sendOtpNotification,
  sendCustomerPointsNotification,
  logNotification,
};
