# SalonFlow — Multi-Tenant Salon & Barbershop SaaS Platform

SalonFlow is a production-grade multi-tenant SaaS platform built with **Django 5**, **Django REST Framework**, **PostgreSQL**, **Django Channels (WebSockets)**, and **React 19 + Vite + Tailwind CSS v4**.

It combines a luxury editorial customer storefront (preserving both desktop editorial and mobile app experiences) with an atomic, concurrency-safe booking engine, real-time WebSocket walk-in queue management, authenticated staff QR attendance & leave management, owner Profit & Loss analytics, and super-admin multi-tenant governance.

---

## Architecture Overview

```text
salonflow/
├── vercel.json                      # Vercel SPA rewrite rules for deep routes
├── .env.example                     # Frontend API & WebSocket base URLs
├── src/                             # React 19 + Vite + Tailwind CSS v4 frontend
│   ├── services/
│   │   ├── apiClient.js             # Central JWT fetch client + single-flight 401 refresh
│   │   ├── queueSocket.js           # Channels WebSocket client + exponential backoff & REST resync
│   │   ├── availabilityService.js   # Live duration availability & public daily summary bridge
│   │   └── qrService.js             # 3 QR flows: Salon Booking, Customer Token, Staff Attendance
│   ├── context/ShopContext.jsx      # Multi-tenant salon state, auth session, live queue & summary
│   └── pages/                       # Storefront, Booking, My Bookings, Owner, P&L, Staff, Admin
└── backend/                         # Modular Django 5 + DRF + Channels backend
    ├── manage.py
    ├── requirements.txt
    ├── docker-compose.yml           # PostgreSQL 16 + Redis 7 for local dev & production parity
    ├── pytest.ini
    ├── config/                      # Env-driven settings, ASGI (HTTP + WS), WSGI, OpenAPI URLs
    ├── apps/
    │   ├── common/                  # Tenant RBAC, AuditLog, standardized errors, Postgres GiST helper
    │   ├── accounts/                # Custom User, JWT Auth, SalonMembership, StaffProfile
    │   ├── salons/                  # Multi-tenant Salon CRUD, slug lookup, QR secret rotation
    │   ├── services/                # Service catalog, price/duration rules, StaffService eligibility
    │   ├── scheduling/              # WorkingHours, ScheduleBreak, duration-based Availability Engine
    │   ├── appointments/            # Atomic booking, state machine, overrun protection, QR verify
    │   ├── queue_management/        # Appointment + walk-in queue, Channels WebSocket consumer, wait estimator
    │   ├── attendance/              # Authenticated manual/QR check-in/out, leaves, audited corrections
    │   ├── notifications/           # Pluggable provider (Console/Email/Webhook), delivery log & retry
    │   ├── subscriptions/           # Salon plan & billing metadata
    │   └── analytics/               # Public-safe Daily Summary, Owner P&L & Expenses, Super Admin KPIs
    └── tests/                       # Comprehensive automated pytest suite (concurrency, RBAC, edge cases)
```

### Key Architectural Guarantees
- **Zero Double-Booking (Dual Layer)**: Application-level `transaction.atomic()` + `select_for_update()` row locking paired with a PostgreSQL GiST `ExclusionConstraint` (`btree_gist` + `tstzrange(start_at, end_at, '[)')`) for blocking statuses (`confirmed`, `checked_in`, `in_progress`).
- **Half-Open Interval Semantics**: Exact adjacent slots (e.g. `12:00–12:40` and `12:40–13:20`) both succeed; partial overlaps fail with `409 Conflict` (`code: "slot_unavailable"`).
- **Duration & Price Snapshot Immutability**: `duration_snapshot` and `price_snapshot` are locked at booking creation and never mutate if a service is edited later.
- **Timezone Discipline**: All timestamps are persisted in UTC (`USE_TZ = True`, `TIME_ZONE = "UTC"`); working hours, weekday rules, queue dates, attendance `work_date`, and daily summary boundaries are calculated in `salon.timezone` (`Asia/Kolkata` default).
- **Strict Multi-Tenant Isolation (Zero IDOR)**: Reusable tenant authorization helpers enforce salon ownership/membership on every protected endpoint and cross-entity payload (`salon_id`, `service_id`, `staff_id`).
- **Privacy-First Public Endpoints**: Public Daily Summary (`/api/salons/{slug}/daily-summary/`) and public WebSocket broadcasts (`ws/queue/{salon_id}/`) emit zero customer PII.

---

## Local Development Setup

### 1. Start PostgreSQL 16 & Redis 7 (Recommended via Docker)
```bash
cd backend
docker compose up -d
cp .env.example .env
```
> **Note (No-Docker Local Fallback)**: If `DATABASE_URL` is left unset, Django automatically falls back to local SQLite (`backend/db.sqlite3` with `IMMEDIATE` transactions) and `InMemoryChannelLayer` for Django Channels so you can run migrations, seed data, and tests immediately. PostgreSQL `btree_gist` + GiST `ExclusionConstraint` activates automatically whenever `DATABASE_URL` points to PostgreSQL.

### 2. Run Backend (Django + ASGI WebSockets)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
python manage.py migrate
python manage.py seed_salonflow

# Run ASGI server (supports HTTP + WebSockets)
python manage.py runserver 0.0.0.0:8000
# Or directly with Daphne:
# daphne -b 0.0.0.0 -p 8000 config.asgi:application
```

### 3. OpenAPI / Swagger API Documentation
Once the backend is running on port `8000`:
- **Swagger UI**: `http://localhost:8000/api/docs/`
- **ReDoc**: `http://localhost:8000/api/redoc/`
- **OpenAPI JSON/YAML Schema**: `http://localhost:8000/api/schema/`
- **Health Check**: `http://localhost:8000/api/health/`

### 4. Run Frontend (React + Vite)
```bash
cp .env.example .env.local
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Seeded Demo Credentials (`python manage.py seed_salonflow`)

| Role | Tenant / Scope | Email | Password |
| :--- | :--- | :--- | :--- |
| **Super Admin** | Platform Governance (`/admin`) | `admin@salonflow.app` | `AdminPass#2026` |
| **Salon Owner #1** | Urban Cuts Barbershop (`/owner/dashboard`) | `owner@urbancuts.demo` | `UrbanOwner#2026` |
| **Staff Barber #1** | Urban Cuts — Julian Reid (`/staff`) | `julian@urbancuts.demo` | `StaffPass#2026` |
| **Staff Barber #2** | Urban Cuts — Devon Brooks (`/staff`) | `devon@urbancuts.demo` | `StaffPass#2026` |
| **Customer #1** | Arjun Patel (`/my-bookings`) | `arjun@customer.demo` | `Customer#2026` |
| **Customer #2** | Ryan Torres (`/my-bookings`) | `ryan@customer.demo` | `Customer#2026` |
| **Salon Owner #2** | Savile Grooming Lounge (`/s/savile-grooming`) | `owner@savile.demo` | `SavileOwner#2026` |
| **Staff #2** | Savile Grooming — Aarav Mehta | `aarav@savile.demo` | `StaffPass#2026` |
| **Pending Salon Owner** | The Brass Chair Atelier (Pending Approval) | `owner@brasschair.demo` | `BrassOwner#2026` |

---

## Running Automated Tests & Production Builds

```bash
# Backend checks & full pytest suite
cd backend
python manage.py makemigrations --check --dry-run
pytest

# Frontend production build
cd ..
npm install
npm run build
```

---

## Zero-Cost Deployment Guide

### Frontend on Vercel
1. Connect this GitHub repository to **Vercel** (Framework Preset: `Vite`, Root Directory: `.`, Build Command: `npm run build`, Output Directory: `dist`).
2. `vercel.json` is already configured with SPA rewrites so all deep routes (`/s/:slug`, `/owner/dashboard`, `/staff`, `/admin`, `/verify/:token`, `/my-bookings`) work cleanly on direct load and refresh.
3. Add Vercel Environment Variables:
   - `VITE_API_BASE_URL=https://<your-backend-domain>/api`
   - `VITE_WS_BASE_URL=wss://<your-backend-domain>/ws`

### Backend & PostgreSQL on Render + Supabase (or Neon / Upstash)
1. **PostgreSQL Database (Free Tier)**: Create a PostgreSQL 16 database on **Supabase** (or Neon) and copy the connection string as `DATABASE_URL`.
2. **Optional Redis (Free Tier)**: Create a Redis instance on **Upstash** and set `REDIS_URL` (`rediss://...`) for multi-worker Django Channels WebSockets (leave unset to use `InMemoryChannelLayer` on single-instance free tier).
3. **Django Web Service on Render**:
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
   - **Start Command**: `daphne -b 0.0.0.0 -p $PORT config.asgi:application`
   - **Environment Variables**:
     - `DJANGO_SECRET_KEY=<strong-random-secret>`
     - `DJANGO_DEBUG=False`
     - `DJANGO_ALLOWED_HOSTS=<your-render-service>.onrender.com`
     - `DATABASE_URL=<postgres-connection-url>`
     - `CORS_ALLOWED_ORIGINS=https://salonflow-omega-three.vercel.app`
     - `CSRF_TRUSTED_ORIGINS=https://salonflow-omega-three.vercel.app`
4. Optionally run `python manage.py seed_salonflow` once via the Render shell to populate the demo showcase tenants.
