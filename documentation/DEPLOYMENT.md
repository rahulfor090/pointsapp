# Prince Points – Local Setup, WhatsApp Configuration & Production Deployment

## 1. Local Development Setup

### A. Database (MySQL 8.0)
```bash
docker compose up -d
```

### B. Backend API
```bash
cd backend-api
cp .env.example .env
npm install
npm run migrate
npm run seed
npm run dev
```
- API Base: `http://localhost:4000/api/v1`
- Swagger UI: `http://localhost:4000/api-docs`
- Local Dev Super Admin (from `.env.example`): `admin@princepoints.local` / `Admin@12345ChangeMe`

### C. Super Admin Web Panel
```bash
cd admin-panel
cp .env.example .env
npm install
npm run dev
```
- Opens at `http://localhost:5173`

### D. Shopkeeper Mobile App (Expo)
```bash
cd mobile-app
cp .env.example .env
npm install
npx expo start --android
```
- Android Emulator uses `http://10.0.2.2:4000/api/v1`; physical Android devices on the same Wi-Fi should set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:4000/api/v1`.

---

## 2. WhatsApp Business Cloud API Configuration

1. Create a Meta App in **Meta for Developers** and add the **WhatsApp** product.
2. Obtain your **Phone Number ID** and a **Permanent System User Access Token**.
3. Create an approved OTP authentication template (e.g. `prince_points_otp`) with 2 body parameters: `{{1}}` (OTP) and `{{2}}` (expiry minutes).
4. Set in `backend-api/.env`:
   ```env
   WHATSAPP_ENABLED=true
   WHATSAPP_PHONE_NUMBER_ID=123456789012345
   WHATSAPP_ACCESS_TOKEN=EAAG...
   WHATSAPP_OTP_TEMPLATE_NAME=prince_points_otp
   ```
5. **Fallback**: If a shopkeeper's number is not on WhatsApp or Meta API fails, `whatsapp.service.js` automatically falls back to `SMS_WEBHOOK` (if `OTP_FALLBACK_MODE=SMS_WEBHOOK` and `SMS_FALLBACK_WEBHOOK_URL` are configured) or `DEV_LOG` in non-production environments.

---

## 3. Production Deployment & Backup Strategy

- **Backend**: Deploy `backend-api` behind HTTPS (Nginx / AWS ALB / Cloudflare) with `NODE_ENV=production`, strong 32+ char random JWT/HMAC secrets, and `CORS_ORIGINS` restricted to the Admin Panel domain.
- **Admin Panel**: Run `npm run build` inside `admin-panel/` and serve `dist/` on CDN/Nginx with `VITE_API_URL` pointing to `https://api.yourdomain.com/api/v1`.
- **Mobile App**: Build signed Android AAB/APK with EAS (`eas build --platform android`).
- **Database Backup & Recovery**:
  - Enable automated daily `mysqldump --single-transaction --routines --triggers prince_points` + binary logging (point-in-time recovery) on RDS/Managed MySQL.
  - Retain daily snapshots for 30 days and test restore drills monthly.
