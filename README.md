# Clothing Store Backend

Backend API for a single-vendor men's clothing ecommerce store in
Bangladesh. The initial catalogue focuses on shirts and pants, with room
to add more categories later.

## Project status

**Current stage:** Authentication plus admin catalogue, variant inventory,
product offers, image uploads, public product/category APIs, database-backed guest/customer carts,
and COD orders with manual admin creation and stock/history tracking.

## Technology stack

-   Node.js
-   TypeScript
-   Express
-   `tsx` for development
-   PostgreSQL with Prisma ORM 7
-   Better Auth with email OTP verification
-   Nodemailer SMTP delivery for verification email
-   Zod request validation
-   Local disk storage in development and Bunny CDN in production

## Getting started

### Prerequisites

Install a current Node.js LTS release and npm.

### 1. Clone the repository

``` bash
git clone <your-repository-url>
cd clothing-store-backend
```

### 2. Install dependencies

``` bash
npm install
```

### 3. Configure environment variables

Create `.env` based on `.env.example`.

``` env
NODE_ENV=development
PORT=5000
DATABASE_URL="your_postgresql_connection_string"
BETTER_AUTH_SECRET="a-long-random-secret"
BETTER_AUTH_URL="http://localhost:5000"
FRONTEND_URL="http://localhost:3000"
SMTP_HOST="smtp.example.com"
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER="your_smtp_username"
SMTP_PASS="your_smtp_password"
SMTP_FROM="Clothing Store <no-reply@example.com>"

STORAGE_DRIVER=local
UPLOAD_DIR=uploads
UPLOAD_PUBLIC_BASE_URL="http://localhost:5000/uploads"
MAX_IMAGE_SIZE_MB=5
MAX_IMAGES_PER_PRODUCT=8

# Required when STORAGE_DRIVER=bunny, and automatically in production.
BUNNY_CDN_ACCESS_KEY=""
BUNNY_CDN_STORAGE_ZONE=""
BUNNY_CDN_PULL_URL=""
BUNNY_STORAGE_ENDPOINT="https://storage.bunnycdn.com"
```

Never commit `.env` or real secrets.
`SMTP_FROM` is the sender address; the older `EMAIL_FROM` name is also accepted.
Configure a real SMTP provider before accepting registrations. Email
verification remains mandatory if SMTP is unavailable; signup will fail
instead of reporting that an email was sent.
For PostgreSQL URLs that currently use `sslmode=require`, use
`sslmode=verify-full` to keep the current strict certificate and hostname
verification behavior explicit and avoid the `pg-connection-string` warning.
If the URL already has query parameters, append it with `&` instead of `?`.

Development uploads are written under `UPLOAD_DIR` and served from `/uploads`.
Production startup rejects local storage: set `STORAGE_DRIVER=bunny` and provide
all three Bunny values. Bunny keys are secrets and must never be committed.

### 4. Create the first admin

Register normally, then promote the account with:

``` bash
ADMIN_EMAIL="admin@example.com" \
ADMIN_PASSWORD="a-strong-password" \
npm run admin:bootstrap
```

On PowerShell, set `$env:ADMIN_EMAIL`, `$env:ADMIN_PASSWORD`, and optionally
`$env:ADMIN_NAME` / `$env:ADMIN_PHONE` in the current shell before running the
command. The script creates or updates a verified admin credential account.

### 5. Run the development server

``` bash
npm run dev
```

### 6. Check the code

``` bash
npm run typecheck
npm test
npm run build
```

Unit tests do not touch the database. To run the catalogue database flow test
against `DATABASE_URL`, set `RUN_DB_TESTS=true`; it creates and removes its own
test records.