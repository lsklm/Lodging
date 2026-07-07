import { Box, Button, Container, Stack } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { AdminAlert } from './AdminAlert'
import { AdminCard } from './AdminCard'
import { AdminField, AdminInput } from './AdminFields'

export function AdminLoginCard({
  credentials,
  error,
  isLoading,
  onCredentialChange,
  onSubmit,
}) {
  return (
    <Box minH="100vh" bg={ui.colors.pageBg} color={ui.colors.text}>
      <Container maxW="420px" px={{ base: 4, md: 6 }} py={8}>
        <AdminCard>
          <AdminCard.Body>
            <Stack as="form" gap={4} onSubmit={onSubmit}>
              <AdminField label="Kasutajanimi" required>
                <AdminInput
                  value={credentials.user}
                  onChange={(event) => onCredentialChange('user', event.target.value)}
                />
              </AdminField>
              <AdminField label="Parool" required>
                <AdminInput
                  type="password"
                  value={credentials.password}
                  onChange={(event) => onCredentialChange('password', event.target.value)}
                />
              </AdminField>
              <AdminAlert>{error}</AdminAlert>
              <Button
                bg={ui.colors.primary}
                borderRadius={ui.radii.control}
                color="white"
                loading={isLoading}
                type="submit"
              >
                Logi sisse
              </Button>
            </Stack>
          </AdminCard.Body>
        </AdminCard>
      </Container>
    </Box>
  )
}
