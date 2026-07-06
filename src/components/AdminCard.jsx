import { Card } from '@chakra-ui/react'

export function AdminCard({ children, ...props }) {
  return (
    <Card.Root bg="white" borderColor="#dbeeee" borderRadius="2xl" {...props}>
      {children}
    </Card.Root>
  )
}

AdminCard.Body = Card.Body
