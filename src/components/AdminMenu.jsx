import { Button, Link, Stack } from '@chakra-ui/react'
import { HomeIcon } from './AdminIcons'

function AdminMenuLink({ active, children, href }) {
  return (
    <Link
      color={active ? '#0f766e' : '#4a6570'}
      fontSize="md"
      fontWeight={active ? '800' : '500'}
      href={href}
    >
      {children}
    </Link>
  )
}

export function AdminMenu({ activePage, onLogout }) {
  return (
    <Stack align="center" direction="row" gap={{ base: 5, md: 8 }} wrap="wrap">
      <Link
        aria-label="Avalehele"
        color="#4a6570"
        display="inline-flex"
        href="/"
      >
        <HomeIcon />
      </Link>
      <AdminMenuLink active={activePage === 'bookings'} href="/admin">
        Broneeringud
      </AdminMenuLink>
      <AdminMenuLink active={activePage === 'rooms'} href="/admin/rooms">
        Toad
      </AdminMenuLink>
      <AdminMenuLink active={activePage === 'services'} href="/admin/services">
        Lisateenused
      </AdminMenuLink>
      <AdminMenuLink active={activePage === 'content'} href="/admin/content">
        Sisu
      </AdminMenuLink>
      <Button
        bg="#be123c"
        borderRadius="xl"
        color="white"
        size="sm"
        onClick={onLogout}
      >
        Logi välja
      </Button>
    </Stack>
  )
}
