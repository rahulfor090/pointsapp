# Prince Points – System Architecture & Security Design

## 1. System Architecture Overview

Prince Points is a multi-tenant, ledger-backed loyalty and rewards platform built for Indian village and small-town shopkeepers. It separates concerns across three independent applications backed by a single normalized MySQL 8.0 database:

```
┌──────────────────────────┐        ┌──────────────────────────┐
│  Shopkeeper Mobile App   │        │   Super Admin Web Panel   │
│  React Native + Expo     │        │   React 18 + Vite        │
│  (Android-first)         │        │   (Responsive Desktop)   │
└────────────┬─────────────┘        └────────────┬─────────────┘
             │ HTTPS / REST JSON (JWT)           │ HTTPS / REST JSON (Admin JWT)
             └──────────────────┬────────────────┘
                                ▼
             ┌────────────────────────────────────┐
             │        Backend API (Node.js)       │
             │   Express.js + MySQL2 + Swagger    │
             │  - Auth & OTP Rate Limiter         │
             │  - Multi-Tenant Isolation Layer    │
             │  - Financial & Ledger Engine       │
             │  - Admin RBAC & Audit Logger       │
             └────────┬──────────────────┬────────┘
                      │                  │
                      ▼                  ▼
             ┌────────────────┐  ┌───────────────────────┐
             │   MySQL 8.0    │  │ WhatsApp Business API │
             │ (InnoDB ACID)  │  │ + SMS/Mock Fallback   │
             └────────────────┘  └───────────────────────┘
```

### Confirmed Technology Stack & Versions
- **Backend API**: Node.js `v25+` (LTS-compatible ESM/CommonJS), Express.js `4.x`, `mysql2` `3.x`, `jsonwebtoken`, `bcryptjs`, `zod` (schema validation), `helmet`, `express-rate-limit`, `swagger-ui-express`, `swagger-jsdoc`.
- **Database**: MySQL `8.0+` (InnoDB engine, `utf8mb4_unicode_ci`, `DECIMAL(12,2)` for INR currency).
- **Shopkeeper Mobile App**: React Native with Expo SDK `52+`, React Navigation, Axios, SecureStore.
- **Super Admin Web Panel**: React `18+`, Vite, Tailwind CSS, React Router.
- **Testing**: Node built-in test runner (`node --test`) + Supertest for API & business-logic verification.

---

## 2. Project Folder Structure

```text
prince_point/
├── backend-api/
│   ├── src/
│   │   ├── config/          # env, db pool, swagger, constants
│   │   ├── controllers/     # HTTP request/response handlers
│   │   ├── middleware/      # JWT auth, tenant guard, admin RBAC, rate-limit, error handler
│   │   ├── repositories/    # Parameterized SQL & transactional DB operations
│   │   ├── routes/          # Express v1 route definitions + OpenAPI annotations
│   │   ├── services/        # Business logic (auth, ledger, transactions, redemptions, whatsapp)
│   │   ├── utils/           # Financial rounding, INR formatting, crypto/OTP helpers, errors
│   │   ├── validators/      # Zod request validation schemas
│   │   └── app.js           # Express app assembly
│   ├── tests/               # Unit, financial, multi-tenant, and API tests
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── database/
│   ├── schema.sql           # Normalized MySQL 8.0 DDL
│   ├── migrations/          # Versioned SQL migrations
│   └── seeds/               # RBAC roles, permissions & local dev Super Admin seed
├── mobile-app/              # Expo React Native Shopkeeper app (Phase 3)
├── admin-panel/             # React Super Admin web app (Phase 4)
├── documentation/           # Architecture, ER diagram, API docs, flows
└── docker-compose.yml       # Local MySQL 8.0 container setup
```

---

## 3. Multi-Tenant Security Strategy

Every shopkeeper operates as an isolated tenant (`shop_id`).

1. **Server-Derived Tenant Context**:
   - The `shop_id` is embedded in the signed JWT access token (`req.auth.shopId`) and verified against the database.
   - Client-supplied `shop_id` in request bodies, query params, or headers is **ignored** for authorization.
2. **Row-Level Tenant Scoping**:
   - Every tenant-owned table (`shop_customers`, `transactions`, `redemptions`, `loyalty_ledger`, `customer_loyalty_balances`, `shop_settings`) includes `shop_id`.
   - Every repository query includes `WHERE shop_id = ?` with parameterized bindings.
   - Cross-tenant resource access (e.g., Shop A requesting Shop B's `customer_id` or `transaction_id`) returns `404 Not Found` or `403 Forbidden`.
3. **Shop Status Enforcement**:
   - `requireVerifiedShop` middleware blocks `PENDING`, `REJECTED`, `SUSPENDED`, and `DEACTIVATED` shops from accessing customers, transactions, redemptions, and settings.
4. **Financial & Ledger Integrity**:
   - All reward calculations (`purchase_amount * percentage / 100` + rounding policy) run strictly on the backend using integer-paisa / `DECIMAL(12,2)` arithmetic.
   - `transactions` and `redemptions` require an `idempotency_key` unique per `shop_id` (`uq_tx_shop_idempotency`) to prevent double-submission on flaky rural networks.
   - `POST /transactions` and `POST /redemptions` execute inside `BEGIN ... COMMIT` transactions with `SELECT ... FOR UPDATE` row locking on `customer_loyalty_balances`.
   - `loyalty_ledger` is append-only; balances are never overwritten directly.
5. **OTP & Auth Hardening**:
   - OTPs are 6-digit random codes stored as bcrypt/HMAC hashes (`otp_hash`) — never plaintext.
   - Enforces per-mobile resend cooldown (60s), max attempts (5), expiration (5 min), and IP/mobile rate limiting.
   - Refresh tokens are stored hashed in `refresh_tokens` and rotated on refresh.
6. **Admin RBAC**:
   - `admin_users` map to `roles` (`SUPER_ADMIN`, `ADMIN`, `SUPPORT_STAFF`) and granular `permissions`.
   - Every admin action (approve, reject, activate, deactivate, suspend) writes to both `shop_verifications` and `audit_logs`.

---

## 4. Development Roadmap

- **Phase 1: Architecture & Database Design** — System architecture, ER diagram, normalized MySQL schema, API spec, flow diagrams, security model.
- **Phase 2: Backend API** — Express.js server, MySQL migrations & seeds, OTP auth + WhatsApp/fallback service, shop registration & verification, shop-scoped customers, idempotent transactions, append-only ledger, redemptions, dashboard/reports + CSV export, Super Admin RBAC APIs, Swagger UI, automated tests.
- **Phase 3: Shopkeeper Mobile App (Expo)** — OTP login, shop registration, pending verification screen, mobile-first dashboard, quick Add Transaction, Redeem Points, customer search/autocomplete, history, settings.
- **Phase 4: Super Admin Web Panel (React)** — Admin login, platform metrics, pending verifications queue, shopkeeper management, reports, audit logs.
- **Phase 5: Testing & Production Readiness** — End-to-end tests, MySQL backup/recovery runbook, deployment guides.
