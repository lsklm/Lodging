import { Box, Button, Flex, Grid, Heading, Stack, Table, Text } from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAdminSave } from '../../hooks/useAdminSave'
import { ui } from '../../styles/ui'
import { formatAdminDate } from '../../utils/adminFormatting'
import { addDays, formatDisplayDate, getTodayDate } from '../../utils/booking'
import { AvailabilityCalendarModal } from '../shared/AvailabilityCalendarModal'
import { AdminAlert } from './shared/AdminAlert'
import { AdminCard } from './shared/AdminCard'
import { AdminField, AdminInput, AdminSelect } from './shared/AdminFields'
import { TrashIcon } from './shared/AdminIcons'
import { AdminLoginCard } from './shared/AdminLoginCard'
import { AdminPageShell } from './shared/AdminPageShell'

function getInitialForm(rooms = []) {
  const startDate = getTodayDate()

  return {
    endDate: addDays(startDate, 1),
    reason: '',
    roomId: rooms[0]?.id ?? '',
    startDate,
  }
}

export function AdminRoomBlocks({ apiBaseUrl }) {
  const [blocks, setBlocks] = useState([])
  const [rooms, setRooms] = useState([])
  const [form, setForm] = useState(getInitialForm)
  const [calendarDateField, setCalendarDateField] = useState(null)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [savedMessage, setSavedMessage] = useState('')
  const [deletingBlockId, setDeletingBlockId] = useState(null)

  const handleBlocksLoaded = useCallback((result) => {
    const nextRooms = result.rooms ?? []

    setBlocks(result.blocks ?? [])
    setRooms(nextRooms)
    setForm((current) => ({
      ...current,
      roomId: current.roomId || nextRooms[0]?.id || '',
    }))
  }, [])

  const clearBlocks = useCallback(() => {
    setBlocks([])
    setRooms([])
    setForm(getInitialForm())
    setSavedMessage('')
  }, [])

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Kinnipanekuid ei õnnestunud laadida.',
    onLoad: handleBlocksLoaded,
    onLogout: clearBlocks,
    path: '/api/admin/room-blocks',
  })
  const { isSaving, saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: 'Kinnipanekut ei õnnestunud salvestada.',
    path: '/api/admin/room-blocks',
  })

  function updateForm(key, value) {
    setSavedMessage('')
    setForm((current) => {
      if (key === 'startDate') {
        return {
          ...current,
          endDate: current.endDate > value ? current.endDate : addDays(value, 1),
          startDate: value,
        }
      }

      return {
        ...current,
        [key]: value,
      }
    })
  }

  function openDateFieldCalendar(field) {
    setCalendarDateField(field)
    setCalendarOpen(true)
  }

  function closeCalendar() {
    setCalendarDateField(null)
    setCalendarOpen(false)
  }

  function selectCalendarDate(date) {
    if (calendarDateField === 'endDate') {
      updateForm('endDate', date > form.startDate ? date : addDays(form.startDate, 1))
      closeCalendar()
      return
    }

    if (calendarDateField === 'startDate') {
      setSavedMessage('')
      setForm((current) => ({
        ...current,
        endDate: current.endDate > date ? current.endDate : addDays(date, 1),
        startDate: date,
      }))
      setCalendarDateField('endDate')
    }
  }

  async function submitBlock(event) {
    event.preventDefault()
    setSavedMessage('')

    await saveAdminData({
      body: {
        ...form,
        reason: form.reason.trim(),
      },
      method: 'POST',
      onSuccess: () => {
        setSavedMessage('Kinnipanek lisatud.')
        setForm(getInitialForm(rooms))
      },
    })
  }

  async function deleteBlock(blockId) {
    setDeletingBlockId(blockId)
    await saveAdminData({
      method: 'DELETE',
      onSuccess: () => {
        setBlocks((current) => current.filter((block) => block.id !== blockId))
        setSavedMessage('Kinnipanek eemaldatud.')
      },
      pathOverride: `/api/admin/room-blocks/${blockId}`,
      reload: false,
    })
    setDeletingBlockId(null)
  }

  if (!admin.isAuthenticated) {
    return (
      <AdminLoginCard
        credentials={admin.credentials}
        error={admin.error}
        isLoading={admin.isLoading}
        onCredentialChange={admin.updateCredential}
        onSubmit={admin.submitLogin}
      />
    )
  }

  return (
    <AdminPageShell
      activePage="blocks"
      subtitle="Märgi toad kindlateks kuupäevadeks broneerimiseks suletuks"
      title="Kinnipanekud"
      onLogout={admin.logout}
    >
      <Stack gap={4}>
        <AdminAlert>{admin.error}</AdminAlert>
        <AdminAlert tone="success">{savedMessage}</AdminAlert>

        <AdminCard>
          <AdminCard.Body>
            <Stack as="form" gap={4} onSubmit={submitBlock}>
              <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
                Lisa kinnipanek
              </Heading>
              <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1.2fr 1fr 1fr 1.5fr auto' }}>
                <AdminField label="Tuba" required>
                  <AdminSelect
                    value={form.roomId}
                    onChange={(event) => updateForm('roomId', event.target.value)}
                  >
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>{room.nameEt}</option>
                    ))}
                  </AdminSelect>
                </AdminField>
                <AdminField label="Algus" required>
                  <AdminInput
                    cursor="pointer"
                    readOnly
                    type="text"
                    value={formatDisplayDate(form.startDate)}
                    onClick={() => openDateFieldCalendar('startDate')}
                  />
                </AdminField>
                <AdminField label="Lõpp" required>
                  <AdminInput
                    cursor="pointer"
                    readOnly
                    type="text"
                    value={formatDisplayDate(form.endDate)}
                    onClick={() => openDateFieldCalendar('endDate')}
                  />
                </AdminField>
                <AdminField label="Põhjus">
                  <AdminInput
                    maxLength={255}
                    value={form.reason}
                    onChange={(event) => updateForm('reason', event.target.value)}
                  />
                </AdminField>
                <Flex align="end">
                  <Button
                    bg={ui.colors.primary}
                    borderRadius={ui.radii.control}
                    color="white"
                    disabled={!form.roomId}
                    loading={isSaving}
                    type="submit"
                  >
                    Lisa
                  </Button>
                </Flex>
              </Grid>
            </Stack>
          </AdminCard.Body>
        </AdminCard>

        <AdminCard overflow="hidden">
          {blocks.length === 0 && (
            <AdminCard.Body>
              <Text color={ui.colors.mutedText}>Kinnipanekuid veel ei ole.</Text>
            </AdminCard.Body>
          )}
          {blocks.length > 0 && (
            <Box overflowX="auto" px={{ base: 3, md: 5 }} py={2}>
              <Table.Root minW="760px" size="sm">
                <Table.Header bg={ui.colors.inputBg}>
                  <Table.Row>
                    <Table.ColumnHeader>Tuba</Table.ColumnHeader>
                    <Table.ColumnHeader>Kuupäevad</Table.ColumnHeader>
                    <Table.ColumnHeader>Põhjus</Table.ColumnHeader>
                    <Table.ColumnHeader textAlign="end">Tegevused</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {blocks.map((block) => (
                    <Table.Row key={block.id}>
                      <Table.Cell fontWeight="800">{block.roomNameEt}</Table.Cell>
                      <Table.Cell whiteSpace="nowrap">
                        {formatAdminDate(block.startDate)} - {formatAdminDate(block.endDate)}
                      </Table.Cell>
                      <Table.Cell>{block.reason || '-'}</Table.Cell>
                      <Table.Cell textAlign="end">
                        <Button
                          aria-label="Eemalda kinnipanek"
                          bg="white"
                          borderColor="#fecdd3"
                          borderRadius={ui.radii.smallControl}
                          color={ui.colors.danger}
                          h="32px"
                          loading={deletingBlockId === block.id}
                          minW="32px"
                          px={0}
                          size="xs"
                          title="Eemalda kinnipanek"
                          variant="outline"
                          onClick={() => deleteBlock(block.id)}
                        >
                          <TrashIcon />
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Box>
          )}
        </AdminCard>
        {calendarOpen && (
          <AvailabilityCalendarModal
            adminMode
            apiBaseUrl={apiBaseUrl}
            booking={{
              checkIn: form.startDate,
              checkOut: form.endDate,
            }}
            copy={{
              calendar: {
                close: 'Sulge',
                free: 'Vaba',
                next: 'Järgmine',
                previous: 'Eelmine',
                title: 'Saadavuse kalender',
              },
            }}
            isSelectingRangeEnd={calendarDateField === 'endDate'}
            language="et"
            rooms={rooms}
            selectedRange={{
              checkIn: form.startDate,
              checkOut: form.endDate,
            }}
            onAdminDateSelect={selectCalendarDate}
            onClose={closeCalendar}
          />
        )}
      </Stack>
    </AdminPageShell>
  )
}
