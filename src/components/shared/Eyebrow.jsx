import { Text } from '@chakra-ui/react'
import { ui } from '../../styles/ui'

export function Eyebrow({ children, color = ui.colors.primary }) {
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
