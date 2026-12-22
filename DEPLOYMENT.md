# Subly — Local Development & Shared Hosting Deployment (PHP 8.3+ & MySQL)

This repository includes:
- **Production Backend (`/api/`):** Complete Native PHP 8.3+ REST API using PDO + MySQL (`database.sql`).
- **Frontend (`/src/`):** React + Vite SPA calling relative `/api/...` URLs (zero hardcoded `localhost` hosts).
- **Preview Compatibility Server (`server.ts`):** Kept temporarily because this cloud preview container does not include PHP or MySQL binaries. **Do not delete `server.ts` until you have tested all endpoints on a live PHP 8.3+ & MySQL environment.**

---

## 1. Local Development (Vite + PHP 8.3+ + MySQL)

### Prerequisites
- PHP **8.3+** with `pdo_mysql`, `json`, `mbstring`, and `session` extensions enabled.
- MySQL **8.0+** or MariaDB **10.6+**.
- Node.js **20+** & `npm`.

### Step A — Create & Import the Database
```bash
mysql -u root -p < database.sql
```
Or import `/database.sql` using phpMyAdmin / TablePlus / DBeaver. This creates `users`, `categories`, `subscriptions`, `payment_history`, `settings`, and `activity_logs` with foreign keys and indexes.

### Step B — Configure Database Credentials
Option 1 (`.env` in project root):
```bash
cp .env.example .env
```
Edit `.env` and fill in `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASS` (never prefix secrets with `VITE_`).

Option 2 (private PHP config file):
```bash
cp api/config/database.local.example.php api/config/database.local.php
```
Fill in your local MySQL credentials. Both `.env` and `api/config/database.local.php` are gitignored.

### Step C — Run the PHP API Server
From the project root:
```bash
php -S 127.0.0.1:8000 api/index.php
```

### Step D — Run Vite Dev Server (with `/api` proxy)
In a second terminal:
```bash
PHP_API_TARGET=http://127.0.0.1:8000 npm run dev:vite
```
Vite proxies all `/api/*` requests directly to your local PHP 8.3+ server and MySQL database on the same origin, so session cookies and CSRF tokens work identically to production.

---

## 2. Production Deployment on Shared Hosting

1. Create a MySQL database (e.g. `subly`) in cPanel / phpMyAdmin and import `/database.sql`.
2. Build the frontend:
   ```bash
   npm run build
   ```
3. Upload the contents of `dist/` (including `.htaccess` and `assets/`) into `public_html/`.
4. Upload the `/api/` folder into `public_html/api/`.
5. Configure MySQL credentials using server environment variables or `public_html/api/config/database.local.php`. Keep `public_html/api/.htaccess` and `public_html/api/config/.htaccess` intact so Apache blocks direct access to config, helper, middleware, and `.env` files.
6. Enable HTTPS (SSL) so session cookies automatically gain the `Secure` attribute alongside `HttpOnly` and `SameSite=Lax`.

---

## 3. Verification Checklist (Before Retiring `server.ts`)

Verify all flows against your live PHP 8.3+ + MySQL server:
- Register (`POST /api/auth/register`), Login (`POST /api/auth/login`), Session check (`GET /api/auth/me`), Logout (`POST /api/auth/logout`).
- Categories CRUD (`GET/POST/PUT/DELETE /api/categories`) including duplicate-name prevention.
- Subscriptions CRUD (`GET/POST/PUT/DELETE /api/subscriptions`) with search, category filter, status filter, currency filter, and sorting.
- Payment History & Mark as Paid (`GET/POST/PUT/DELETE /api/payments`) verifying safe billing date advancement.
- Dashboard & Analytics (`GET /api/analytics/{overview,spending,categories}`) and Activity Logs (`GET /api/activities`).
- Settings (`GET/PUT /api/settings`, `PUT /api/settings/password`), JSON/CSV Export (`GET /api/settings/export`), JSON Import (`POST /api/settings/import`), and Account Deletion (`DELETE /api/settings/account`).
- Per-user data isolation: confirm Account A cannot view, update, or delete Account B's records by ID.

Once every check passes on PHP/MySQL, you may remove `server.ts`, `.data/`, and `tsx`/`express`/`cookie-parser` dependencies if deploying exclusively to PHP shared hosting.
