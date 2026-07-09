import { Box, Button, Grid, Stack } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { formatDisplayDate } from '../../../utils/booking'
import { AdminCard } from '../shared/AdminCard'
import { AdminField, AdminInput, AdminSelect } from '../shared/AdminFields'
import { adminBookingStatusOptions } from './adminBookingsHelpers'

export function AdminBookingsFilters({
  filters,
  isExporting,
  rooms,
  onApply,
  onClear,
  onDateFieldOpen,
  onExport,
  onFilterChange,
}) {
  return (
    <AdminCard>
      <AdminCard.Body>
        <Stack as="form" gap={4} onSubmit={onApply}>
          <Grid gap={4} gridTemplateColumns={{ base: 'repeat(2, minmax(0, 1fr))', md: '1.4fr repeat(4, 1fr)' }}>
            <AdminField gridColumn={{ base: '1 / -1', md: 'auto' }} label="Otsi">
              <AdminInput
                placeholder="Klient, e-post, telefon või #"
                value={filters.search}
                onChange={(event) => onFilterChange('search', event.target.value)}
              />
            </AdminField>
            <AdminField label="Olek">
              <AdminSelect value={filters.status} onChange={(event) => onFilterChange('status', event.target.value)}>
                {adminBookingStatusOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </AdminSelect>
            </AdminField>
            <AdminField label="Tuba">
              <AdminSelect value={filters.roomId} onChange={(event) => onFilterChange('roomId', event.target.value)}>
                <option value="">Kõik toad</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>{room.nameEt}</option>
                ))}
              </AdminSelect>
            </AdminField>
            <AdminField label="Alates">
              <AdminInput
                cursor="pointer"
                placeholder="pp.kk.aaaa"
                readOnly
                type="text"
                value={formatDisplayDate(filters.dateFrom)}
                onClick={() => onDateFieldOpen('dateFrom')}
              />
            </AdminField>
            <AdminField label="Kuni">
              <AdminInput
                cursor="pointer"
                placeholder="pp.kk.aaaa"
                readOnly
                type="text"
                value={formatDisplayDate(filters.dateTo)}
                onClick={() => onDateFieldOpen('dateTo')}
              />
            </AdminField>
          </Grid>
          <Grid gap={3} gridTemplateColumns={{ base: '1fr', sm: 'auto auto 1fr auto' }}>
            <Button bg={ui.colors.primary} borderRadius={ui.radii.control} color="white" type="submit">
              Filtreeri
            </Button>
            <Button borderRadius={ui.radii.control} variant="outline" onClick={onClear}>
              Tühjenda filtrid
            </Button>
            <Box display={{ base: 'none', sm: 'block' }} />
            <Button
              bg={ui.colors.primaryLight}
              border="1px solid #8fcfca"
              borderRadius={ui.radii.control}
              color={ui.colors.primaryText}
              justifySelf={{ base: 'stretch', sm: 'end' }}
              loading={isExporting}
              onClick={onExport}
            >
              Ekspordi CSV
            </Button>
          </Grid>
        </Stack>
      </AdminCard.Body>
    </AdminCard>
  )
}
