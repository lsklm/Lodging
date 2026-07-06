import { Box, Button, Link, Stack } from '@chakra-ui/react'

function HomeIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="20px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="20px"
    >
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 10v10h14V10" />
      <path d="M9 20v-6h6v6" />
    </Box>
  )
}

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

export function AdminMenu({ activePage, isAuthenticated, onLogout }) {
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
      {isAuthenticated && (
        <Button
          bg="#be123c"
          borderRadius="xl"
          color="white"
          size="sm"
          onClick={onLogout}
        >
          Logi välja
        </Button>
      )}
    </Stack>
  )
}
