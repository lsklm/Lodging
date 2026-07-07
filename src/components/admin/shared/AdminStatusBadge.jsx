import { Badge } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

const statusStyles = {
  cancelled: {
    bg: '#fee2e2',
    color: '#991b1b',
    label: 'Tühistatud',
  },
  confirmed: {
    bg: '#dcfce7',
    color: '#166534',
    label: 'Kinnitatud',
  },
  expired: {
    bg: '#e5e7eb',
    color: '#374151',
    label: 'Aegunud',
  },
  paid: {
    bg: ui.colors.primary,
    color: 'white',
    label: 'Makstud',
  },
  payment_pending: {
    bg: '#dbeafe',
    color: '#1e40af',
    label: 'Makse ootel',
  },
  pending: {
    bg: '#fef3c7',
    color: '#92400e',
    label: 'Ootel',
  },
}

export function AdminStatusBadge({ status }) {
  const statusStyle = statusStyles[status] ?? {
    bg: '#e5e7eb',
    color: '#374151',
    label: status,
  }

  return (
    <Badge
      bg={statusStyle.bg}
      borderRadius={ui.radii.pill}
      color={statusStyle.color}
      px={2}
      py={0.5}
      variant="solid"
      whiteSpace="nowrap"
    >
      {statusStyle.label}
    </Badge>
  )
}
