# Your Partner — Spring Boot Backend

REST API built with **Spring Boot 3.4**, **Java 17**, **Maven**, **Spring Security (JWT)**, and **PostgreSQL** (`JdbcTemplate`).
It reuses the existing PostgreSQL schema in `supabase/migrations/` (`001_init.sql` and `002_store_onbording.sql`).

## 1. Database Setup

Run these in order on your PostgreSQL database (Supabase Postgres or local Postgres):

1. `../supabase/migrations/001_init.sql` *(skip if already applied on Supabase)*
2. `../supabase/migrations/002_store_onbording.sql` *(skip if already applied on Supabase)*
3. `sql/auth_credentials.sql` *(adds `public.auth_credentials` with RLS enabled)*

Then add login credentials for your existing `public.profiles` user(s) (see the commented `INSERT` example inside `sql/auth_credentials.sql`). `crypt('password', gen_salt('bf', 10))` produces a BCrypt hash compatible with Spring Security.

## 2. Environment Variables

Copy `.env.example` to `.env` (or export them in PowerShell before running):

```powershell
$env:DB_URL="jdbc:postgresql://<HOST>:5432/postgres?sslmode=require"
$env:DB_USERNAME="<DB_USER>"
$env:DB_PASSWORD="<DB_PASSWORD>"
$env:JWT_SECRET="replace-with-a-random-string-at-least-32-chars"
```

> **Supabase Postgres:** Use the **Session pooler** connection string from **Project Settings → Connect** (IPv4 compatible on Windows/home networks) and append `?sslmode=require`.

## 3. Run Locally

```powershell
cd backend
mvn spring-boot:run
```

Server starts at `http://localhost:8080`. Verify with:

```powershell
Invoke-RestMethod http://localhost:8080/api/health
```

## 4. Available Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/login` | Public | Email/password login → JWT tokens, profile, routes |
| `POST` | `/api/auth/refresh` | Public | Refresh access token |
| `GET` | `/api/auth/me` | Bearer | Current user profile & assigned routes |
| `GET` | `/api/routes` | Bearer | Role-filtered routes |
| `GET` | `/api/routes/{routeId}/stores` | Bearer | Stores on a route |
| `POST` | `/api/stores` | Bearer | Create store |
| `PUT` | `/api/stores/{storeId}/address` | Bearer | Save verified store address & GPS |
| `GET` | `/api/inventory` | Bearer | Catalog with live stock |
| `GET` | `/api/routes/{routeId}/bills` | Bearer | Bills on a route |
| `POST` | `/api/bills` | Bearer | Atomic bill creation, stock deduction & idempotency (`client_sync_id`) |
