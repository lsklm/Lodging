import { Grid, Heading, Stack } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { AdminCard } from '../shared/AdminCard'
import { AdminField, AdminInput, AdminTextarea } from '../shared/AdminFields'

export function AdminBookingContactSection({ customer, onCustomerChange }) {
  return (
    <AdminCard>
      <AdminCard.Body>
        <Stack gap={5}>
          <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
            Kontakt
          </Heading>
          <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }}>
            <AdminField label="Nimi">
              <AdminInput value={customer.name} onChange={(event) => onCustomerChange('name', event.target.value)} />
            </AdminField>
            <AdminField label="E-post">
              <AdminInput type="email" value={customer.email} onChange={(event) => onCustomerChange('email', event.target.value)} />
            </AdminField>
            <AdminField label="Telefon">
              <AdminInput value={customer.phone} onChange={(event) => onCustomerChange('phone', event.target.value)} />
            </AdminField>
          </Grid>
          <AdminField label="Märkus">
            <AdminTextarea rows={3} value={customer.message} onChange={(event) => onCustomerChange('message', event.target.value)} />
          </AdminField>
        </Stack>
      </AdminCard.Body>
    </AdminCard>
  )
}
