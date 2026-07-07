import { AdminBookings } from './components/AdminBookings'
import { AdminContent } from './components/AdminContent'
import { AdminManualBooking } from './components/AdminManualBooking'
import { AdminRoomBlocks } from './components/AdminRoomBlocks'
import { AdminRooms } from './components/AdminRooms'
import { AdminServices } from './components/AdminServices'

const adminRoutes = [
  {
    match: (pathname) => pathname.match(/^\/admin\/bookings\/(\d+)\/edit$/),
    render: ({ apiBaseUrl, match }) => (
      <AdminManualBooking apiBaseUrl={apiBaseUrl} bookingId={Number(match[1])} />
    ),
  },
  {
    match: (pathname) => pathname.startsWith('/admin/new-booking'),
    render: ({ apiBaseUrl }) => <AdminManualBooking apiBaseUrl={apiBaseUrl} />,
  },
  {
    match: (pathname) => pathname.startsWith('/admin/content'),
    render: ({ apiBaseUrl }) => <AdminContent apiBaseUrl={apiBaseUrl} />,
  },
  {
    match: (pathname) => pathname.startsWith('/admin/services'),
    render: ({ apiBaseUrl }) => <AdminServices apiBaseUrl={apiBaseUrl} />,
  },
  {
    match: (pathname) => pathname.startsWith('/admin/blocks'),
    render: ({ apiBaseUrl }) => <AdminRoomBlocks apiBaseUrl={apiBaseUrl} />,
  },
  {
    match: (pathname) => pathname.startsWith('/admin/rooms'),
    render: ({ apiBaseUrl }) => <AdminRooms apiBaseUrl={apiBaseUrl} />,
  },
  {
    match: (pathname) => pathname.startsWith('/admin'),
    render: ({ apiBaseUrl }) => <AdminBookings apiBaseUrl={apiBaseUrl} />,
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
