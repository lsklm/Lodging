import { Suspense } from 'react'
import {
  AdminBookings,
  AdminContent,
  AdminManualBooking,
  AdminRoomBlocks,
  AdminRooms,
  AdminServices,
} from './adminRouteComponents'

function renderAdminPage(page) {
  return (
    <Suspense fallback={<div />}>
      {page}
    </Suspense>
  )
}

const adminRoutes = [
  {
    match: (pathname) => pathname.match(/^\/admin\/bookings\/(\d+)\/edit$/),
    render: ({ apiBaseUrl, match }) => renderAdminPage(
      <AdminManualBooking apiBaseUrl={apiBaseUrl} bookingId={Number(match[1])} />
    ),
  },
  {
    match: (pathname) => pathname.startsWith('/admin/new-booking'),
    render: ({ apiBaseUrl }) => renderAdminPage(<AdminManualBooking apiBaseUrl={apiBaseUrl} />),
  },
  {
    match: (pathname) => pathname.startsWith('/admin/content'),
    render: ({ apiBaseUrl }) => renderAdminPage(<AdminContent apiBaseUrl={apiBaseUrl} />),
  },
  {
    match: (pathname) => pathname.startsWith('/admin/services'),
    render: ({ apiBaseUrl }) => renderAdminPage(<AdminServices apiBaseUrl={apiBaseUrl} />),
  },
  {
    match: (pathname) => pathname.startsWith('/admin/blocks'),
    render: ({ apiBaseUrl }) => renderAdminPage(<AdminRoomBlocks apiBaseUrl={apiBaseUrl} />),
  },
  {
    match: (pathname) => pathname.startsWith('/admin/rooms'),
    render: ({ apiBaseUrl }) => renderAdminPage(<AdminRooms apiBaseUrl={apiBaseUrl} />),
  },
  {
    match: (pathname) => pathname.startsWith('/admin'),
    render: ({ apiBaseUrl }) => renderAdminPage(<AdminBookings apiBaseUrl={apiBaseUrl} />),
  },
]

export function getAdminRoute(pathname) {
  for (const route of adminRoutes) {
    const match = route.match(pathname)

    if (match) {
      return {
        match,
        render: route.render,
      }
    }
  }

  return null
}
