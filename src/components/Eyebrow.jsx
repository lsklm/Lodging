import { Text } from '@chakra-ui/react'

export function Eyebrow({ children, color = '#0f766e' }) {
  return (
    <Text
      color={color}
      fontSize="xs"
      fontWeight="800"
      letterSpacing="0.08em"
      textTransform="uppercase"
    >
      {children}
    </Text>
  )
}
