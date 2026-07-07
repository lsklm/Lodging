import { Box, Button, Heading, Stack, Text } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { AdminCard } from '../shared/AdminCard'

export function AdminDeleteBookingModal({
  booking,
  deletingBookingId,
  onClose,
  onDelete,
}) {
  if (!booking) {
    return null
  }

  return (
    <Box
      alignItems="center"
      bg="rgba(16, 42, 51, 0.35)"
      display="flex"
      inset={0}
      justifyContent="center"
      p={4}
      position="fixed"
      role="presentation"
      zIndex={20}
      onClick={onClose}
    >
      <AdminCard
        aria-modal="true"
        borderColor="#fecdd3"
        maxW="420px"
        role="dialog"
        w="100%"
        onClick={(event) => event.stopPropagation()}
      >
        <AdminCard.Body>
          <Stack gap={4}>
            <Stack gap={1}>
              <Heading color={ui.colors.primaryText} fontSize="xl">
                Kustuta broneering?
              </Heading>
              <Text color={ui.colors.mutedText}>
                Broneering #{booking.id} kustutatakse jäädavalt.
              </Text>
            </Stack>
            <Stack direction={{ base: 'column', sm: 'row' }} gap={3} justify="flex-end">
              <Button
                borderRadius={ui.radii.smallControl}
                variant="outline"
                onClick={onClose}
              >
                Tühista
              </Button>
              <Button
                bg={ui.colors.danger}
                borderRadius={ui.radii.smallControl}
                color="white"
                loading={deletingBookingId === booking.id}
                onClick={() => onDelete(booking.id)}
              >
                Kustuta
              </Button>
            </Stack>
          </Stack>
        </AdminCard.Body>
      </AdminCard>
    </Box>
  )
}
