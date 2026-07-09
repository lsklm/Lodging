import { Flex, Grid, Heading, Stack } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { formatDisplayDate } from '../../../utils/booking'
import { AdminCard } from '../shared/AdminCard'
import { AdminField, AdminInput, AdminSelect } from '../shared/AdminFields'
import { MobileNumberStepper } from '../../shared/MobileNumberStepper'

export function AdminBookingBasicsSection({
  form,
  maxGuestCapacity,
  selectedRoomCapacity,
  totalGuests,
  onDateFieldOpen,
  onFormChange,
  onTotalGuestsChange,
}) {
  return (
    <AdminCard>
      <AdminCard.Body>
        <Stack gap={5}>
          <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
            Põhiandmed
          </Heading>
          <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(5, 1fr)' }}>
            <AdminField label="Saabumine" required>
              <AdminInput
                cursor="pointer"
                readOnly
                type="text"
                value={formatDisplayDate(form.checkIn)}
                onClick={() => onDateFieldOpen('checkIn')}
              />
            </AdminField>
            <AdminField label="Lahkumine" required>
              <AdminInput
                cursor="pointer"
                readOnly
                type="text"
                value={formatDisplayDate(form.checkOut)}
                onClick={() => onDateFieldOpen('checkOut')}
              />
            </AdminField>
            <AdminField label="Külalisi kokku">
              <Flex align="center" gap={2}>
                <AdminInput
                  max={maxGuestCapacity || selectedRoomCapacity || 1}
                  min={Math.max(form.roomIds.length, 1)}
                  type="number"
                  value={totalGuests}
                  onChange={(event) => onTotalGuestsChange(event.target.value)}
                />
                <MobileNumberStepper
                  max={maxGuestCapacity || selectedRoomCapacity || 1}
                  min={Math.max(form.roomIds.length, 1)}
                  value={totalGuests}
                  onChange={onTotalGuestsChange}
                />
              </Flex>
            </AdminField>
            <AdminField label="Olek">
              <AdminSelect value={form.status} onChange={(event) => onFormChange('status', event.target.value)}>
                <option value="confirmed">Kinnitatud</option>
                <option value="pending">Ootel</option>
                <option value="cancelled">Tühistatud</option>
                <option value="expired">Aegunud</option>
              </AdminSelect>
            </AdminField>
            <AdminField label="Makse staatus">
              <AdminSelect
                value={form.paymentStatus}
                onChange={(event) => onFormChange('paymentStatus', event.target.value)}
              >
                <option value="none">Makset pole</option>
                <option value="pending">Makse pooleli</option>
                <option value="paid">Makstud</option>
                <option value="failed">Makse ebaõnnestus</option>
                <option value="refunded">Tagastatud</option>
              </AdminSelect>
            </AdminField>
          </Grid>
        </Stack>
      </AdminCard.Body>
    </AdminCard>
  )
}
