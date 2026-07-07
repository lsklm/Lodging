import { Box, Button, Grid } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

export function AdminBookingsActions({ onCalendarOpen }) {
  return (
    <Grid alignItems="center" gap={3} gridTemplateColumns={{ base: '1fr', sm: 'auto auto 1fr auto' }}>
      <Button
        bg={ui.colors.primary}
        borderRadius={ui.radii.control}
        color="white"
        asChild
      >
        <a href="/admin/new-booking">Lisa broneering</a>
      </Button>
      <Button
        bg={ui.colors.primary}
        borderRadius={ui.radii.control}
        color="white"
        asChild
      >
        <a href="/admin/blocks">Lisa kinnipanek</a>
      </Button>
      <Box display={{ base: 'none', sm: 'block' }} />
      <Button
        bg={ui.colors.primaryLight}
        border="1px solid #8fcfca"
        borderRadius={ui.radii.control}
        color={ui.colors.primaryText}
        justifySelf={{ base: 'stretch', sm: 'end' }}
        onClick={onCalendarOpen}
      >
        Saadavuse kalender
      </Button>
    </Grid>
  )
}
