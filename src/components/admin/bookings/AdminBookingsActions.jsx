import { Box, Button, Grid } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

export function AdminBookingsActions({ onCalendarOpen }) {
  return (
    <Grid alignItems="center" gap={3} gridTemplateColumns={{ base: '1fr 1fr', sm: 'auto auto 1fr auto' }}>
      <Button
        bg={ui.colors.primary}
        borderRadius={ui.radii.control}
        color="white"
        asChild
        _hover={{
          boxShadow: '0 8px 18px rgba(16, 42, 51, 0.12)',
          filter: 'brightness(0.97)',
          transform: 'translateY(-1px)',
        }}
      >
        <a href="/admin/new-booking">Lisa broneering</a>
      </Button>
      <Button
        bg={ui.colors.primary}
        borderRadius={ui.radii.control}
        color="white"
        asChild
        _hover={{
          boxShadow: '0 8px 18px rgba(16, 42, 51, 0.12)',
          filter: 'brightness(0.97)',
          transform: 'translateY(-1px)',
        }}
      >
        <a href="/admin/blocks">Lisa kinnipanek</a>
      </Button>
      <Box display={{ base: 'none', sm: 'block' }} />
      <Button
        bg={ui.colors.primaryLight}
        border="1px solid #8fcfca"
        borderRadius={ui.radii.control}
        color={ui.colors.primaryText}
        gridColumn={{ base: '1 / -1', sm: 'auto' }}
        justifySelf={{ base: 'stretch', sm: 'end' }}
        onClick={onCalendarOpen}
      >
        Kalender
      </Button>
    </Grid>
  )
}
