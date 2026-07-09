import { lazy } from 'react'

export const AdminBookings = lazy(() => (
  import('./components/admin/bookings/AdminBookings').then((module) => ({
    default: module.AdminBookings,
  }))
))

export const AdminContent = lazy(() => (
  import('./components/admin/AdminContent').then((module) => ({
    default: module.AdminContent,
  }))
))

export const AdminManualBooking = lazy(() => (
  import('./components/admin/manual-booking/AdminManualBooking').then((module) => ({
    default: module.AdminManualBooking,
  }))
))

export const AdminRoomBlocks = lazy(() => (
  import('./components/admin/AdminRoomBlocks').then((module) => ({
    default: module.AdminRoomBlocks,
  }))
))

export const AdminRooms = lazy(() => (
  import('./components/admin/AdminRooms').then((module) => ({
    default: module.AdminRooms,
  }))
))

export const AdminServices = lazy(() => (
  import('./components/admin/AdminServices').then((module) => ({
    default: module.AdminServices,
  }))
))
