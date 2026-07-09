# Keri Magama Lodging

Booking application for **Keri Magama külalistemaja**. The project includes a public lodging booking flow, an Estonian/English UI, admin pages for managing bookings and room/service details, MariaDB persistence, email notifications, and Shopify checkout integration.

## Tech Stack

- React 19, Vite, Chakra UI
- Express 5 API server
- MariaDB via `mysql2`
- Nodemailer for email
- Shopify Admin API and webhooks for payment flow

## Project Structure

```text
src/                              React frontend
src/appRoutes.jsx                 Frontend route map
src/components/public/            Public booking page components
src/components/shared/            Shared UI components
src/components/admin/             Admin feature pages
src/components/admin/shared/      Shared admin UI components
src/components/admin/bookings/    Admin booking list components
src/components/admin/manual-booking/
                                  Admin add/edit booking form sections
src/hooks/                        Shared booking and admin data hooks
src/utils/                        Date, formatting, auth, and booking helpers
src/styles/                       Shared UI style constants
src/assets/                       Local room and hero images
server/                           Express API and backend logic
server/index.js                   API server setup, middleware, health, and route mounting
server/routes/                    Route modules for public config/availability, bookings, admin rooms/settings, and Shopify
server/auth.js                    Admin authentication/session helpers
server/bookings.js                Shared booking creation and hold-expiry logic
server/roomImages.js              Room image upload/delete helpers
server/siteContent.js             Site content mapping and validation
server/pricing.js                 Booking validation, pricing, availability helpers
server/mail.js                    Email notification templates
server/schema.sql                 Base database schema
server/migrations/                Incremental SQL migrations
uploads/rooms/                    Runtime room photo uploads
public/                           Static public assets
dist/                             Production build output
```

## Setup

Install dependencies:

```bash
npm install
```

Create `server/.env` from `server/.env.example` and fill in the database, SMTP, admin, and Shopify values.

Important environment variables:

```text
DB_HOST=
DB_NAME=
DB_USER=
DB_PASSWORD=
ADMIN_USER=
ADMIN_PASSWORD=
ADMIN_SESSION_SECRET=
SMTP_HOST=
SMTP_USER=
SMTP_PASSWORD=
SHOPIFY_SHOP=
SHOPIFY_CLIENT_ID=
SHOPIFY_CLIENT_SECRET=
SHOPIFY_ADMIN_ACCESS_TOKEN=
SHOPIFY_WEBHOOK_SECRET=
```

For local frontend development against the production API, set the frontend API base URL as configured in the app environment or Vite setup.

## Development

Run the frontend:

```bash
npm run dev
```

Run the backend:

```bash
npm run server:dev
```

Check the API:

```bash
curl http://localhost:3000/api/health
```

Build the frontend:

```bash
npm run build
```

Lint:

```bash
npm run lint
```

Start the production server:

```bash
npm run server:start
```

## Database

Create the initial schema with:

```bash
mysql -h DB_HOST -u DB_USER -p DB_NAME < server/schema.sql
```

Apply migrations in filename order from `server/migrations/`. Keep migrations committed and do not edit old migration files after they have been applied to production.

### Backup and Restore

Create a production backup before migrations or larger admin/backend changes:

```bash
mkdir -p backups
mysqldump -h DB_HOST -u DB_USER -p --single-transaction --routines --triggers DB_NAME > backups/keri-hotel-$(date +%Y-%m-%d-%H%M).sql
```

Using the current Zone database values, the command shape is:

```bash
mysqldump -h d17256.mysql.zonevs.eu -u d17256_siim -p --single-transaction --routines --triggers d17256_hotel > backups/keri-hotel-$(date +%Y-%m-%d-%H%M).sql
```

Restore a dump into a local or staging database only after confirming the target database:

```bash
mysql -h DB_HOST -u DB_USER -p DB_NAME < backups/keri-hotel-YYYY-MM-DD-HHMM.sql
```

Database dumps can contain customer data. Keep `backups/` out of git, store dumps securely, and delete old local copies when they are no longer needed.

## Admin

Admin pages live under `/admin`. Authentication uses:

1. `POST /api/admin/login` with `ADMIN_USER` and `ADMIN_PASSWORD`.
2. A short-lived bearer token stored in `sessionStorage`.
3. `ADMIN_SESSION_SECRET` for token signing.

Admin features include booking listing, manual bookings, editing bookings, room blocks, room details and photo galleries, service options, site content, calendar view, and CSV export.

## Shopify Payments

Public bookings create a payment-pending booking and a Shopify draft order. The customer is redirected to Shopify checkout. The paid order webhook confirms the booking and sends the confirmation email.

Required webhook:

```text
ORDERS_PAID -> https://hotel.keri.ee/api/shopify/webhooks/orders-paid
```

## Deployment

Build locally:

```bash
npm run build
```

Use the deploy scripts for normal uploads:

```bash
npm run deploy
```

Frontend-only and backend-only deploys are also available:

```bash
npm run deploy:frontend
npm run deploy:server
```

After the server split, backend deployments must include both top-level `server/*.js` files and `server/routes/`. The scripts handle that.

Equivalent manual upload to Zone:

```bash
scp -r server/*.js server/routes virt17836@217.146.69.13:/data05/virt17836/domeenid/www.keri.ee/hotel/server/
scp -r dist/* virt17836@217.146.69.13:/data05/virt17836/domeenid/www.keri.ee/hotel/
```

On Zone, run the backend with PM2 and proxy the subdomain to the configured Node port.

Room photos are uploaded at runtime to `uploads/rooms/`. Keep this directory writable by the Node process and do not overwrite it when deploying new builds.

Restart the API after backend changes:

```bash
pm2 restart hotel-api
```

Check production health:

```bash
curl https://hotel.keri.ee/api/health
curl https://hotel.keri.ee/api/version
curl https://hotel.keri.ee/api/config
```

Run production smoke checks:

```bash
npm run smoke:prod
```

To include admin login and booking-list checks, pass credentials through environment variables:

```bash
SMOKE_ADMIN_USER=admin SMOKE_ADMIN_PASSWORD=... npm run smoke:prod
```

## Operational Notes

- Do not commit real `.env` files or secrets.
- Keep `dist/` out of commits unless intentionally deploying static output from Git.
- Before deploying code changes, run `npm run lint`, `npm run build`, and `node --check` for changed server modules.
- `/api/version` reports the package name/version and optional `APP_ENV`, `DEPLOY_VERSION`, and `DEPLOYED_AT` environment values.
- Backend logs are JSON lines written to stdout/stderr for PM2. They include operational metadata and request IDs but should not include customer contact details. Responses include an `X-Request-ID` header; pass the same header in a request to reuse a known ID.
- Back up MariaDB before applying schema changes in production.
