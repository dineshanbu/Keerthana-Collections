# Keerthana Collections — Full-Stack E-Commerce Platform

A complete luxury Indian saree e-commerce storefront, customer account portal, checkout & live tracking flow, and protected Admin Studio built with **React + TypeScript + Express + Tailwind CSS + Chart.js**.

## Architecture Modes

### Local development (no database service required)

Run `npm install`, copy `.env.example` to `.env`, and run `npm run dev`.
Open http://localhost:3000. Set unique JWT secrets in `.env`.
With `DATABASE_MODE=local`, a persistent embedded PostgreSQL database is created
in `.local-data/postgres`; migrations and the 12-product demo catalog load at startup.
Only run one server against this local database directory at a time.
Set `DATABASE_MODE=postgres` and the `SQL_*` variables to use an external database.

### 1. Live Hosted Preview (Cloud SQL PostgreSQL + Drizzle ORM)
The live preview in this workspace runs an Express REST API (`/api/v1/*`) connected to a provisioned **Cloud SQL PostgreSQL** database with **32 normalized tables** managed by Drizzle ORM (`src/db/schema.ts`).

- **Start Development Server**: `npm run dev` (Express + Vite middleware on port `3000`)
- **Production Build**: `npm run build` followed by `npm start`
- **API Documentation**: Visit `/api/v1/docs` or `/api/v1/docs.json`

### 2. Standalone MySQL 8.0 + TypeORM Export (`/aarini-sarees/`)
For local or self-hosted MySQL deployments, the complete **48-table MySQL 8.0 InnoDB schema**, optional seed script, and TypeORM configuration are provided in `/aarini-sarees/`:

- `aarini-sarees/database/schema.sql` — 48 normalized MySQL tables (`DECIMAL(12,2)`, foreign keys, indexes, `utf8mb4`).
- `aarini-sarees/database/seed/dev_seed.sql` — Optional MySQL development seed script.
- `aarini-sarees/backend/src/config/data-source.ts` — TypeORM `DataSource` configuration.
- `aarini-sarees/backend/src/entities/CoreEntities.ts` — TypeORM entity definitions.
- `aarini-sarees/backend/src/migrations/1700000000000-InitialAariniSchema.ts` — TypeORM migration runner.

To initialize locally with MySQL:
```bash
mysql -u root -p < aarini-sarees/database/schema.sql
# Optional development seed:
mysql -u root -p < aarini-sarees/database/seed/dev_seed.sql
```

## First-Run Admin Setup & Optional Catalog Seed

## Store and admin features

- **Orders & Tracking:** manage statuses, save AWB/location independently, and view order history.
- **User Management:** activate/deactivate customer accounts; existing sessions are checked against the account status.
- **My Account → Addresses:** save multiple addresses, choose a default, and delete addresses. Checkout can select saved addresses.
- **Products:** upload JPG/PNG/WebP photos (10 MB) and MP4/WebM video (30 MB), or enter media URLs. Maximum four items; the first must be a cover photo.
- **Reviews:** customer comments start pending. Admins approve/reject them; only approved reviews are public. Customers track moderation in My Account → Reviews. Verified purchase requires a delivered order.
- **About Us & Banners:** edit the About page. **Contact & Store Settings:** edit contact details, homepage story and Instagram profile link.
- **Notifications:** inspect SMTP configuration and email delivery status. Welcome, password reset and order status emails are queued persistently. Failed delivery retries up to five times; missing SMTP configuration never marks messages as sent.

### Google sign-in and email setup

The current root app uses PostgreSQL/PGlite, not XAMPP MySQL. The `aarini-sarees/backend` directory contains a separate MySQL schema export; running XAMPP does not connect the root app to MySQL.

For Google sign-in, enable the Google provider in Firebase Authentication, add `localhost` (and your production domain) to authorized domains, and enter the Firebase web app values in `.env`: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`. Set `FIREBASE_PROJECT_ID` to the same project ID for server verification. Restart the server after changes and rebuild for production. See [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin).

For email, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in `.env`. Use your provider's authenticated sender address. Usually port 587 uses `SMTP_SECURE=false` (STARTTLS); port 465 uses `SMTP_SECURE=true`. No real delivery occurs until these values are supplied. Inspect Admin → Notifications after restarting. See [Nodemailer SMTP settings](https://nodemailer.com/smtp).

Keep passwords and private credentials in `.env`, never in `VITE_*` variables. Only public Firebase web configuration belongs in `VITE_*` values.

### First-run owner setup

1. Navigate to **`/admin`**.
2. On first launch (when no admin account exists yet), complete the **First-Run Super Admin Setup** form. Once claimed, the bootstrap endpoint automatically locks.
   - Optional hardening: set `ADMIN_BOOTSTRAP_PASSCODE` in your environment secrets before sharing the preview.
3. Click **"Load Dev Saree Seed (12)"** in the Admin header to populate 12 authentic handwoven sarees (with bespoke generated studio imagery), 6 categories, 6 collections, 3 promo codes (`AARINI10`, `BRIDAL2000`, `WELCOME500`), and customer testimonials.

## Labeled Test Mode (Payments & OTP)

- **Razorpay Checkout**: Runs in labeled test mode with server-side HMAC-SHA256 verification and explicit **Pay Success**, **Simulate Decline**, and **Cancel** outcomes until `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are configured.
- **Mobile OTP Login**: Generates expiring 6-digit hashed OTP codes and shows a labeled preview code when `SMS_PROVIDER_API_KEY` is unset.
