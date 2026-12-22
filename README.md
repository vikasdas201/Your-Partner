# Your Partner

**Your Partner** is an offline-first B2B wholesale order, delivery, cash collection, and inventory management platform built with **Expo (React Native)** and a **Spring Boot 3** REST API backed by **PostgreSQL**.

It supports three role-protected workflows inside one mobile application:
- **Order Boy** — assigned routes, store onboarding with GPS pinning, live stock catalog, GST billing (CGST/SGST), offline queueing, and PDF tax invoices
- **Delivery Boy** — route dispatch, map navigation, delivery status updates, partial/full Cash, UPI, Cheque & Credit collection, warehouse returns, and day-end cash reconciliation
- **Admin** — real-time overview KPIs, 7-day sales chart, SKU & inbound purchase stock management, daily sales & monthly GST reports, and route/staff management

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Mobile App** | Expo SDK `58`, Expo Router, React Native `0.88`, React `19`, TypeScript `6` |
| **State & Offline Sync** | Zustand + `AsyncStorage` persisted write queue, `expo-network` auto-sync |
| **Device APIs** | `expo-location`, `react-native-maps`, `expo-print`, `expo-sharing`, `@expo/vector-icons` |
| **Backend API** | Spring Boot `3.4.5`, Java `17`, Maven, Spring Security (stateless JWT), `JdbcTemplate`, BCrypt |
| **Database** | PostgreSQL (compatible with Supabase Postgres or local PostgreSQL) |
| **Build & Deploy** | EAS Build (`eas.json`) for Android APK/AAB & iOS, Docker (`backend/Dockerfile`) |

---

## Architecture Overview

```text
Your-Partner/
├── src/
│   ├── app/
│   │   ├── _layout.tsx            # Hydration, JWT verification, Stack.Protected role guards & auto-sync
│   │   ├── index.tsx              # Role-based entry redirect
│   │   ├── login.tsx              # Branded sign-in
│   │   ├── profile.tsx            # Shared Profile & Settings (edit profile, password, sync, sign out)
│   │   ├── (order)/               # Light Field theme — routes, stores, billing, bills
│   │   ├── (delivery)/            # Light Field dispatch/stop + Obsidian Dark settlement
│   │   └── (admin)/               # Obsidian Dark theme — dashboard, inventory, reports, manage
│   ├── components/                # AppFooter, AdminTabBar, RoleShell, UI helpers
│   ├── constants/                 # enterpriseTheme.ts (LightField & ObsidianDark palettes)
│   ├── hooks/                     # useAutoSync.ts (network & foreground queue flushing)
│   ├── lib/                       # api.ts (JWT + refresh), auth.ts, partnerApi.ts, adminApi.ts, billPdf.ts
│   ├── store/                     # usePartnerStore.ts (persisted session, routes & offline queue)
│   └── types/                     # partner.ts shared TypeScript contracts
├── backend/
│   ├── src/main/java/com/yourpartner/backend/
│   │   ├── config/                # SecurityConfig (JWT filter, RBAC, CORS)
│   │   ├── controller/            # AuthController, PartnerController, AdminController, HealthController
│   │   ├── dto/                   # AuthDtos, PartnerDtos, AdminDtos
│   │   ├── exception/             # ApiException, GlobalExceptionHandler
│   │   ├── security/              # JwtService, JwtAuthFilter, AuthPrincipal
│   │   └── service/               # AuthService, PartnerService, AdminService
│   ├── sql/auth_credentials.sql   # Additive credentials table for Spring Boot auth
│   ├── Dockerfile                 # Multi-stage Maven + Temurin 17 JRE image
│   └── pom.xml
├── supabase/migrations/
│   ├── 001_init.sql               # Core PostgreSQL schema, enums, indexes, RLS & GST views
│   └── 002_store_onbording.sql    # First-visit store GPS onboarding columns & policy
├── app.json                       # Expo config & native location permissions
└── eas.json                       # EAS development, preview (APK), and production (AAB) profiles
```

---

## Core Features

### Authentication & Profile
- Stateless JWT `access_token` + rotating `refresh_token` (`jjwt`) with automatic single-flight token refresh on `401`
- Role-based protected routing via Expo Router `Stack.Protected`
- Account enable/disable enforcement (`is_active`)
- Shared **Profile & Settings** screen: edit name/phone, change password (BCrypt verified), switch active route, inspect/sync offline queue, and sign out safely

### Order Boy Workflow
- Pull-to-refresh assigned routes with active route indicator and offline queue status
- Store directory with search, **+ Store** creation, outstanding credit balance, and **Verified / Needs GPS** status
- First-visit **GPS capture & reverse geocoding** (`expo-location`) with offline queue fallback
- Live stock catalog with low-stock / out-of-stock badges, quantity stepper capped at live stock, and line-item discounts
- Real-time **CGST / SGST / Grand Total** calculation and transactional server-side stock deduction (`FOR UPDATE` row locking + idempotent `client_sync_id`)
- Formatted **GST Tax Invoice PDF** generation and sharing from both checkout and the route ledger

### Delivery Boy Workflow
- Route dispatch queue with **Open Stops / Settled / All** filters and KPI summary
- Store stop view with embedded map pin (`react-native-maps`), **Navigate ↗** (Apple/Google Maps), and PDF export
- Delivery status progression (`confirmed` → `dispatched` → `delivered`)
- Partial & full **Cash / UPI / Cheque / Credit** collection with overpayment guard, live remaining-balance progress bar (remains **Pending** until remaining = ₹0), and automatic credit balance deduction
- **Return to Stock** modal logging `return_in` stock transactions
- **Day-End Cash Reconciliation** showing cash to hand over, UPI, cheque, pending dues, returns count, and today's payment ledger

### Admin Control Room
- Today's IST KPIs (`Sales`, `Collected`, `Pending Dues`, `GST Output`) and 7-day revenue bar chart
- Low-stock alert banner and today's worker-wise Cash/UPI breakdown
- Full SKU CRUD (price, cost, HSN, GST %, reorder level, manual adjustment audit logs) + **inbound supplier purchase invoices** (`purchase_in`)
- **Daily Sales** (`daily_sales_tax_report`) and **Monthly GST Summary** (`monthly_gst_summary`) reports
- Route creation, worker assignment, role updates, and account enable/disable toggles

### Offline-First Architecture
- Persisted `AsyncStorage` write queue for:
  - `CREATE_BILL` (idempotent via `client_sync_id`)
  - `CAPTURE_STORE_ADDRESS`
  - `RECORD_PAYMENT`
  - `UPDATE_BILL_STATUS`
- Automatic flushing via `expo-network` when connectivity returns or the app foregrounds, plus manual **Sync Now** controls

---

## REST API Overview

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health check |
| `POST` | `/api/auth/login` | Public | Authenticate & receive JWT tokens, profile, and routes |
| `POST` | `/api/auth/refresh` | Public | Rotate access & refresh tokens |
| `GET` / `PATCH` | `/api/auth/me` | Authenticated | Fetch or update current user profile |
| `POST` | `/api/auth/change-password` | Authenticated | Change password with current password check |
| `GET` | `/api/routes` | Authenticated | List routes (role-filtered) |
| `GET` | `/api/routes/{routeId}/stores` | Authenticated | List stores on a route |
| `POST` | `/api/stores` | Authenticated | Create a new store |
| `PUT` | `/api/stores/{storeId}/address` | Authenticated | Save verified store address & GPS pin |
| `GET` | `/api/inventory` | Authenticated | Live stock catalog |
| `GET` | `/api/routes/{routeId}/bills` | Authenticated | List bills for a route |
| `POST` | `/api/bills` | Authenticated | Atomic bill creation, stock deduction & idempotency |
| `GET` | `/api/bills/{billId}` | Authenticated | Bill detail with items, store GPS & payment history |
| `PATCH` | `/api/bills/{billId}/status` | Authenticated | Update delivery status |
| `POST` | `/api/bills/{billId}/payments` | Authenticated | Record Cash/UPI/Cheque/Credit payment |
| `POST` | `/api/bills/{billId}/returns` | Authenticated | Return billed items back to stock |
| `GET` | `/api/delivery/settlement` | Authenticated | Today's IST worker settlement summary |
| `GET` | `/api/admin/overview` | Admin | KPIs, 7-day sales & worker collections |
| `GET` | `/api/admin/reports` | Admin | Daily sales & monthly GST views |
| `GET` / `POST` / `PUT` | `/api/admin/inventory` | Admin | Manage SKUs & stock adjustments |
| `POST` | `/api/admin/purchases` | Admin | Record supplier invoice & inbound stock |
| `GET` / `PATCH` | `/api/admin/staff` | Admin | List staff, update role & active status |
| `POST` / `PATCH` | `/api/admin/routes` | Admin | Create routes & assign workers |

---

## Local Setup

### Prerequisites
- **Node.js** (LTS) & **npm**
- **Java 17+** & **Maven 3.9+** (or **IntelliJ IDEA**)
- **PostgreSQL** database (local or Supabase Postgres)
- **Expo Go** on Android/iOS (for physical-device testing on the same Wi-Fi)

### 1. Database Setup
Run these SQL scripts in order against your PostgreSQL database:
1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_store_onbording.sql`
3. `backend/sql/auth_credentials.sql`

Then link a login email and BCrypt password to an existing `public.profiles` row (example query is included in `backend/sql/auth_credentials.sql`).

### 2. Backend Setup (`backend/`)
Copy `backend/.env.example` to `backend/.env`:

```env
PORT=8080
DB_URL=jdbc:postgresql://<HOST>:5432/postgres?sslmode=require
DB_USERNAME=<DB_USER>
DB_PASSWORD=<DB_PASSWORD>
JWT_SECRET=<RANDOM_32_PLUS_CHAR_SECRET>
CORS_ALLOWED_ORIGINS=*
```

> If connecting to Supabase Postgres on an IPv4-only network, use the **Session pooler** host (`*.pooler.supabase.com:5432`) with `?sslmode=require`.

Run the server:

```bash
cd backend
mvn spring-boot:run
```

Verify: open `http://localhost:8080/api/health`.

### 3. Mobile App Setup
In the project root, copy `.env.example` to `.env`:

```env
# Use your computer's Wi-Fi IP for Expo Go, or your HTTPS API domain for production
EXPO_PUBLIC_API_BASE_URL=http://<YOUR_WIFI_IP>:8080
```

Install dependencies and start Expo:

```bash
npm install
npx expo start --clear
```

> Physical iOS devices using newer Expo Go versions must be signed into the same Expo account as Expo CLI (`npx expo login`).

---

## Verification Commands

```bash
# Mobile app
npx tsc --noEmit
npx expo lint
npx expo-doctor

# Backend
mvn -f backend/pom.xml -DskipTests package
```

---

## Deployment

### Backend (Docker)
Deploy `backend/Dockerfile` to Render, Railway, Fly.io, or any container host with these environment variables:
- `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` (32+ random chars), `CORS_ALLOWED_ORIGINS`

### Mobile Builds (EAS)
1. Configure your live HTTPS API URL in EAS:
   ```bash
   npx eas-cli@latest env:create --scope project --name EXPO_PUBLIC_API_BASE_URL --value "https://your-api-domain.com" --environment preview
   ```
2. Build Android **APK** (direct install):
   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```
3. Build Android **AAB** (Google Play Store):
   ```bash
   npx eas-cli@latest build --platform android --profile production
   ```

> **Note:** Android allows direct free APK installation. Standalone iOS builds (TestFlight / App Store) require an Apple Developer account.

---

## Security Checklist Before Production
- Rotate database passwords and generate a strong random `JWT_SECRET` (never commit `.env` or `backend/.env`)
- Restrict `CORS_ALLOWED_ORIGINS` to trusted origins
- Serve the backend exclusively over **HTTPS**
- Keep Row Level Security enabled on Supabase tables (especially `public.auth_credentials`)

---

## License

This project is licensed under the [MIT License](LICENSE).
