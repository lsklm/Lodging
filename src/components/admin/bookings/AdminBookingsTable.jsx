import { Box, Button, Stack, Table, Text } from '@chakra-ui/react'
import { Fragment } from 'react'
import {
  formatAdminCreatedDate,
  formatAdminDate,
} from '../../../utils/adminFormatting'
import { ui } from '../../../styles/ui'
import { AdminCard } from '../shared/AdminCard'
import { AdminBookingDetails } from './AdminBookingDetails'
import { adminBookingsCopy } from './adminBookingsHelpers'
import { EditIcon, EyeIcon, TrashIcon } from '../shared/AdminIcons'
import { AdminPaymentStatusBadge, AdminStatusBadge } from '../shared/AdminStatusBadge'

const copy = adminBookingsCopy

function shouldShowPaymentBadge(booking) {
  if (!booking.paymentStatus || booking.paymentStatus === 'none') {
    return false
  }

  return true
}

export function AdminBookingsTable({
  bookings,
  deletingBookingId,
  expandedBookingIds,
  onDeleteClick,
  onToggleDetails,
  onToggleDetailsKeyDown,
}) {
  return (
    <AdminCard overflow="hidden">
      {bookings.length === 0 && (
        <AdminCard.Body>
          <Text color={ui.colors.mutedText}>Broneeringuid veel ei ole.</Text>
        </AdminCard.Body>
      )}
      {bookings.length > 0 && (
        <Box overflowX="auto" px={{ base: 3, md: 5 }} py={2}>
          <Table.Root minW="980px" size="sm">
            <Table.Header bg={ui.colors.inputBg}>
              <Table.Row>
                <Table.ColumnHeader>Broneering</Table.ColumnHeader>
                <Table.ColumnHeader>Klient</Table.ColumnHeader>
                <Table.ColumnHeader>Kuupäevad</Table.ColumnHeader>
                <Table.ColumnHeader>Külalised</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">Kokku</Table.ColumnHeader>
                <Table.ColumnHeader>Loodud</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">Tegevused</Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {bookings.map((booking) => {
                const isExpanded = expandedBookingIds.includes(booking.id)

                return (
                  <Fragment key={booking.id}>
                    <Table.Row
                      aria-expanded={isExpanded}
                      bg={isExpanded ? '#f0faf9' : 'transparent'}
                      cursor="pointer"
                      role="button"
                      tabIndex={0}
                      transition="background-color 0.15s ease"
                      _hover={{ bg: '#e6f5f3' }}
                      onClick={() => onToggleDetails(booking.id)}
                      onKeyDown={(event) => onToggleDetailsKeyDown(event, booking.id)}
                    >
                      <Table.Cell verticalAlign="middle">
                        <Stack align="center" direction="row" gap={2} whiteSpace="nowrap">
                          <Text fontWeight="900">#{booking.id}</Text>
                          <AdminStatusBadge status={booking.status} />
                          {shouldShowPaymentBadge(booking) && (
                            <AdminPaymentStatusBadge paymentStatus={booking.paymentStatus} />
                          )}
                        </Stack>
                      </Table.Cell>
                      <Table.Cell maxW="220px" verticalAlign="middle">
                        <Text fontWeight="700">{booking.customerName}</Text>
                      </Table.Cell>
                      <Table.Cell verticalAlign="middle" whiteSpace="nowrap">
                        {formatAdminDate(booking.checkIn)} {copy.summary.dateRangeConnector}{' '}
                        {formatAdminDate(booking.checkOut)}
                      </Table.Cell>
                      <Table.Cell verticalAlign="middle">{booking.guests}</Table.Cell>
                      <Table.Cell textAlign="end" verticalAlign="middle" whiteSpace="nowrap">
                        <Text fontWeight="900">
                          {booking.totalPrice} {booking.currency}
                        </Text>
                      </Table.Cell>
                      <Table.Cell verticalAlign="middle" whiteSpace="nowrap">
                        {formatAdminCreatedDate(booking.createdAt)}
                      </Table.Cell>
                      <Table.Cell textAlign="end" verticalAlign="middle">
                        <Stack direction="row" gap={2} justify="flex-end">
                          <Button
                            aria-label="Muuda broneeringut"
                            bg="white"
                            borderColor={ui.colors.border}
                            borderRadius={ui.radii.smallControl}
                            color={ui.colors.primaryText}
                            h="32px"
                            minW="32px"
                            px={0}
                            size="xs"
                            title="Muuda broneeringut"
                            variant="outline"
                            asChild
                            _hover={{
                              boxShadow: '0 8px 18px rgba(16, 42, 51, 0.12)',
                              filter: 'brightness(0.97)',
                              transform: 'translateY(-1px)',
                            }}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <a href={`/admin/bookings/${booking.id}/edit`}>
                              <EditIcon />
                            </a>
                          </Button>
                          <Button
                            aria-label={isExpanded ? 'Peida detailid' : 'Vaata detaile'}
                            bg={isExpanded ? ui.colors.primaryLight : 'white'}
                            borderColor={isExpanded ? '#8fcfca' : ui.colors.border}
                            borderRadius={ui.radii.smallControl}
                            color={ui.colors.primaryText}
                            h="32px"
                            minW="32px"
                            px={0}
                            size="xs"
                            title={isExpanded ? 'Peida detailid' : 'Vaata detaile'}
                            variant="outline"
                            onClick={(event) => {
                              event.stopPropagation()
                              onToggleDetails(booking.id)
                            }}
                          >
                            <EyeIcon />
                          </Button>
                          <Button
                            aria-label="Kustuta broneering"
                            bg="white"
                            borderColor="#fecdd3"
                            borderRadius={ui.radii.smallControl}
                            color={ui.colors.danger}
                            h="32px"
                            loading={deletingBookingId === booking.id}
                            minW="32px"
                            px={0}
                            size="xs"
                            title="Kustuta broneering"
                            variant="outline"
                            onClick={(event) => {
                              event.stopPropagation()
                              onDeleteClick(booking)
                            }}
                          >
                            <TrashIcon />
                          </Button>
                        </Stack>
                      </Table.Cell>
                    </Table.Row>
                    {isExpanded && (
                      <Table.Row>
                        <Table.Cell bg={ui.colors.inputBg} colSpan={7} p={0}>
                          <AdminBookingDetails booking={booking} />
                        </Table.Cell>
                      </Table.Row>
                    )}
                  </Fragment>
                )
              })}
            </Table.Body>
          </Table.Root>
        </Box>
      )}
    </AdminCard>
  )
}
