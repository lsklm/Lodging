import { Box, Text } from '@chakra-ui/react'

const alertStyles = {
  error: {
    bg: '#fff1f2',
    color: '#9f1239',
  },
  success: {
    bg: '#ecfdf5',
    color: '#047857',
  },
}

export function AdminAlert({ children, tone = 'error' }) {
  if (!children) {
    return null
  }

  const styles = alertStyles[tone] ?? alertStyles.error

  return (
    <Box bg={styles.bg} borderRadius="2xl" color={styles.color} p={3}>
      <Text fontSize="sm">{children}</Text>
    </Box>
  )
}
