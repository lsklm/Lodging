# TODO

## Booking Flow

- [x] Integrate online payment through Shopify checkout/payment.
- [x] Send customer confirmation email after booking request or payment.
- [ ] Show clear payment states in the frontend: pending, paid, failed.
- [x] Add hold/expiry logic to prevent double-booking during payment.

## Admin

- [x] Edit existing bookings.
- [x] Change booking status from admin.
- [x] Block room dates manually without creating a booking.
- [x] Add or edit bookings directly from the calendar.
- [x] Search and filter bookings by date, client, room, and status.
- [x] Export bookings as CSV.
- [x] Add, change, and delete rooms in admin.
- [x] Manage multiple room photos in admin.

## Pricing & Availability

- [ ] Add seasonal or date-specific prices.
- [ ] Add minimum stay rules.
- [ ] Support different weekday and weekend prices.
- [x] Manage room unavailable periods from admin.

## Content

- [ ] Edit main image, logo, or favicon from admin.
- [ ] Edit navigation and footer text more generally.
- [ ] Decide whether email recipient/settings should remain environment-only or become admin-editable.

## Email

- [ ] Create HTML email templates.
- [ ] Add customer-facing email template.
- [ ] Notify admin when manual bookings are changed or cancelled.

## Security & Operations

- [x] Replace Basic Auth/sessionStorage with stronger admin authentication.
- [ ] Add an audit log for admin actions.
- [ ] Define MariaDB backup and restore process.
- [ ] Add server error logging and monitoring.

## Refactoring

- [x] Extract public booking workflow logic from `App.jsx` into a `useBookingFlow` hook.
- [x] Move shared date, room allocation, guest count, and sauna limit rules into reusable utilities for public and admin booking forms.
- [x] Split `AdminBookings` into smaller components: filter bar, action bar, table, row details, delete modal, and CSV export helper.
- [x] Split `AdminManualBooking` into smaller form sections for dates, rooms, sauna, transport, customer info, and submit handling.
- [x] Replace manual `window.location.pathname` routing with a route map or React Router.
- [x] Continue moving repeated visual values from large admin pages into `src/styles/ui.js`.
- [x] Organize frontend components into public, shared, and admin feature folders.
