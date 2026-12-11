# Prince Points – ER Diagram & Core Flows

## 1. Database Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ shops : owns
    shops ||--|| shopkeeper_profiles : has
    shops ||--|| shop_settings : configures
    shops ||--o{ shop_verifications : undergoes
    shops ||--o{ shop_customers : manages
    customers ||--o{ shop_customers : linked_to
    shop_customers ||--|| customer_loyalty_balances : maintains
    shop_customers ||--o{ transactions : makes
    shop_customers ||--o{ redemptions : redeems
    shop_customers ||--o{ loyalty_ledger : records
    transactions ||--o| loyalty_ledger : creates_earn
    redemptions ||--o| loyalty_ledger : creates_redeem
    roles ||--o{ admin_users : assigned
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : mapped
    admin_users ||--o{ shop_verifications : reviews
```

---

## 2. Authentication & Shopkeeper Registration Flow

```mermaid
sequenceDiagram
    actor Shopkeeper
    participant MobileApp as Mobile App (Expo)
    participant API as Backend API
    participant DB as MySQL
    participant WA as WhatsApp / Fallback

    Shopkeeper->>MobileApp: Enter 10-digit mobile number
    MobileApp->>API: POST /api/v1/auth/send-otp
    API->>DB: Check cooldown & rate limit
    API->>DB: Store hashed OTP in otp_requests (expires in 5m)
    API->>WA: Send OTP template via WhatsApp Cloud API
    alt WhatsApp delivery fails
        API->>WA: Trigger configurable fallback (SMS / Dev Log)
    end
    API-->>MobileApp: 200 OK (cooldownSeconds: 60)

    Shopkeeper->>MobileApp: Enter 6-digit OTP
    MobileApp->>API: POST /api/v1/auth/verify-otp
    API->>DB: Verify otp_hash, attempts <= 5, not expired
    API->>DB: Upsert user & check existing shop
    alt New Shopkeeper (no shop yet)
        API-->>MobileApp: 200 OK (registrationRequired: true, tempToken)
        Shopkeeper->>MobileApp: Fill Shop & Owner Profile
        MobileApp->>API: POST /api/v1/auth/complete-registration
        API->>DB: Create shops (PENDING), shopkeeper_profiles, shop_settings
        API-->>MobileApp: 201 Created (status: PENDING, tokens)
    else Existing Shopkeeper
        API-->>MobileApp: 200 OK (accessToken, refreshToken, shopStatus)
    end
```

---

## 3. Add Transaction & Earn Loyalty Flow

```mermaid
sequenceDiagram
    actor Shopkeeper
    participant App as Mobile App
    participant API as Backend API
    participant DB as MySQL (ACID Tx)

    Shopkeeper->>App: Select/Add Customer + Enter ₹ Amount + Idempotency-Key
    App->>API: POST /api/v1/transactions
    API->>API: Verify JWT + Verified Shop Status
    API->>DB: BEGIN TRANSACTION
    API->>DB: Check (shop_id, idempotency_key)
    alt Duplicate submission
        DB-->>API: Existing transaction found
        API-->>App: 200 OK (idempotent replay)
    else New transaction
        API->>DB: Load shop_settings (percentage, rounding, min_amount)
        API->>API: Calculate points = round(amount * pct / 100)
        API->>DB: SELECT ... FOR UPDATE on customer_loyalty_balances
        API->>DB: INSERT transactions
        API->>DB: INSERT loyalty_ledger (EARN, credit=points, balance_after)
        API->>DB: UPDATE customer_loyalty_balances (+purchase, +earned, +available)
        API->>DB: COMMIT
        API-->>App: 201 Created (transaction + updatedBalance)
    end
```

---

## 4. Redeem Points Flow

```mermaid
sequenceDiagram
    actor Shopkeeper
    participant App as Mobile App
    participant API as Backend API
    participant DB as MySQL (ACID Tx)

    Shopkeeper->>App: Search customer -> Enter redemption amount & type -> Confirm
    App->>API: POST /api/v1/redemptions
    API->>API: Verify JWT + Verified Shop Status
    API->>DB: BEGIN TRANSACTION
    API->>DB: Check (shop_id, idempotency_key)
    API->>DB: SELECT ... FOR UPDATE on customer_loyalty_balances
    alt redemption_amount > available_balance
        API->>DB: ROLLBACK
        API-->>App: 400 Bad Request (Insufficient loyalty balance)
    else Sufficient balance
        API->>DB: INSERT redemptions (with redemption_ref)
        API->>DB: INSERT loyalty_ledger (REDEEM, debit=amount, balance_after)
        API->>DB: UPDATE customer_loyalty_balances (+redeemed, -available)
        API->>DB: COMMIT
        API-->>App: 201 Created (redemption + updatedBalance)
    end
```
