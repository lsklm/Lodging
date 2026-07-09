import { formatDisplayDate } from './booking'

export function formatAdminDate(value) {
  if (typeof value === 'string' && value.includes('T')) {
    return formatDisplayDate(value.slice(0, 10))
  }

  return formatDisplayDate(value)
}

export function formatAdminCreatedDate(value) {
  if (!value) {
    return '-'
  }

  return new Intl.DateTimeFormat('et-EE', {
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone: 'Europe/Tallinn',
    year: 'numeric',
  }).format(new Date(value))
}

export function getAdminGuestUnit(guests) {
  return guests === 1 ? 'inimene' : 'inimest'
}
