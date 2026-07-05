# Keri Magama Guesthouse Booking Frontend

Vite + React + Chakra UI frontend for a small lodging booking app with three rooms and a sauna add-on.

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually:

```text
http://127.0.0.1:5173/
```

## Current Scope

- Booking date and guest controls
- Three mock room options
- Sauna add-on choices
- Booking estimate summary
- Mock room availability logic
- Chakra UI layout and form components
- Placeholder checkout button for the future Shopify flow

## Next Steps

- Add a backend API for real availability
- Store rooms, bookings, holds, and sauna sessions in MariaDB
- Create a booking hold before checkout
- Redirect confirmed holds to Shopify checkout
- Confirm bookings from Shopify webhooks
