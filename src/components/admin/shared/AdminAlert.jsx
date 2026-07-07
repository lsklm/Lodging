import { Box, Text } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

const alertStyles = {
  error: {
    bg: ui.colors.dangerBg,
    color: ui.colors.dangerText,
  },
  success: {
    bg: ui.colors.successBg,
    color: ui.colors.successText,
  },
}

export function AdminAlert({ children, tone = 'error' }) {
  if (!children) {
    return null
  }

  const styles = alertStyles[tone] ?? alertStyles.error

  return (
    <Box bg={styles.bg} borderRadius={ui.radii.card} color={styles.color} p={3}>
      <Text fontSize="sm">{children}</Text>
    </Box>
  )
}
