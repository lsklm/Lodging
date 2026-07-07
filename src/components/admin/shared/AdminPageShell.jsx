import { Box, Container, Grid, Heading, Stack, Text } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { AdminMenu } from './AdminMenu'

export function AdminPageShell({
  activePage,
  children,
  onLogout,
  subtitle,
  title,
}) {
  return (
    <Box minH="100vh" bg={ui.colors.pageBg} color={ui.colors.text}>
      <Container maxW="1180px" px={{ base: 4, md: 6 }} py={8}>
        <Stack gap={6}>
          <Grid alignItems="center" gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}>
            <Box>
              <Heading color={ui.colors.primaryText}>{title}</Heading>
              <Text color={ui.colors.mutedText}>{subtitle}</Text>
            </Box>
            <AdminMenu activePage={activePage} onLogout={onLogout} />
          </Grid>
          {children}
        </Stack>
      </Container>
    </Box>
  )
}
