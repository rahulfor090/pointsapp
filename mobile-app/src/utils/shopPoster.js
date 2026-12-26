import { Alert } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPosterHtml(shopProfile) {
  const shopName = escapeHtml(shopProfile?.shop_name || 'Prince Points Shop');
  const location = escapeHtml(
    [shopProfile?.village, shopProfile?.district].filter(Boolean).join(', ')
  );
  const mobile = escapeHtml(shopProfile?.mobile_number || '');

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 28px;
            background: #ffffff;
            color: #0f172a;
          }
          .poster {
            border: 8px solid #1e3a8a;
            border-radius: 24px;
            padding: 32px 26px;
            text-align: center;
          }
          .brand-pill {
            display: inline-block;
            background: #1e3a8a;
            color: #fde68a;
            font-weight: 800;
            font-size: 16px;
            padding: 8px 22px;
            border-radius: 999px;
            letter-spacing: 1px;
          }
          .shop-name {
            font-size: 38px;
            font-weight: 900;
            color: #1e3a8a;
            margin: 18px 0 6px;
          }
          .location {
            font-size: 16px;
            color: #475569;
            margin-bottom: 22px;
          }
          .hero-box {
            background: #fef3c7;
            border: 3px solid #d97706;
            border-radius: 18px;
            padding: 22px 18px;
            margin: 16px 0 24px;
          }
          .hindi-title {
            font-size: 28px;
            font-weight: 900;
            color: #b45309;
            margin: 0 0 8px;
          }
          .eng-title {
            font-size: 20px;
            font-weight: 800;
            color: #1e3a8a;
            margin: 0;
          }
          .steps {
            text-align: left;
            background: #f8fafc;
            border-radius: 16px;
            padding: 18px 22px;
            margin: 18px 0;
            border: 1px solid #cbd5e1;
          }
          .step {
            font-size: 17px;
            font-weight: 700;
            margin: 10px 0;
            color: #0f172a;
          }
          .badge {
            display: inline-block;
            background: #15803d;
            color: #ffffff;
            font-size: 22px;
            font-weight: 900;
            padding: 10px 26px;
            border-radius: 14px;
            margin-top: 10px;
          }
          .footer {
            margin-top: 22px;
            font-size: 13px;
            color: #64748b;
          }
        </style>
      </head>
      <body>
        <div class="poster">
          <div class="brand-pill">PRINCE POINTS • REWARDS</div>
          <div class="shop-name">${shopName}</div>
          ${location ? `<div class="location">${location}${mobile ? ` • ${mobile}` : ''}</div>` : ''}

          <div class="hero-box">
            <div class="hindi-title">हर खरीदारी पर कैशबैक पॉइंट्स पाएं!</div>
            <div class="eng-title">Earn Loyalty Points on Every Purchase!</div>
          </div>

          <div class="steps">
            <div class="step">1. दुकान से खरीदारी करें / Shop at our counter</div>
            <div class="step">2. अपना मोबाइल नंबर बताएं / Share your mobile number</div>
            <div class="step">3. पॉइंट्स बचाएं और नकद छूट या सामान पाएं / Redeem for discount or gifts</div>
          </div>

          <div class="badge">1 Point = ₹1</div>

          <div class="footer">Powered by Prince Points</div>
        </div>
      </body>
    </html>
  `;
}

export async function shareShopPosterPdf(shopProfile) {
  try {
    const html = buildPosterHtml(shopProfile);
    const { uri } = await Print.printToFileAsync({ html });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Share or Print Shop Poster',
      });
    } else {
      await Print.printAsync({ html });
    }
  } catch (err) {
    Alert.alert('Poster Error', err?.message || 'Unable to generate poster');
  }
}

export async function printShopPoster(shopProfile) {
  try {
    const html = buildPosterHtml(shopProfile);
    await Print.printAsync({ html });
  } catch (err) {
    Alert.alert('Print Error', err?.message || 'Unable to print poster');
  }
}
