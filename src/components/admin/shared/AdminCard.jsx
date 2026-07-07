import { Card } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

export function AdminCard({ children, ...props }) {
  return (
    <Card.Root bg="white" borderColor={ui.colors.border} borderRadius={ui.radii.card} {...props}>
      {children}
    </Card.Root>
  )
}

AdminCard.Body = Card.Body
