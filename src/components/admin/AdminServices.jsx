import { Button, Grid, Heading, Stack } from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAdminSave } from '../../hooks/useAdminSave'
import { ui } from '../../styles/ui'
import { AdminAlert } from './shared/AdminAlert'
import { AdminCard } from './shared/AdminCard'
import { AdminField, AdminInput, AdminTextarea } from './shared/AdminFields'
import { AdminLoginCard } from './shared/AdminLoginCard'
import { AdminPageShell } from './shared/AdminPageShell'
import { AdminSwitch } from './shared/AdminSwitch'

function normalizeOption(option, priceKey) {
  return {
    ...option,
    active: Boolean(option.active),
    descriptionEn: option.descriptionEn ?? '',
    descriptionEt: option.descriptionEt ?? '',
    [priceKey]: String(option[priceKey] ?? 0),
    sortOrder: String(option.sortOrder ?? 0),
  }
}

function isServiceActive(options) {
  return options.some((option) => option.id !== 'none' && option.active)
}

export function AdminServices({ apiBaseUrl }) {
  const [saunaOptions, setSaunaOptions] = useState([])
  const [transportOptions, setTransportOptions] = useState([])
  const [savedMessage, setSavedMessage] = useState('')

  const handleServicesLoaded = useCallback((result) => {
    setSaunaOptions((result.saunaOptions ?? []).map((option) => normalizeOption(option, 'price')))
    setTransportOptions(
      (result.transportOptions ?? []).map((option) => normalizeOption(option, 'pricePerPerson')),
    )
  }, [])

  const clearServices = useCallback(() => {
    setSaunaOptions([])
    setTransportOptions([])
    setSavedMessage('')
  }, [])

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Lisateenuseid ei õnnestunud laadida.',
    onLoad: handleServicesLoaded,
    onLogout: clearServices,
    path: '/api/admin/services',
  })
  const { isSaving, saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: 'Lisateenuseid ei õnnestunud salvestada.',
    path: '/api/admin/services',
  })

  function updateSaunaOption(optionId, key, value) {
    setSavedMessage('')
    setSaunaOptions((current) => current.map((option) => (
      option.id === optionId ? { ...option, [key]: value } : option
    )))
  }

  function updateTransportOption(optionId, key, value) {
    setSavedMessage('')
    setTransportOptions((current) => current.map((option) => (
      option.id === optionId ? { ...option, [key]: value } : option
    )))
  }

  function updateSaunaActive(active) {
    setSavedMessage('')
    const nextSaunaOptions = saunaOptions.map((option) => ({
      ...option,
      active: option.id === 'none' ? true : active,
    }))

    setSaunaOptions(nextSaunaOptions)
    saveServices(nextSaunaOptions, transportOptions, 'Teenuse olek salvestatud.')
  }

  function updateTransportActive(active) {
    setSavedMessage('')
    const nextTransportOptions = transportOptions.map((option) => ({
      ...option,
      active: option.id === 'none' ? true : active,
    }))

    setTransportOptions(nextTransportOptions)
    saveServices(saunaOptions, nextTransportOptions, 'Teenuse olek salvestatud.')
  }

  async function saveServices(
    nextSaunaOptions = saunaOptions,
    nextTransportOptions = transportOptions,
    successMessage = 'Lisateenused salvestatud.',
  ) {
    setSavedMessage('')
    await saveAdminData({
      body: {
        saunaOptions: nextSaunaOptions,
        transportOptions: nextTransportOptions,
      },
      onSuccess: () => setSavedMessage(successMessage),
    })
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
      activePage="services"
      subtitle="Muuda sauna ja transpordi infot, hindu ja nähtavust"
      title="Lisateenused"
      onLogout={admin.logout}
    >
      <Stack gap={4}>
        <AdminAlert>{admin.error}</AdminAlert>
        <AdminAlert tone="success">{savedMessage}</AdminAlert>

        <ServiceSection
          active={isServiceActive(saunaOptions)}
          priceKey="price"
          priceLabel="Hind / tund"
          title="Saun"
          options={saunaOptions}
          onActiveChange={updateSaunaActive}
          onChange={updateSaunaOption}
        />

        <ServiceSection
          active={isServiceActive(transportOptions)}
          hasDescriptions
          priceKey="pricePerPerson"
          priceLabel="Hind / inimene"
          title="Transport"
          options={transportOptions}
          onActiveChange={updateTransportActive}
          onChange={updateTransportOption}
        />

        <Button
          alignSelf="flex-start"
          bg={ui.colors.primary}
          borderRadius={ui.radii.control}
          color="white"
          loading={isSaving}
          onClick={() => saveServices()}
        >
          Salvesta lisateenused
        </Button>
      </Stack>
    </AdminPageShell>
  )
}

function ServiceSection({
  active,
  hasDescriptions = false,
  onActiveChange,
  onChange,
  options,
  priceKey,
  priceLabel,
  title,
}) {
  return (
    <AdminCard>
      <AdminCard.Body>
        <Stack gap={4}>
          <Grid alignItems="center" gap={3} gridTemplateColumns="1fr auto">
            <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
              {title}
            </Heading>
            <AdminSwitch
              active={active}
              ariaLabel="Muuda teenuse olekut"
              onChange={onActiveChange}
            />
          </Grid>

          <Grid gap={4} gridTemplateColumns={{ base: '1fr', xl: '1fr 1fr' }}>
            {options.map((option) => (
              <AdminCard key={option.id}>
                <AdminCard.Body>
                  <Stack gap={4}>
                    <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                      {option.nameEt || option.id}
                    </Heading>

                    <Grid gap={3} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                      <AdminField label="Eestikeelne nimi" required>
                        <AdminInput
                          value={option.nameEt}
                          onChange={(event) => onChange(option.id, 'nameEt', event.target.value)}
                        />
                      </AdminField>
                      <AdminField label="Ingliskeelne nimi" required>
                        <AdminInput
                          value={option.nameEn}
                          onChange={(event) => onChange(option.id, 'nameEn', event.target.value)}
                        />
                      </AdminField>
                    </Grid>

                    {hasDescriptions && (
                      <Grid gap={3} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                        <AdminField label="Eestikeelne kirjeldus">
                          <AdminTextarea
                            maxLength={255}
                            rows={3}
                            value={option.descriptionEt}
                            onChange={(event) => onChange(option.id, 'descriptionEt', event.target.value)}
                          />
                        </AdminField>
                        <AdminField label="Ingliskeelne kirjeldus">
                          <AdminTextarea
                            maxLength={255}
                            rows={3}
                            value={option.descriptionEn}
                            onChange={(event) => onChange(option.id, 'descriptionEn', event.target.value)}
                          />
                        </AdminField>
                      </Grid>
                    )}

                    <Grid gap={3} gridTemplateColumns={{ base: '1fr 1fr', md: '140px 120px' }}>
                      <AdminField label={priceLabel} required>
                        <AdminInput
                          min="0"
                          step="0.01"
                          type="number"
                          value={option[priceKey]}
                          onChange={(event) => onChange(option.id, priceKey, event.target.value)}
                        />
                      </AdminField>
                      <AdminField label="Järjekord" required>
                        <AdminInput
                          min="0"
                          type="number"
                          value={option.sortOrder}
                          onChange={(event) => onChange(option.id, 'sortOrder', event.target.value)}
                        />
                      </AdminField>
                    </Grid>
                  </Stack>
                </AdminCard.Body>
              </AdminCard>
            ))}
          </Grid>
        </Stack>
      </AdminCard.Body>
    </AdminCard>
  )
}
