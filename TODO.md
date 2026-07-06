# TODO

## Booking Flow

- [ ] Integrate online payment, likely through Shopify checkout/payment.
- [ ] Send customer confirmation email after booking request or payment.
- [ ] Show clear payment states in the frontend: pending, paid, failed.
- [x] Add hold/expiry logic to prevent double-booking during payment.

## Admin

- [x] Edit existing bookings.
- [x] Change booking status from admin.
- [x] Block room dates manually without creating a booking.
- [x] Add or edit bookings directly from the calendar.
- [ ] Search and filter bookings by date, client, room, and status.
- [ ] Export bookings as CSV.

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

- [ ] Replace Basic Auth/sessionStorage with stronger admin authentication.
- [ ] Add an audit log for admin actions.
- [ ] Define MariaDB backup and restore process.
- [ ] Add server error logging and monitoring.
