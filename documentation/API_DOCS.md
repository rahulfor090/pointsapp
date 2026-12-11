# Prince Points – REST API Documentation (v1)

Base URL: `/api/v1`  
Interactive Swagger UI: `GET /api-docs`  
OpenAPI JSON: `GET /api-docs.json`

All responses follow a consistent envelope:
```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```
Error responses:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": []
  }
}
```

---

## 1. Authentication (`/api/v1/auth`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/send-otp` | Public | Send 6-digit OTP via WhatsApp (with fallback) |
| POST | `/auth/verify-otp` | Public | Verify OTP; returns tokens or `registrationToken` |
| POST | `/auth/complete-registration` | Registration JWT | Create shop, profile, and default settings (`PENDING`) |
| POST | `/auth/refresh-token` | Public | Rotate refresh token and issue new access token |
| POST | `/auth/logout` | Shopkeeper JWT | Revoke refresh token |
| DELETE | `/auth/account` | Shopkeeper JWT + Re-auth OTP | Soft-delete shopkeeper account preserving financial/audit records |

---

## 2. Shop Profile & Settings (`/api/v1/shop`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/shop/profile` | Shopkeeper JWT | Get shop & owner profile + verification status |
| PUT | `/shop/profile` | Shopkeeper JWT | Update shop/owner profile fields |
| GET | `/shop/settings` | Verified Shop JWT | Get loyalty percentage, rounding, redemption rules |
| PUT | `/shop/settings` | Verified Shop JWT | Update loyalty settings (applies to new transactions only) |

---

## 3. Customers (`/api/v1/customers`) – Verified Shop Required

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/customers` | Paginated list of shop-scoped customers with balances |
| POST | `/customers` | Add customer by mobile number (unique per shop) |
| GET | `/customers/search?q=...` | Fast autocomplete search by mobile number or name |
| GET | `/customers/:id` | Customer profile + balance summary |
| GET | `/customers/:id/transactions` | Customer transaction & redemption history |
| GET | `/customers/:id/balance` | Customer available balance & ledger reconciliation |

---

## 4. Transactions (`/api/v1/transactions`) – Verified Shop Required

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/transactions` | Create purchase transaction + `EARN` ledger entry (requires `idempotencyKey`) |
| GET | `/transactions` | List/filter transactions (date range, customer search, pagination) |
| GET | `/transactions/:id` | Get single transaction details |

---

## 5. Redemptions (`/api/v1/redemptions`) – Verified Shop Required

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/redemptions` | Redeem points (`CASH_DISCOUNT`, `FREE_PRODUCT`, `OTHER`) + `REDEEM` ledger entry |
| GET | `/redemptions` | List/filter redemptions |
| GET | `/redemptions/:id` | Get single redemption details |

---

## 6. Dashboard & Reports (`/api/v1/dashboard`, `/api/v1/reports`) – Verified Shop Required

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/dashboard/summary` | Today's customers, tx count, sales, total customers, points issued/redeemed, outstanding balance |
| GET | `/reports/sales?period=daily\|weekly\|monthly` | Sales & rewards report by period |
| GET | `/reports/customers` | Customer-wise purchase & reward report |
| GET | `/reports/export/csv` | Export filtered transactions/redemptions as CSV |

---

## 7. Super Admin Panel (`/api/v1/admin`) – Admin JWT + RBAC

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| POST | `/admin/auth/login` | Public | Admin email/password login |
| GET | `/admin/dashboard` | `dashboard:read` | Platform-wide shopkeeper, customer, tx, sales, rewards metrics |
| GET | `/admin/shops` | `shops:read` | Searchable shopkeeper listing with status filters |
| GET | `/admin/shops/:id` | `shops:read` | Full shop profile, verification history, stats |
| POST | `/admin/shops/:id/approve` | `shops:verify` | Approve pending shopkeeper (`VERIFIED`) |
| POST | `/admin/shops/:id/reject` | `shops:verify` | Reject pending shopkeeper (`REJECTED`) with reason |
| POST | `/admin/shops/:id/activate` | `shops:manage` | Activate shop (`VERIFIED`) |
| POST | `/admin/shops/:id/deactivate` | `shops:manage` | Deactivate shop (`DEACTIVATED`) |
| POST | `/admin/shops/:id/suspend` | `shops:manage` | Suspend shop (`SUSPENDED`) with reason |
| GET | `/admin/shops/:id/customers` | `shops:read` | View shop's customers |
| GET | `/admin/transactions` | `reports:read` | Platform-wide transactions filtered by shop/date |
| GET | `/admin/redemptions` | `reports:read` | Platform-wide redemptions filtered by shop/date |
| GET | `/admin/reports` | `reports:read` | Platform-wide aggregated reports |
| GET | `/admin/audit-logs` | `audit:read` | View immutable audit trail |
